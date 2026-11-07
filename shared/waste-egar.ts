/** Transient extraction/review contract. Never a verified e-GAR or a persisted record. */
export const EGAR_FIELD_KEYS = [
  "number",
  "code",
  "issueDate",
  "transportDate",
  "lerCode",
  "designation",
  "quantity",
  "producerName",
  "producerNif",
  "producerApa",
  "transporterName",
  "transporterNif",
  "transporterApa",
  "recipientName",
  "recipientNif",
  "recipientApa",
] as const;
export type EgarFieldKey = (typeof EGAR_FIELD_KEYS)[number];
export type EgarBasis =
  | "document"
  | "initial"
  | "estimated"
  | "received"
  | "corrected"
  | "proposed";
export type EgarStatus =
  | "missing"
  | "extracted"
  | "invalid"
  | "conflict"
  | "pending";
export type EgarWarning =
  | "not_egar"
  | "missing_required"
  | "invalid_value"
  | "conflicting_values"
  | "pending_correction"
  | "unknown_unit"
  | "ambiguous_number"
  | "initial_designation_not_reused";
export interface EgarCandidate {
  label: string;
  raw: string;
  value: string | null;
  page: number;
  line: number;
  basis: EgarBasis;
  unit?: "kg" | "t";
  hazardous?: boolean;
  warning?: EgarWarning;
}
export interface EgarField {
  value: string | null;
  status: EgarStatus;
  basis: EgarBasis | null;
  candidates: EgarCandidate[];
}
export interface WasteEgarExtraction {
  version: 1;
  recognized: boolean;
  fields: Record<EgarFieldKey, EgarField>;
  warnings: EgarWarning[];
  requiresReview: true;
  readyForPrefill: boolean;
}
export interface WasteEgarPrefill {
  date: string;
  month: number;
  year: number;
  egarId: string;
  lerCode: string;
  designation: string;
  quantity: string;
  operatorTransport: string;
  operatorTransportAPA: string;
  operatorReception: string;
  operatorReceptionAPA: string;
}

/** Only returns an editor draft: does not save, assign entities, infer treatment, or retain access codes. */
export function wasteEgarPrefill(
  extraction: WasteEgarExtraction
): WasteEgarPrefill | null {
  if (!extraction.recognized || !extraction.readyForPrefill) return null;
  const f = extraction.fields;
  if (
    ![f.number, f.transportDate, f.lerCode, f.quantity].every(
      field => field.status === "extracted" && field.value !== null
    )
  )
    return null;
  const date = f.transportDate.value!;
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!dateMatch) return null;
  // The editor and new record retain only the selected effective/final mass.
  // Source candidates remain transient for review; the original lives in the PDF.
  return {
    date,
    month: Number(dateMatch[2]),
    year: Number(dateMatch[1]),
    egarId: f.number.value!,
    lerCode: f.lerCode.value!,
    designation: f.designation.value ?? "",
    quantity: f.quantity.value!,
    operatorTransport: f.transporterName.value ?? "",
    operatorTransportAPA: f.transporterApa.value ?? "",
    operatorReception: f.recipientName.value ?? "",
    operatorReceptionAPA: f.recipientApa.value ?? "",
  };
}
