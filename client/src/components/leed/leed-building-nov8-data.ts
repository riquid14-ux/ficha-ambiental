import { LEED_MATERIAL_LIBRARY } from "@shared/leed-material-library";

export type BuildingMaterialRecord = {
  id: number;
  certificationId?: number;
  elementName: string;
  buildingArea: string;
  productName?: string | null;
  manufacturer?: string | null;
  recordStatus?: string;
  technicalStatus: string;
  creditIdsJson?: string | null;
  metadataJson?: string | null;
  metadata?: Record<string, unknown> | null;
};

export function buildingMaterialMetadata(
  material: BuildingMaterialRecord
): Record<string, unknown> {
  try {
    const value: unknown =
      material.metadata ?? JSON.parse(material.metadataJson || "{}");
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** A shared label is never evidence of a category, exact piece or installation. */
export function buildingMaterialCategoryId(
  material: BuildingMaterialRecord
): string | null {
  const id = buildingMaterialMetadata(material).procurementCategoryId;
  return typeof id === "string" &&
    LEED_MATERIAL_LIBRARY.some(
      category => category.id === id && category.area === material.buildingArea
    )
    ? id
    : null;
}

/** If a scope is supplied, fail closed for absent or mismatched record scope. */
export function buildingRecordsInScope<T extends { certificationId?: number }>(
  records: T[],
  certificationId?: number
): T[] {
  return certificationId === undefined
    ? records
    : records.filter(record => record.certificationId === certificationId);
}
