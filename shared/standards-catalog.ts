import type { StandardDefinition } from "./standards-types";
import iso9001 from "./standards-source/iso-9001.json";
import iso14001 from "./standards-source/iso-14001.json";
import iso27001 from "./standards-source/iso-27001.json";
import iso42001 from "./standards-source/iso-42001.json";
import iso45001 from "./standards-source/iso-45001.json";
import iso50001 from "./standards-source/iso-50001.json";
import iso14064 from "./standards-source/iso-14064.json";
import iso22237 from "./standards-source/iso-22237.json";
import iso22301 from "./standards-source/iso-22301.json";
import iso14090 from "./standards-source/iso-14090.json";
import iso31000 from "./standards-source/iso-31000.json";
import iso37001 from "./standards-source/iso-37001.json";
import iso20400 from "./standards-source/iso-20400.json";
import iso14040 from "./standards-source/iso-14040.json";
import iso14060 from "./standards-source/iso-14060.json";

/** Original preparation guides, not licensed normative texts or certification claims. Sources checked 2026-11-03. */
export const STANDARD_CATALOG: StandardDefinition[] = [iso9001, iso14001, iso27001, iso42001, iso45001, iso50001, iso14064, iso22237, iso22301, iso14090, iso31000, iso37001, iso20400, iso14040, iso14060] as StandardDefinition[];
export function getStandard(id: string) { return STANDARD_CATALOG.find(s => s.id === id); }
