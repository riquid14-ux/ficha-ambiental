import type { RegulatoryDossier } from "./standards-register-types";
import ptEnvironment from "./regulatory-source/pt-environment.json";
import ptGrid from "./regulatory-source/pt-grid.json";
import euEnergy from "./regulatory-source/eu-energy.json";
import euDigital from "./regulatory-source/eu-digital.json";
import ukReference from "./regulatory-source/uk-reference.json";
/** Curated, manually reviewed intelligence. Not a continuous monitor or an applicability decision. */
export const REGULATORY_DOSSIERS: RegulatoryDossier[] = [...ptEnvironment, ...ptGrid, ...euEnergy, ...euDigital, ...ukReference] as RegulatoryDossier[];
export function getRegulatoryDossier(id: string) { return REGULATORY_DOSSIERS.find(d => d.id === id); }
