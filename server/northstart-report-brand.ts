import sharp from "sharp";
import { AlignmentType, ImageRun, Paragraph, TextRun } from "docx";
import {
  NORTHSTART_ASSET_KEYS,
  NORTHSTART_NAME,
  NORTHSTART_OWNER,
  NORTHSTART_REPORT_SIGNATURE,
  NORTHSTART_REPORT_SIGNATURE_EN,
} from "../shared/northstart-brand";
import { storageGetSignedUrl } from "./storage";

// Only approved fixed artwork. No caller-supplied URL/key, guide or historical file.
const REPORT_KEYS = {
  cobrand: NORTHSTART_ASSET_KEYS.cobrandLight,
  startCampus: "start_campus_logo_be5e1215.png",
} as const;
export const REPORT_BRAND_MAX_BYTES = 1024 * 1024;
export const REPORT_BRAND_TIMEOUT_MS = 2500;
const SUCCESS_TTL_MS = 5 * 60 * 1000;
const FAILURE_TTL_MS = 30 * 1000;
export type ReportBrandImage = { data: Buffer; width: number; height: number };
export type NorthStartReportBrand = {
  cobrand: ReportBrandImage | null;
  startCampus: ReportBrandImage | null;
};
type Asset = keyof typeof REPORT_KEYS;
// At most two buffers (1 MB each), two pending reads and short-lived negative entries.
const cache = new Map<
  Asset,
  { image: ReportBrandImage | null; expiresAt: number }
>();
const pending = new Map<Asset, Promise<ReportBrandImage | null>>();

async function loadImage(asset: Asset): Promise<ReportBrandImage | null> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Report artwork timeout"));
    }, REPORT_BRAND_TIMEOUT_MS);
  });
  const read = async (): Promise<ReportBrandImage> => {
    const url = await storageGetSignedUrl(REPORT_KEYS[asset]);
    if (controller.signal.aborted) throw new Error("Report artwork timeout");
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok || !response.body)
      throw new Error("Report artwork unavailable");
    if (
      Number(response.headers.get("content-length") || 0) >
      REPORT_BRAND_MAX_BYTES
    ) {
      await response.body.cancel().catch(() => undefined);
      throw new Error("Report artwork too large");
    }
    const reader = response.body.getReader();
    const chunks: Buffer[] = [];
    let length = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.byteLength;
        if (length > REPORT_BRAND_MAX_BYTES)
          throw new Error("Report artwork too large");
        chunks.push(Buffer.from(value));
      }
    } finally {
      void reader.cancel().catch(() => undefined);
    }
    const data = Buffer.concat(chunks);
    const metadata = await sharp(data, {
      limitInputPixels: 4_000_000,
      animated: false,
    }).metadata();
    if (metadata.format !== "png" || !metadata.width || !metadata.height)
      throw new Error("Invalid report artwork");
    // Preserve the original pixels and aspect ratio, never reconstruct logos.
    return { data, width: metadata.width, height: metadata.height };
  };
  try {
    return await Promise.race([read(), timeout]);
  } catch {
    return null; // Branding is optional; exports and their evidence remain available.
  } finally {
    if (timer) clearTimeout(timer);
    controller.abort();
  }
}

function image(asset: Asset): Promise<ReportBrandImage | null> {
  const cached = cache.get(asset);
  if (cached && cached.expiresAt > Date.now())
    return Promise.resolve(cached.image);
  const inflight = pending.get(asset);
  if (inflight) return inflight;
  const request = loadImage(asset).then(result => {
    cache.set(asset, {
      image: result,
      expiresAt: Date.now() + (result ? SUCCESS_TTL_MS : FAILURE_TTL_MS),
    });
    pending.delete(asset);
    return result;
  });
  pending.set(asset, request);
  return request;
}

export async function getNorthStartReportBrand(): Promise<NorthStartReportBrand> {
  const [cobrand, startCampus] = await Promise.all([
    image("cobrand"),
    image("startCampus"),
  ]);
  return { cobrand, startCampus };
}

export function reportBrandParagraph(
  artwork: ReportBrandImage | null,
  width = 260,
  institutional = false
) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: 40 },
    children: artwork
      ? [
          new ImageRun({
            data: artwork.data,
            type: "png",
            transformation: {
              width,
              height: Math.round((width * artwork.height) / artwork.width),
            },
            altText: {
              name: institutional
                ? NORTHSTART_OWNER
                : `${NORTHSTART_NAME} · ${NORTHSTART_OWNER}`,
              title: institutional
                ? NORTHSTART_OWNER
                : `${NORTHSTART_NAME} · ${NORTHSTART_OWNER}`,
              description: "Approved original brand artwork",
            },
          }),
        ]
      : [
          new TextRun({
            text: institutional
              ? NORTHSTART_OWNER
              : `${NORTHSTART_OWNER} · ${NORTHSTART_NAME}`,
            size: 16,
            bold: true,
          }),
        ],
  });
}

export function reportSignature(language: "pt" | "en" = "pt") {
  return language === "en"
    ? NORTHSTART_REPORT_SIGNATURE_EN
    : NORTHSTART_REPORT_SIGNATURE;
}
