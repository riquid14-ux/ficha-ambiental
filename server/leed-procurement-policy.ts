import { TRPCError } from "@trpc/server";
import { resolveLeedProcurement } from "../shared/leed-material-procurement";
import { readLeedMaterialMetadata } from "../shared/leed-material-record";

/** Preserve old links as history; never silently relink or approve a product. */
export function assertCurrentProcurementLinks(
  material: { certificationId: number; metadataJson: string | null; creditIdsJson: string | null },
  version: string,
  credits: Parameters<typeof resolveLeedProcurement>[2],
) {
  const categoryId = readLeedMaterialMetadata(material.metadataJson)?.procurementCategoryId;
  if (!categoryId) return;
  const plan = resolveLeedProcurement(categoryId, version, credits, material.certificationId);
  let ids: unknown;
  try { ids = JSON.parse(material.creditIdsJson || "[]"); } catch { ids = null; }
  if (!plan.category || !plan.supportedVersion || !Array.isArray(ids) || ids.some(id => typeof id !== "number" || !plan.creditIds.includes(id))) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Reveja as ligações LEED desta categoria/versão no dossiê antes de analisar ou declarar conformidade / Review this category/version's LEED links before analysis or conformity." });
  }
}
