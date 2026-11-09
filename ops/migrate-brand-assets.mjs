#!/usr/bin/env node
/**
 * Importação explícita de artwork público aprovado; nunca importa um diretório recursivamente.
 * Mantém a carga legada por omissão. Para North Start: --set northstart, media ou film.
 * O IT prepara apenas estes ficheiros públicos, não o guia de marca ou documentos privados.
 * Uso: node ops/migrate-brand-assets.mjs /secure/import/public-brand --set northstart
 */
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const legacy = [
  ["start-campus-9.jpg", "start-campus-9_0e9ab8b0.jpg"],
  ["start-campus-17.jpg", "start-campus-17_de17c18d.jpg"],
  ["start-campus-10.jpg", "start-campus-10_f1d3919f.jpg"],
  ["start-campus-12.jpg", "start-campus-12_e458c914.jpg"],
  ["start-campus-13.jpg", "start-campus-13_c68ebb45.jpg"],
  ["start-campus-14.jpg", "start-campus-14_ed04207a.jpg"],
  ["start-campus-15.jpg", "start-campus-15_72f83746.jpg"],
  ["start-campus-11.jpg", "start-campus-11_fced6e75.jpg"],
  ["start-campus-4.jpg", "start-campus-4_9ce4d2bc.jpg"],
  ["start-campus-5.jpg", "start-campus-5_5d8e4400.jpg"],
  ["start-campus-8.jpg", "start-campus-8_1bdb1eb1.jpg"],
  ["start-campus-19.jpg", "start-campus-19_1fd1e617.jpg"],
  ["start-campus-6.jpg", "start-campus-6_49846847.jpg"],
  ["start-campus-18.jpg", "start-campus-18_9a4385f8.jpg"],
  ["start-campus-1.jpg", "start-campus-1_fdbe2fde.jpg"],
  ["start-campus-16.jpg", "start-campus-16_e7622842.jpg"],
  ["start-campus-2.jpg", "start-campus-2_23725165.jpg"],
  ["start-campus-7.jpg", "start-campus-7_9876e6c3.jpg"],
];
// Exact NORTHSTART_ASSET_KEYS, kept intact from user-approved artwork. Test enforces parity.
const northstart = [
  "northstart-logo-light_d128e7d2.png", "northstart-logo-dark_11fb87e3.png",
  "northstart-by-startcampus-light_36bf0415.png", "northstart-by-startcampus-dark_184d9568.png",
  "northstart-cobrand-light_d78804c0.png", "northstart-icon-dark-512_60824dc1.png",
  "northstart-icon-light-512_32d7e67a.png", "northstart-small-48_b712b4ca.png",
  "northstart-small-32_09140f8e.png", "northstart-small-16_7ffb29a0.png",
  "northstart-apple-touch-icon_2d484c66.png", "northstart-android-chrome-192_53a33d28.png",
  "northstart-og_22f3170d.png",
].map(key => [key, key]);
const media = [
  "start_campus_logo_be5e1215.png", "sc-aerial-1_176e4635.jpg", "sc-aerial-2_18fcfe53.png",
  "sc-datacenter-1_78c8d65f.jpg", "sc-sin01_2c20c2d5.png", "start-campus-rdcd_d271a631.png",
  "gleeds-rdcd_56c50b11.png", "quadrante-rdcd_c9e7bf7d.jpg",
].map(key => [key, key]);
const film = [["northstart-welcome-20261107.mp4", "branding/northstart-welcome-20261107.mp4"]];
const sets = { legacy, northstart, media, film, all: [...legacy, ...northstart, ...media, ...film] };
const args = process.argv.slice(2);
const setIndex = args.indexOf("--set");
const set = setIndex === -1 ? "legacy" : args[setIndex + 1];
if (!Object.hasOwn(sets, set ?? "")) throw new Error("--set deve ser legacy, northstart, media, film ou all.");
const assets = sets[set];
if (args.includes("--list")) {
  console.log(JSON.stringify({ set, assets: assets.map(([filename, key]) => ({ filename, key })) }, null, 2));
} else {
  const sourceDirectory = args[0];
  if (!sourceDirectory || sourceDirectory.startsWith("--")) throw new Error("Uso: node ops/migrate-brand-assets.mjs <diretório-público-aprovado> [--set legacy|northstart|media|film|all]");
  const provider = (process.env.STORAGE_PROVIDER || "s3").trim().toLowerCase();
  if (!["s3", "filesystem"].includes(provider)) throw new Error("Importador suporta STORAGE_PROVIDER=s3 ou filesystem.");

  const directoryFlags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  const anchor = (directory, name) => `/proc/self/fd/${directory.fd}/${name}`;
  const openDirectory = async absolute => {
    if (process.platform !== "linux" || !path.isAbsolute(absolute) || path.resolve(absolute) === "/") throw new Error("Diretório absoluto Linux obrigatório, diferente de /.");
    let directory = await fs.open("/", directoryFlags);
    try {
      for (const segment of path.resolve(absolute).split("/").filter(Boolean)) {
        const next = await fs.open(anchor(directory, segment), directoryFlags);
        await directory.close(); directory = next;
      }
      return directory;
    } catch (error) { await directory.close(); throw error; }
  };
  const safeTarget = async (directory, name) => {
    try {
      const stat = await fs.lstat(anchor(directory, name));
      if (!stat.isFile() || stat.isSymbolicLink() || stat.nlink !== 1) throw new Error("Destino não é um ficheiro regular seguro.");
    } catch (error) { if (error.code !== "ENOENT") throw error; }
  };
  const putFile = async (root, key, bytes) => {
    let directory = await openDirectory(root);
    let handle;
    const temporary = `.pga-tmp-${randomUUID()}`;
    try {
      if (process.env.STORAGE_REQUIRE_MOUNT === "true" && (await fs.statfs(anchor(directory, "."))).type !== 0x6969) throw new Error("Configured root is not an NFS filesystem.");
      for (const segment of key.split("/").slice(0, -1)) {
        let created = false;
        try { await fs.mkdir(anchor(directory, segment), { mode: 0o750 }); created = true; }
        catch (error) { if (error.code !== "EEXIST") throw error; }
        const next = await fs.open(anchor(directory, segment), directoryFlags);
        try { if (created) await next.chmod(0o750); }
        catch (error) { await next.close(); throw error; }
        await directory.close(); directory = next;
      }
      const name = path.basename(key);
      await safeTarget(directory, name);
      handle = await fs.open(anchor(directory, temporary), constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o640);
      await handle.chmod(0o640);
      await handle.writeFile(bytes); await handle.sync(); await handle.close(); handle = undefined;
      await safeTarget(directory, name);
      await fs.rename(anchor(directory, temporary), anchor(directory, name));
    } finally {
      await handle?.close().catch(() => {});
      await fs.unlink(anchor(directory, temporary)).catch(() => {});
      await directory.close();
    }
  };
  let client;
  const root = process.env.STORAGE_ROOT || "";
  if (provider === "filesystem") {
    const directory = await openDirectory(root); // Existing NFS mount only, never mkdir root.
    try {
      await fs.access(anchor(directory, "."), constants.R_OK | constants.W_OK | constants.X_OK);
      if (process.env.STORAGE_REQUIRE_MOUNT === "true" && (await fs.statfs(anchor(directory, "."))).type !== 0x6969) throw new Error("Configured root is not an NFS filesystem.");
    }
    finally { await directory.close(); }
  } else {
    const required = ["S3_BUCKET", "S3_REGION", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"];
    const missing = required.filter(name => !process.env[name]);
    if (missing.length) throw new Error(`S3 corporativo incompleto: ${missing.join(", ")}`);
    client = new S3Client({
      region: process.env.S3_REGION, endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
    });
  }
  const source = await openDirectory(path.resolve(sourceDirectory));
  try {
    // Validate every selected file before the first upload; no arbitrary/recursive imports.
    for (const [filename] of assets) {
      const handle = await fs.open(anchor(source, filename), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const stat = await handle.stat();
        const minimum = set === "legacy" || filename.endsWith(".jpg") ? 4_000 : 16;
        if (!stat.isFile() || stat.nlink !== 1 || stat.size < minimum || stat.size > 80 * 1024 * 1024) throw new Error(`Ficheiro inválido: ${filename}`);
      } finally { await handle.close(); }
    }
    for (const [filename, key] of assets) {
      const handle = await fs.open(anchor(source, filename), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      let bytes;
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.nlink !== 1 || stat.size > 80 * 1024 * 1024) throw new Error(`Ficheiro inválido: ${filename}`);
        bytes = await handle.readFile();
      } finally { await handle.close(); }
      const type = filename.endsWith(".mp4") ? "video/mp4" : filename.endsWith(".png") ? "image/png" : "image/jpeg";
      if (provider === "filesystem") await putFile(root, key, bytes);
      else await client.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: bytes, ContentType: type, CacheControl: "private, max-age=86400" }));
      console.log(`Importado: ${filename} → ${key}`);
    }
    console.log(`Concluída a carga de ${assets.length} assets públicos (${set}).`);
  } finally { await source.close(); client?.destroy(); }
}
