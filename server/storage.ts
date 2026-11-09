import crypto from "node:crypto";
import { constants, accessSync, lstatSync, statfsSync } from "node:fs";
import fs, { type FileHandle } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NodeHttpHandler } from "@smithy/node-http-handler";

import { ENV } from "./_core/env";
import { outboundHttpsAgentFor } from "./outbound-proxy";

type StorageProvider = "s3" | "manus" | "filesystem";
let s3Client: S3Client | null = null;

export function normalizeKey(relKey: string): string {
  // Never turn an absolute/traversal key into a different, valid object key.
  if (typeof relKey !== "string" || !relKey || relKey.length > 500 ||
      !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(relKey) ||
      relKey.split("/").some(segment => !segment || segment === "." || segment === "..")) {
    throw new Error("Chave de armazenamento inválida.");
  }
  return relKey;
}

function appendHashSuffix(relKey: string): string {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  const lastDot = relKey.lastIndexOf(".");
  return lastDot <= relKey.lastIndexOf("/") ? `${relKey}_${hash}` : `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}

function provider(): StorageProvider {
  const configured = ENV.storageProvider.trim().toLowerCase();
  if (configured === "filesystem" || configured === "s3" || configured === "manus") return configured;
  return ENV.s3Bucket && ENV.s3AccessKeyId && ENV.s3SecretAccessKey ? "s3" : "manus";
}

/** Existing mount, never auto-created: failing closed avoids writing to a missing NFS mount path. */
function configuredRoot(): string {
  const root = process.env.STORAGE_ROOT ?? "";
  if (process.platform !== "linux" || !root || !path.isAbsolute(root) || root.includes("\0") || path.resolve(root) === "/") {
    throw new Error("STORAGE_ROOT deve ser um diretório absoluto existente em Linux, diferente de /.");
  }
  return path.resolve(root);
}

/** Startup validation uses the service user's actual access rights, including ACLs. */
export function filesystemStorageConfigurationIssue(): string | null {
  try {
    const root = configuredRoot();
    let current = "/";
    for (const segment of root.split("/").filter(Boolean)) {
      current = path.join(current, segment);
      const stat = lstatSync(current);
      if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("unsafe root");
    }
    accessSync(root, constants.R_OK | constants.W_OK | constants.X_OK);
    if (process.env.STORAGE_REQUIRE_MOUNT === "true" && statfsSync(root).type !== 0x6969) throw new Error("NFS mount required");
    return null;
  } catch {
    return "STORAGE_ROOT (diretório absoluto Linux existente, legível/gravável e sem symlinks)";
  }
}

const DIRECTORY_FLAGS = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
function anchored(directory: FileHandle, name: string): string {
  // Linux procfs resolves the already-open directory, not a mutable pathname.
  return `/proc/self/fd/${directory.fd}/${name}`;
}
function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException)?.code;
}
function objectMissing(error: unknown): boolean {
  return errorCode(error) === "ENOENT" || (error as { name?: string })?.name === "StorageObjectNotFoundError";
}
function missingObject(): Error {
  const error = new Error("Objeto de armazenamento não encontrado.");
  error.name = "StorageObjectNotFoundError";
  return error;
}

/** Walk every component with O_NOFOLLOW, holding only the current directory descriptor. */
async function filesystemParent(key: string, create: boolean): Promise<FileHandle> {
  let directory = await fs.open("/", DIRECTORY_FLAGS);
  try {
    for (const segment of configuredRoot().split("/").filter(Boolean)) {
      const next = await fs.open(anchored(directory, segment), DIRECTORY_FLAGS);
      await directory.close();
      directory = next;
    }
    if (process.env.STORAGE_REQUIRE_MOUNT === "true" && (await fs.statfs(anchored(directory, "."))).type !== 0x6969) throw new Error("NFS mount required");
    for (const segment of key.split("/").slice(0, -1)) {
      let created = false;
      if (create) {
        try {
          await fs.mkdir(anchored(directory, segment), { mode: 0o750 });
          created = true;
        } catch (error) {
          if (errorCode(error) !== "EEXIST") throw error;
        }
      }
      const next = await fs.open(anchored(directory, segment), DIRECTORY_FLAGS);
      try {
        if (created) await next.chmod(0o750); // Exact mode even with restrictive umask.
      } catch (error) {
        await next.close();
        throw error;
      }
      await directory.close();
      directory = next;
    }
    return directory;
  } catch (error) {
    await directory.close();
    if (objectMissing(error)) throw missingObject();
    throw new Error("Diretório de armazenamento indisponível ou inseguro.");
  }
}

async function checkTarget(directory: FileHandle, name: string): Promise<boolean> {
  try {
    const stat = await fs.lstat(anchored(directory, name));
    if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink > 1) {
      throw new Error("Objeto de armazenamento inseguro: exige ficheiro regular sem links.");
    }
    return true;
  } catch (error) {
    if (objectMissing(error)) return false;
    throw error;
  }
}

async function filesystemPut(key: string, data: Buffer | Uint8Array | string): Promise<void> {
  const directory = await filesystemParent(key, true);
  const name = path.basename(key);
  const temporary = `.pga-tmp-${crypto.randomUUID()}`;
  let handle: FileHandle | undefined;
  try {
    await checkTarget(directory, name);
    handle = await fs.open(anchored(directory, temporary), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o640);
    await handle.chmod(0o640);
    await handle.writeFile(data);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await checkTarget(directory, name);
    // Same pinned directory: readers see the old complete object or the new complete object.
    await fs.rename(anchored(directory, temporary), anchored(directory, name));
  } catch {
    // NFS rename errors can be ambiguous; never delete the destination as rollback.
    throw new Error("Não foi possível guardar o objeto de armazenamento.");
  } finally {
    await handle?.close().catch(() => {});
    await fs.unlink(anchored(directory, temporary)).catch(() => {});
    await directory.close();
  }
}

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".pdf": "application/pdf",
  ".json": "application/json", ".txt": "text/plain; charset=utf-8", ".csv": "text/csv; charset=utf-8",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip", ".mp4": "video/mp4", ".webm": "video/webm",
};

async function filesystemRead(key: string, options: RequestInit): Promise<Response> {
  const directory = await filesystemParent(key, false);
  let handle: FileHandle | undefined;
  try {
    handle = await fs.open(anchored(directory, path.basename(key)), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    const stat = await handle.stat();
    // nlink=0 is valid for an already-open old version replaced by atomic rename.
    if (!stat.isFile() || stat.nlink > 1) throw new Error("Objeto de armazenamento inseguro.");
    options.signal?.throwIfAborted();
    const headers = new Headers({
      "Content-Type": CONTENT_TYPES[path.extname(key).toLowerCase()] ?? "application/octet-stream",
      "Content-Length": String(stat.size), "Accept-Ranges": "bytes",
    });
    const range = new Headers(options.headers).get("range");
    let start = 0, end = stat.size - 1, status = 200;
    if (range) {
      const match = /^bytes=(\d{0,16})-(\d{0,16})$/.exec(range);
      let valid = Boolean(match && (match[1] || match[2]) && stat.size > 0);
      if (match && valid) {
        const first = match[1] ? Number(match[1]) : null;
        const last = match[2] ? Number(match[2]) : null;
        valid = (first === null || Number.isSafeInteger(first)) && (last === null || Number.isSafeInteger(last));
        if (first === null) {
          valid = valid && last !== null && last > 0;
          start = Math.max(0, stat.size - (last ?? 0));
        } else {
          start = first;
          end = last === null ? end : Math.min(last, end);
          valid = valid && first < stat.size && (last === null || last >= first);
        }
      }
      if (!valid) {
        await handle.close(); handle = undefined;
        return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
      }
      status = 206;
      headers.set("Content-Length", String(end - start + 1));
      headers.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);
    }
    if ((options.method ?? "GET").toUpperCase() === "HEAD" || stat.size === 0) {
      await handle.close(); handle = undefined;
      return new Response(null, { status, headers });
    }
    const stream = handle.createReadStream({ start, end, signal: options.signal ?? undefined });
    handle = undefined; // Stream owns and closes the descriptor, including abort/error.
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status, headers });
  } catch (error) {
    await handle?.close();
    if (objectMissing(error)) throw missingObject();
    throw new Error("Não foi possível ler o objeto de armazenamento.");
  } finally {
    await directory.close();
  }
}

function getS3Client(): S3Client {
  if (s3Client) return s3Client;
  if (!ENV.s3Bucket || !ENV.s3Region || !ENV.s3AccessKeyId || !ENV.s3SecretAccessKey) {
    throw new Error("S3 corporativo incompleto: defina S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID e S3_SECRET_ACCESS_KEY.");
  }
  const endpoint = ENV.s3Endpoint || `https://s3.${ENV.s3Region}.amazonaws.com`;
  s3Client = new S3Client({
    region: ENV.s3Region,
    endpoint: ENV.s3Endpoint || undefined,
    forcePathStyle: ENV.s3ForcePathStyle,
    requestHandler: endpoint.startsWith("https:")
      ? new NodeHttpHandler({ httpsAgent: outboundHttpsAgentFor(endpoint) }) : undefined,
    credentials: { accessKeyId: ENV.s3AccessKeyId, secretAccessKey: ENV.s3SecretAccessKey },
  });
  return s3Client;
}

