import concrete from "./project-standards-source/concrete.json";
import steel from "./project-standards-source/steel.json";
import envelope from "./project-standards-source/envelope.json";
import electrical from "./project-standards-source/electrical.json";
import mechanical from "./project-standards-source/mechanical.json";
import water from "./project-standards-source/water.json";
import { LEED_MATERIAL_LIBRARY } from "./leed-material-library";

type LocalText = { pt: string; en: string };
export type TechnicalMatrixCheck = {
  id: string;
  kind: "standard" | "directive";
  title: LocalText;
  detail: LocalText;
  reference: string;
  documents: LocalText[];
  sources: { title: string; url: string }[];
};
export type TechnicalMatrixElement = {
  id: string;
  area: string;
  label: LocalText;
  checks: TechnicalMatrixCheck[];
};
/** A source-backed preparation catalogue, never a signed-off project specification. */
export const TECHNICAL_MATRIX_ELEMENTS: TechnicalMatrixElement[] = [
  concrete,
  steel,
  envelope,
  electrical,
  mechanical,
  water,
].flatMap(source => source.elements as TechnicalMatrixElement[]);
export const TECHNICAL_MATRIX_ROWS = TECHNICAL_MATRIX_ELEMENTS.filter(
  element =>
    element.id.startsWith("tech-") ||
    ["insulation", "switchgear", "plumbing"].includes(element.id)
).map(element => ({
  id: element.id.startsWith("tech-") ? element.id : `tech-${element.id}`,
  area: element.area,
  label: element.label.pt,
  ...(!element.id.startsWith("tech-") &&
  LEED_MATERIAL_LIBRARY.some(item => item.id === element.id)
    ? { templateId: element.id }
    : {}),
}));
export function technicalMatrixRowLabel(id: string, language: "pt" | "en") {
  const element =
    TECHNICAL_MATRIX_ELEMENTS.find(element => element.id === id) ||
    TECHNICAL_MATRIX_ELEMENTS.find(element => `tech-${element.id}` === id);
  return element?.label[language];
}
export function technicalMatrixChecks(
  elementId: string,
  column: { id: string; kind: string; label: string },
  language: "pt" | "en"
) {
  if (column.kind !== "standard" && column.kind !== "directive") return [];
  const candidates =
    TECHNICAL_MATRIX_ELEMENTS.find(element => element.id === elementId)
      ?.checks || [];
  const generic = column.id === "standards" || column.id === "directives";
  const compact = (value: string) => value.replace(/\s+/g, "").toLowerCase();
  return candidates
    .filter(
      check =>
        check.kind === column.kind &&
        (generic || compact(check.reference).includes(compact(column.label)))
    )
    .map(check => ({
      id: `technical:${check.id}`,
      title: check.title[language],
      detail: check.detail[language],
      reference: check.reference,
      documents: check.documents.map(document => document[language]),
      sources: check.sources,
    }));
}