function getForgeConfig() {
  if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
    throw new Error("Armazenamento de desenvolvimento indisponível. Configure S3 corporativo.");
  }
  return { forgeUrl: ENV.forgeApiUrl.replace(/\/+$/, ""), forgeKey: ENV.forgeApiKey };
}

async function manusPut(key: string, data: Buffer | Uint8Array | string, contentType: string) {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const presignUrl = new URL("v1/storage/presign/put", `${forgeUrl}/`);
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, { headers: { Authorization: `Bearer ${forgeKey}` } });
  if (!presignResp.ok) throw new Error(`Presign de armazenamento falhou (${presignResp.status}).`);
  const { url } = await presignResp.json() as { url?: string };
  if (!url) throw new Error("Presign de armazenamento sem URL.");
  const uploadResp = await fetch(url, {
    method: "PUT", headers: { "Content-Type": contentType },
    body: typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data as any], { type: contentType }),
  });
  if (!uploadResp.ok) throw new Error(`Upload de armazenamento falhou (${uploadResp.status}).`);
}

async function manusSignedGet(key: string): Promise<string> {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const getUrl = new URL("v1/storage/presign/get", `${forgeUrl}/`);
  getUrl.searchParams.set("path", key);
  const response = await fetch(getUrl, { headers: { Authorization: `Bearer ${forgeKey}` } });
  if (!response.ok) throw new Error(`Leitura de armazenamento falhou (${response.status}).`);
  const { url } = await response.json() as { url?: string };
  if (!url) throw new Error("Leitura de armazenamento sem URL.");
  return url;
}

/** Server-only storage; the browser only receives an authorized same-origin URL. */
export async function storagePut(
  relKey: string, data: Buffer | Uint8Array | string, contentType = "application/octet-stream",
  options: { unique?: boolean } = {},
): Promise<{ key: string; url: string }> {
  const normalizedKey = normalizeKey(relKey);
  const key = normalizeKey(options.unique === false ? normalizedKey : appendHashSuffix(normalizedKey));
  if (provider() === "filesystem") {
    await filesystemPut(key, data);
  } else if (provider() === "s3") {
    const body = typeof data === "string" ? Buffer.from(data) : data;
    await getS3Client().send(new PutObjectCommand({ Bucket: ENV.s3Bucket, Key: key, Body: body, ContentType: contentType }));
  } else {
    await manusPut(key, data, contentType);
  }
  return { key, url: `/api/storage/object/${key}` };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  const key = normalizeKey(relKey);
  return { key, url: `/api/storage/object/${key}` };
}

/** Legacy remote-only helper: never expose file://, absolute paths or a new bypass route. */
export async function storageGetSignedUrl(relKey: string): Promise<string> {
  const key = normalizeKey(relKey);
  if (provider() === "filesystem") throw new Error("Filesystem não fornece URLs assinadas; use storageFetchObject no servidor.");
  if (provider() === "s3") {
    return getSignedUrl(getS3Client(), new GetObjectCommand({ Bucket: ENV.s3Bucket, Key: key }), { expiresIn: 60 });
  }
  return manusSignedGet(key);
}

/** Called only after the caller's resource authorization; not an HTTP endpoint. */
export async function storageFetchObject(relKey: string, options: RequestInit = {}): Promise<Response> {
  const key = normalizeKey(relKey);
  if (provider() === "filesystem") return filesystemRead(key, options);
  return fetch(await storageGetSignedUrl(key), options);
}

/** Missing objects return false; permission/IO/security failures remain errors. */
export async function storageExists(relKey: string): Promise<boolean> {
  const key = normalizeKey(relKey);
  if (provider() === "filesystem") {
    let directory: FileHandle | undefined;
    try {
      directory = await filesystemParent(key, false);
      return await checkTarget(directory, path.basename(key));
    } catch (error) {
      if (objectMissing(error)) return false;
      throw error;
    } finally { await directory?.close(); }
  }
  if (provider() === "s3") {
    try {
      await getS3Client().send(new HeadObjectCommand({ Bucket: ENV.s3Bucket, Key: key }));
      return true;
    } catch (error) {
      if ((error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404) return false;
      throw error;
    }
  }
  const response = await fetch(await manusSignedGet(key), { method: "HEAD" });
  if (response.status === 404) return false;
  if (!response.ok) throw new Error(`Consulta de armazenamento falhou (${response.status}).`);
  return true;
}

/** Server-only and idempotent for missing objects. Manus has no supported delete API. */
export async function storageDelete(relKey: string): Promise<void> {
  const key = normalizeKey(relKey);
  if (provider() === "filesystem") {
    let directory: FileHandle | undefined;
    try {
      directory = await filesystemParent(key, false);
      if (await checkTarget(directory, path.basename(key))) await fs.unlink(anchored(directory, path.basename(key)));
    } catch (error) {
      if (!objectMissing(error)) throw new Error("Não foi possível eliminar o objeto de armazenamento.");
    } finally { await directory?.close(); }
    return;
  }
  if (provider() === "s3") {
    await getS3Client().send(new DeleteObjectCommand({ Bucket: ENV.s3Bucket, Key: key }));
    return;
  }
  throw new Error("O provider Manus não disponibiliza eliminação de objetos.");
}

export function storageProviderName(): StorageProvider { return provider(); }
