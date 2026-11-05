import type {
  SiteReportContent,
  SiteReportTemplate,
  SiteReportType,
} from "./leed-site-reports";

/** Transcribed from the two supplied contractor models. Checklist wording and
 * decimal FC references are deliberately retained in their original English.
 * Labels are source form-field keys, not hard-coded project or contractor data. */
const templates: Record<SiteReportType, SiteReportTemplate> = {
  esq: {
    type: "esq",
    title: "Relatório de inspeção e conformidade ESC (ESQ)",
    titleEn: "ESC Inspection & Compliance Report",
    credit: "LEED SS Prerequisite — Construction Activity Pollution Prevention",
    groups: [
      {
        id: "a",
        title: "A · Controlo da erosão e estabilização do solo",
        titleEn: "A · Erosion control and soil stabilization",
        items: [
          {
            number: 1,
            text: "Disturbed areas inactive for 14 days or more have stabilization initiated immediately and completed within 14 calendar days (seeding, hydroseeding, mulch, geotextile, aggregate)",
            fcRefs: ["23", "30"],
          },
          {
            number: 2,
            text: "Final stabilization completed in areas where earthworks are concluded",
            fcRefs: ["90", "91"],
          },
          {
            number: 3,
            text: "Soil and topsoil stockpiles covered or stabilized, max. 3 m height, sloped profiles, perimeter barriers, > 15 m from drainage lines",
            fcRefs: ["30", "36"],
          },
          {
            number: 4,
            text: "Topsoil stored separately from subsoil; material with contamination indications (e.g. arsenic) segregated and covered",
            fcRefs: ["30", "31", "37"],
          },
          {
            number: 5,
            text: "Slopes, cut and fill faces protected against erosion (blankets, berms, benching); earthworks suspended during periods of heavy rainfall",
            fcRefs: ["34"],
          },
          {
            number: 6,
            text: "Exposed sandy soils protected against wind erosion (watering, tackifier, cover, windbreaks)",
            fcRefs: ["3", "11.5"],
          },
          {
            number: 7,
            text: "Clean run-on water diverted around disturbed areas",
            fcRefs: ["38"],
          },
          {
            number: 8,
            text: "Natural drainage lines kept flowing; linhas de água, valas and valetas free of silting or obstruction from site material",
            fcRefs: ["38", "72"],
          },
        ],
      },
      {
        id: "b",
        title: "B · Controlo de sedimentos e perímetro da obra",
        titleEn: "B · Sediment control and site perimeter",
        items: [
          {
            number: 9,
            text: "Perimeter controls in place and effective: silt fencing, boundary walls, berms",
            fcRefs: ["19", "24.2"],
          },
          {
            number: 10,
            text: "Silt fence condition: no tears, undermining or bypass; accumulated sediment removed before it reaches one third to one half of barrier height",
            fcRefs: ["19"],
          },
          {
            number: 11,
            text: "Sediment traps / basins functional; sediment removed at 50% of design capacity; dewatering device operating",
            fcRefs: ["64"],
          },
          {
            number: 12,
            text: "Check dams and velocity dissipation devices in place in channels and at outfalls",
            fcRefs: [],
          },
          {
            number: 13,
            text: "Stabilized construction entrances and exits in place; aggregate clean and replaced when clogged with fines",
            fcRefs: ["42", "56"],
          },
          {
            number: 14,
            text: "Sediment track-out prevented (wheel wash / road sweeper); any track-out onto public roads removed the same day",
            fcRefs: ["56", "45"],
          },
          {
            number: 15,
            text: "No sediment deposition or visible turbidity observed off site, in drainage channels or in the receiving water",
            fcRefs: ["69", "72"],
          },
          {
            number: 16,
            text: "Balizagem and limits of intervention respected; plant and vehicles circulating only within marked corridors",
            fcRefs: ["12", "43"],
          },
        ],
      },
      {
        id: "c",
        title: "C · Drenagem pluvial, bombagem e descargas",
        titleEn: "C · Storm drainage, dewatering and discharges",
        items: [
          {
            number: 17,
            text: "Inlets, drains and manholes protected (filters, socks, covers) and protection maintained",
            fcRefs: ["72"],
          },
          {
            number: 18,
            text: "Dewatering of excavations passed through filtration or settlement before discharge; no visible sediment in the discharge",
            fcRefs: ["64.1", "64.2"],
          },
          {
            number: 19,
            text: "Dewatering events logged: date, location, discharge point, estimated volume and duration",
            fcRefs: [],
          },
          {
            number: 20,
            text: "Concrete washout area contained (lined skip as a minimum); no leakage and no washing on bare ground",
            fcRefs: ["64.1"],
          },
          {
            number: 21,
            text: "Sanitary effluent controlled; portable units serviced by a licensed operator and located away from drains and water lines",
            fcRefs: ["64.3", "64.4"],
          },
          {
            number: 22,
            text: "Water consumption and effluent quantity records up to date",
            fcRefs: ["66"],
          },
          {
            number: 23,
            text: "No discharge or deposition of any material on banks, water lines or high-infiltration areas",
            fcRefs: ["69"],
          },
        ],
      },
      {
        id: "d",
        title: "D · Poeiras e partículas em suspensão",
        titleEn: "D · Dust and airborne particulates",
        items: [
          {
            number: 24,
            text: "Dust suppression in operation: watering of haul roads, work areas and stockpiles, particularly in dry and windy periods",
            fcRefs: ["55", "3"],
          },
          {
            number: 25,
            text: "Access roads and adjacent public roads cleaned (sweeping / washing)",
            fcRefs: ["45"],
          },
          {
            number: 26,
            text: "Site speed limit of 20 km/h observed",
            fcRefs: ["50"],
          },
          {
            number: 27,
            text: "Loads covered on trucks carrying aggregates, soil or waste",
            fcRefs: ["53"],
          },
          {
            number: 28,
            text: "No visible dust plume crossing the site boundary or reaching nearby receptors",
            fcRefs: ["3", "11.5"],
          },
          {
            number: 29,
            text: "Plant not idling unnecessarily; equipment maintained and free of visible exhaust emissions",
            fcRefs: ["52", "59"],
          },
        ],
      },
      {
        id: "e",
        title: "E · Combustíveis, produtos químicos e controlo de derrames",
        titleEn: "E · Fuels, chemicals and spill control",
        items: [
          {
            number: 30,
            text: "Spill kits available, stocked and located at all high-risk areas and refuelling points",
            fcRefs: ["63"],
          },
          {
            number: 31,
            text: "Spill response procedure displayed and operatives trained on it",
            fcRefs: ["63", "6"],
          },
          {
            number: 32,
            text: "Refuelling carried out per procedure, over drip trays or impermeable surface, away from drains",
            fcRefs: ["68"],
          },
          {
            number: 33,
            text: "Fuel tanks double skinned or 110% bunded; bunds free of accumulated water or product",
            fcRefs: ["18", "62"],
          },
          {
            number: 34,
            text: "Fuel and chemical containers labelled, closed and secured when not in use",
            fcRefs: ["62"],
          },
          {
            number: 35,
            text: "Fuel and chemicals stored > 10 m from any drain or water line, on impermeable surface with retention",
            fcRefs: ["62", "67"],
          },
          {
            number: 36,
            text: "Plant and vehicles free of oil, fuel or hydraulic leaks; maintenance records available",
            fcRefs: ["52", "54", "68"],
          },
          {
            number: 37,
            text: "Any spill recorded, cleaned up, contaminated soil removed to a licensed destination and reported",
            fcRefs: ["63", "37"],
          },
        ],
      },
      {
        id: "f",
        title: "F · Gestão de resíduos",
        titleEn: "F · Waste management",
        items: [
          {
            number: 38,
            text: "Non-hazardous C&D waste containers > 100 m from water lines and drainage, signposted, covered or lids closed",
            fcRefs: ["69", "65"],
          },
          {
            number: 39,
            text: "Hazardous waste stored covered, on impermeable surface with retention, > 15 m from water lines, labelled with LER code",
            fcRefs: ["65", "67"],
          },
          {
            number: 40,
            text: "Waste segregated by stream and skips labelled",
            fcRefs: ["65", "67"],
          },
          {
            number: 41,
            text: "Waste area clean; no windblown waste; no waste burned or buried on site",
            fcRefs: ["65", "69"],
          },
          {
            number: 42,
            text: "Waste removed by licensed operators; e-GAR / transport records filed",
            fcRefs: ["39"],
          },
          {
            number: 43,
            text: "Other:",
            fcRefs: [],
          },
        ],
      },
      {
        id: "g",
        title:
          "G · Trabalhos iniciais e intermédios: desmatação, escavação, fundações e trabalhos exteriores",
        titleEn:
          "G · Early and intermediate works: clearing, excavation, foundations and external works",
        items: [
          {
            number: 44,
            text: "Before clearing or earthworks start in any new area: perimeter controls, inlet protection and balizagem installed and inspected",
            fcRefs: ["8", "12", "24.1"],
          },
          {
            number: 45,
            text: "Clearing and grubbing phased — only the area required for the next work front is opened; no speculative clearing",
            fcRefs: ["23", "24"],
          },
          {
            number: 46,
            text: "Clearing debris, stumps and vegetation stockpiled away from drainage lines and removed to a licensed destination; no burning on site",
            fcRefs: ["65", "69"],
          },
          {
            number: 47,
            text: "Temporary site drainage (ditches, berms, sumps) installed before bulk excavation starts and kept maintained",
            fcRefs: ["38", "72"],
          },
          {
            number: 48,
            text: "Excavation faces, batters and haul ramps stable; no undercutting and no material falling into drainage lines or water bodies",
            fcRefs: ["34"],
          },
          {
            number: 49,
            text: "Excavation spoil placed > 15 m from drainage lines, bunded, and covered where inactive for 14 days or more",
            fcRefs: ["30", "36"],
          },
          {
            number: 50,
            text: "Water in excavations pumped through settlement or filtration before discharge; pump intakes kept clear of the excavation bed",
            fcRefs: ["64.1", "64.2"],
          },
          {
            number: 51,
            text: "Soil with contamination indications (arsenic-affected areas) excavated, segregated, covered and logged with a separate destination",
            fcRefs: ["37", "31"],
          },
          {
            number: 52,
            text: "Foundation works: concrete deliveries, pours and washout contained; no spillage of concrete, grout or curing compounds onto bare ground",
            fcRefs: ["64.1", "62"],
          },
          {
            number: 53,
            text: "Piling and drilling: cuttings, slurry and bentonite returns contained in tanks or lined pits, with no run-off from the working platform",
            fcRefs: ["64.2", "62"],
          },
          {
            number: 54,
            text: "Backfill and imported fill from licensed sources, free of contamination and of invasive species propagules",
            fcRefs: ["32", "46"],
          },
          {
            number: 55,
            text: "External works (roads, kerbs, trenches, utilities): open trenches protected, spoil bunded, inlets protected before paving",
            fcRefs: ["42", "72"],
          },
          {
            number: 56,
            text: "Areas where external works are complete surfaced, seeded or otherwise stabilized without delay",
            fcRefs: ["90", "91"],
          },
        ],
      },
    ],
    indicatorLabels: [
      "Total site area",
      "Area disturbed / open earthworks",
      "Area with temporary stabilization",
      "Area with final stabilization",
      "Areas inactive ≥ 14 days awaiting stabilization",
    ],
    logColumns: [
      "LER code",
      "Waste stream",
      "Quantity (t)",
      "Licensed operator / destination",
      "R / D operation code",
      "Diverted from landfill?",
      "e-GAR ref.",
    ],
    attachmentLabels: [
      "Approved ESC Plan drawing (revision inspected)",
      "Rainfall record for the reporting period",
      "Photographic annex",
      "Waste transport records (e-GAR) and licensed operator certificates",
      "Dewatering discharge records / analytical results, if applicable",
      "Environmental training and toolbox-talk records",
      "Incident and spill reports, if applicable",
      "Monthly waste summary: weighing tickets and quantities per stream",
      "Recovery / recycling certificates from the licensed operators (evidence of diverted percentage)",
      "Construction and demolition waste management plan (PPGRCD) in force",
    ],
  },
  iaq: {
    type: "iaq",
    title: "Relatório de inspeção e conformidade IAQ",
    titleEn: "Construction IAQ Inspection & Compliance Report",
    credit: "LEED EQ Credit — Construction Indoor Air Quality Management Plan",
    groups: [
      {
        id: "a",
        title: "A · Proteção dos sistemas AVAC (SMACNA 3.1)",
        titleEn: "A · HVAC protection (SMACNA 3.1)",
        items: [
          {
            number: 1,
            text: "Permanent HVAC equipment not operated during construction; where operation is unavoidable, it is approved in the IAQ Plan",
            fcRefs: [],
          },
          {
            number: 2,
            text: "Ductwork, AHUs and HVAC components delivered and stored sealed or capped, on dunnage, in a delimited area protected from dust and moisture",
            fcRefs: ["24.4", "62"],
          },
          {
            number: 3,
            text: "Open duct ends, grilles, diffusers and return openings sealed (plastic sheeting / tape) while works continue in the area",
            fcRefs: [],
          },
          {
            number: 4,
            text: "Where permanent AHUs are used: MERV 8 filtration (ASHRAE 52.2) at each return grille and return / transfer duct inlet, with no bypass",
            fcRefs: [],
          },
          {
            number: 5,
            text: "Filters inspected and replaced when loaded; every filter change recorded in Section 7",
            fcRefs: [],
          },
          {
            number: 6,
            text: "Mechanical rooms, plenums and shafts not used for storage of materials or waste",
            fcRefs: ["62"],
          },
          {
            number: 7,
            text: "No dust-producing activity carried out next to operating return-air or outdoor-air intakes",
            fcRefs: ["3"],
          },
        ],
      },
      {
        id: "b",
        title: "B · Controlo de fontes (SMACNA 3.2)",
        titleEn: "B · Source control (SMACNA 3.2)",
        items: [
          {
            number: 8,
            text: "Paints, coatings, adhesives and sealants used indoors as specified (low-emitting); product data and SDS available on site",
            fcRefs: [],
          },
          {
            number: 9,
            text: "Containers of VOC-emitting products kept closed when not in use and stored outside the building or in a ventilated area",
            fcRefs: ["18", "62"],
          },
          {
            number: 10,
            text: "Combustion plant (generators, compressors, heaters) not operated inside enclosed areas, or exhaust ducted to outside",
            fcRefs: ["52", "59"],
          },
          {
            number: 11,
            text: "Plant and vehicles not idling near building openings or air intakes; equipment maintained and free of visible exhaust emissions",
            fcRefs: ["52", "59"],
          },
          {
            number: 12,
            text: "Plant and equipment checked daily for leaks of fuel, lubricants and gaseous emissions; records available",
            fcRefs: ["54", "68"],
          },
          {
            number: 13,
            text: "Spill kits available at indoor work fronts using chemicals; any spill cleaned up immediately and recorded",
            fcRefs: ["63"],
          },
          {
            number: 14,
            text: "Solvents, chemical wash water and residues collected in sealed containers; not poured into drains or left inside the building",
            fcRefs: ["64.2", "67"],
          },
        ],
      },
      {
        id: "c",
        title: "C · Interrupção de vias de propagação (SMACNA 3.3)",
        titleEn: "C · Pathway interruption (SMACNA 3.3)",
        items: [
          {
            number: 15,
            text: "Work areas generating dust, fumes or odours isolated from clean and finished areas (temporary barriers, sheeting, zip walls)",
            fcRefs: [],
          },
          {
            number: 16,
            text: "Local exhaust or negative pressure provided in areas with high-emission works (sanding, adhesives, coatings)",
            fcRefs: [],
          },
          {
            number: 17,
            text: "Cutting and grinding of dusty materials done outdoors or with on-tool extraction / water suppression",
            fcRefs: ["3", "11.5"],
          },
          {
            number: 18,
            text: "Building openings controlled to prevent ingress of external dust from earthworks and haul roads (doors, louvres, temporary closures)",
            fcRefs: ["3", "11.5", "55"],
          },
          {
            number: 19,
            text: "Walk-off mats or cleaning points at building entrances; soil and mud not tracked into the building",
            fcRefs: ["45", "56"],
          },
          {
            number: 20,
            text: "Pulverulent materials delivered with loads covered and unloaded without dispersion near the building",
            fcRefs: ["53"],
          },
        ],
      },
      {
        id: "d",
        title: "D · Limpeza e organização (SMACNA 3.4)",
        titleEn: "D · Housekeeping (SMACNA 3.4)",
        items: [
          {
            number: 21,
            text: "Indoor work areas cleaned regularly by HEPA vacuum or wet methods; no dry sweeping or compressed-air blowing",
            fcRefs: ["45"],
          },
          {
            number: 22,
            text: "Accesses and areas around the building cleaned and watered to prevent dust accumulation and suspension",
            fcRefs: ["45", "55"],
          },
          {
            number: 23,
            text: "Waste removed from the building daily, stored in covered containers; no accumulation of waste inside",
            fcRefs: ["65", "69"],
          },
          {
            number: 24,
            text: "Water spills and standing water inside the building removed promptly",
            fcRefs: [],
          },
          {
            number: 25,
            text: "Porous and absorptive surfaces kept free of dust before installation and before closing ceilings / voids",
            fcRefs: [],
          },
          {
            number: 26,
            text: "Ducts, plenums and ceiling voids cleaned and inspected before closure and before final finishes",
            fcRefs: [],
          },
        ],
      },
      {
        id: "e",
        title: "E · Planeamento dos trabalhos (SMACNA 3.5)",
        titleEn: "E · Scheduling (SMACNA 3.5)",
        items: [
          {
            number: 27,
            text: "Sequencing planned so that absorptive materials are installed after wet and high-emission works have cured",
            fcRefs: [],
          },
          {
            number: 28,
            text: "High-VOC activities scheduled with ventilation / curing time before occupancy or installation of absorptive finishes",
            fcRefs: [],
          },
          {
            number: 29,
            text: "Flush-out or IAQ testing scheduled and coordinated with CBRE (if the EQ IAQ Assessment credit is pursued)",
            fcRefs: [],
          },
          {
            number: 30,
            text: "All filtration media replaced with the final design media immediately before occupancy",
            fcRefs: [],
          },
        ],
      },
      {
        id: "f",
        title: "F · Proteção dos materiais absorventes contra a humidade",
        titleEn: "F · Moisture protection of absorptive materials",
        items: [
          {
            number: 31,
            text: "Absorptive materials (insulation, gypsum board, ceiling tiles, duct liners, carpet) stored in a dry, covered, delimited area, off the ground",
            fcRefs: ["24.4", "62"],
          },
          {
            number: 32,
            text: "Installed absorptive materials protected from rain and water ingress; temporary weatherproofing of the envelope in place",
            fcRefs: [],
          },
          {
            number: 33,
            text: "Materials with water damage or mould growth rejected or removed and replaced; not installed",
            fcRefs: [],
          },
          {
            number: 34,
            text: "Water ingress and leak events logged, with source corrected and affected materials assessed",
            fcRefs: [],
          },
        ],
      },
      {
        id: "g",
        title: "G · Controlo do tabaco, formação e comunicação",
        titleEn: "G · Tobacco control, training and communication",
        items: [
          {
            number: 35,
            text: "Tobacco use prohibited inside the building and within 7.5 m of building entrances and air intakes; designated area located away",
            fcRefs: [],
          },
          {
            number: 36,
            text: "No-smoking and IAQ signage displayed at building entrances and work fronts",
            fcRefs: ["19"],
          },
          {
            number: 37,
            text: "IAQ Plan requirements included in the site induction and toolbox talks for workers and subcontractors; records kept",
            fcRefs: ["6"],
          },
          {
            number: 38,
            text: "Other:",
            fcRefs: [],
          },
        ],
      },
    ],
    indicatorLabels: [
      "Building enclosure weathertight (% of GFA)",
      "Areas with absorptive materials installed (m²)",
      "Areas with wet / high-VOC works in progress (m²)",
      "Permanent AHUs operated during construction (no.)",
      "Return / transfer openings with MERV 8 filtration (no.)",
      "Moisture or mould incidents recorded (no.)",
    ],
    logColumns: [
      "AHU / unit ref.",
      "Filter MERV rating",
      "In use? (Y/N)",
      "Zone served / location",
      "Openings sealed? (Y/N)",
      "Date installed / replaced",
      "Photo ref.",
    ],
    attachmentLabels: [
      "Approved Construction IAQ Management Plan (revision inspected)",
      "Photographic annex (dated, referenced to item no. and location)",
      "HVAC filtration log and filter product data (MERV rating)",
      "Records of delivery and storage of absorptive materials and HVAC components",
      "Product data / SDS of VOC-emitting products used inside the building",
      "IAQ induction and toolbox-talk records",
      "Moisture / water-ingress and mould incident reports, if applicable",
      "Spill and incident reports, if applicable",
      "Weekly Fichas de Controlo Ambiental issued during the reporting period",
      "Flush-out or IAQ testing plan / results, if applicable",
    ],
  },
};

/** Companion form metadata preserves sections 1–9, every table field, scope
 * note and sign-off from the model without adding fields to the template API. */
export const SITE_REPORT_MODEL_FIELDS = {
  esq: {
    sourceDocument: "ESQPLANSIN02.docx",
    coverFields: [
      "GC — company name",
      "GC — contract / package",
      "Report no.",
      "Date of issue",
      "Prepared by (name / signature)",
      "Submitted to",
    ],
    identificationFields: [
      "Project",
      "LEED project ID",
      "Address",
      "LEED rating system / version",
      "ESC Plan rev. inspected",
      "Construction phase",
    ],
    sections: [
      "1 · PROJECT AND REPORT IDENTIFICATION",
      "2 · SITE DISTURBANCE AND STABILIZATION STATUS",
      "3 · BMP COMPLIANCE CHECKLIST",
      "4 · NON-CONFORMITIES AND CORRECTIVE ACTIONS REQUIRED FOLLOWING THE LAST VISIT",
      "5 · CORRECTIVE ACTIONS CLOSED SINCE THE PREVIOUS REPORT",
      "6 · PHOTOGRAPHIC RECORD",
      "7 · WASTE GENERATED AND DIVERTED PAST MONTH",
      "8 · ATTACHMENTS TO THIS REPORT",
      "9 · SIGN-OFF",
    ],
    indicatorColumns: [
      "Indicator (ha)",
      "Start of month",
      "New this month",
      "End of month",
      "Notes",
    ],
    checklistColumns: [
      "#",
      "BMP verified",
      "FC Ref.",
      "C",
      "I",
      "NA",
      "Comments / corrective measures",
    ],
    nonConformityColumns: [
      "NC no.",
      "Date identified",
      "BMP no.",
      "Non-compliance found",
      "Corrective action",
      "Owner",
      "Deadline",
      "Date closed",
      "Photo ref.",
    ],
    closedActionColumns: [
      "NC no.",
      "Month raised",
      "BMP no.",
      "Action implemented",
      "Date closed",
      "Verified by",
      "Effective?",
    ],
    photoColumns: [
      "Photo ref.",
      "Date",
      "BMP no.",
      "Location on site",
      "Photo",
    ],
    signoffColumns: ["Role", "Name and position", "Signature", "Date"],
    signoffRoles: ["GC — LEED representative", "CBRE — LEED AP"],
    logSummaryLabels: ["Total", "Diverted from landfill (t) / % of total"],
    intro:
      "This report is prepared and signed by the General Contractor and submitted monthly to CBRE as evidence for the LEED SS prerequisite on Construction Activity Pollution Prevention.",
    checklistLegend: "C = correct · I = incorrect · NA = not applicable",
    scopeNotes: [
      "Item 40 also supports the LEED MR credit on Construction and Demolition Waste Management (minimum of five separated streams); it is recorded here for site convenience and is not part of the SS prerequisite scope.",
    ],
    photoNote: "Photographs must be dated and identify the BMP and location.",
    logNote:
      "Recovery and recycling rates support the LEED MR credit on Construction and Demolition Waste Management, not the ESC prerequisite. Report quantities as confirmed by the licensed operators and keep the weighing tickets, e-GAR records and recovery certificates as evidence.",
    certification:
      "The General Contractor certifies that the inspections recorded in this report were carried out on the dates stated, that the information is true, accurate and complete to the best of its knowledge, and that the non-conformities listed are being corrected within the deadlines set out in Section 4.",
  },
  iaq: {
    sourceDocument: "IAQPLANSIN02.docx",
    coverFields: [
      "GC — company name",
      "GC — contract / package",
      "Report no.",
      "Date of issue",
      "Prepared by (name / signature)",
      "Submitted to",
    ],
    identificationFields: [
      "Project",
      "LEED project ID",
      "Address",
      "LEED rating system / version",
      "IAQ Plan rev. inspected",
      "Construction phase",
    ],
    sections: [
      "1 · PROJECT AND REPORT IDENTIFICATION",
      "2 · BUILDING STATUS AND IAQ CONDITIONS",
      "3 · IAQ CONTROL MEASURES CHECKLIST",
      "4 · NON-CONFORMITIES AND CORRECTIVE ACTIONS REQUIRED FOLLOWING THE LAST VISIT",
      "5 · CORRECTIVE ACTIONS CLOSED SINCE THE PREVIOUS REPORT",
      "6 · PHOTOGRAPHIC RECORD",
      "7 · HVAC EQUIPMENT AND FILTRATION LOG",
      "8 · ATTACHMENTS TO THIS REPORT",
      "9 · SIGN-OFF",
    ],
    indicatorColumns: [
      "Indicator",
      "Start of month",
      "New this month",
      "End of month",
      "Notes",
    ],
    checklistColumns: [
      "#",
      "IAQ control measure verified",
      "FC Ref.",
      "C",
      "I",
      "NA",
      "Comments / corrective measures",
    ],
    nonConformityColumns: [
      "NC no.",
      "Date identified",
      "Item no.",
      "Non-compliance found",
      "Corrective action",
      "Owner",
      "Deadline",
      "Date closed",
      "Photo ref.",
    ],
    closedActionColumns: [
      "NC no.",
      "Month raised",
      "Item no.",
      "Action implemented",
      "Date closed",
      "Verified by",
      "Effective?",
    ],
    photoColumns: [
      "Photo ref.",
      "Date",
      "Item no.",
      "Location on site",
      "Photo",
    ],
    signoffColumns: ["Role", "Name and position", "Signature", "Date"],
    signoffRoles: ["GC — LEED representative", "CBRE — LEED AP"],
    logSummaryLabels: [
      "Total AHUs operated during construction",
      "Final design filters installed before occupancy (date / MERV)",
    ],
    intro:
      "This report is prepared and signed by the General Contractor and submitted monthly to CBRE as evidence for the LEED EQ credit on Construction Indoor Air Quality Management Plan. Control measures follow the SMACNA IAQ Guidelines for Occupied Buildings under Construction, 2nd ed. 2007 (ANSI/SMACNA 008-2008), Chapter 3, and are cross-referenced to the DCAPE measures in the weekly Ficha de Controlo Ambiental.",
    checklistLegend:
      "C = correct · I = incorrect · NA = not applicable · FC Ref. = measure no. in the weekly Ficha de Controlo Ambiental (SIN0201-TSL-XX-XX-RP-N-00017) · — = no equivalent DCAPE measure; verified through this report only",
    scopeNotes: [
      "Item 8 also supports the LEED EQ credit on Low-Emitting Materials and item 29 the LEED EQ credit on Indoor Air Quality Assessment; they are recorded here for site convenience and are not part of the Construction IAQ Management Plan scope. Items with FC Ref. are also reported weekly in the Ficha de Controlo Ambiental; the result recorded here should be consistent with the weekly fichas issued during the reporting period.",
    ],
    photoNote:
      "Photographs must be dated and identify the control measure no. and location. Cover each SMACNA control measure category (A–E) and moisture protection (F) on separate occasions during construction.",
    logNote:
      "Record every permanent air-handling unit that is run during construction and each filter change. Keep filter product data (MERV rating per ASHRAE 52.2), delivery notes and dated photographs of the filtration at return grilles and duct inlets as evidence. Final filter replacement must take place immediately before occupancy.",
    certification:
      "The General Contractor certifies that the inspections recorded in this report were carried out on the dates stated, that the information is true, accurate and complete to the best of its knowledge, and that the non-conformities listed are being corrected within the deadlines set out in Section 4.",
  },
} as const;

export function getSiteReportTemplate(
  type: SiteReportType
): SiteReportTemplate {
  const template = templates[type];
  if (!template) throw new Error("Unsupported site report type.");
  // Callers may edit form state without mutating the authoritative model.
  return {
    ...template,
    groups: template.groups.map(group => ({
      ...group,
      items: group.items.map(item => ({ ...item, fcRefs: [...item.fcRefs] })),
    })),
    indicatorLabels: [...template.indicatorLabels],
    logColumns: [...template.logColumns],
    attachmentLabels: [...template.attachmentLabels],
  };
}

export function siteReportSignoffKey(role: string, field: string): string {
  return `${role} — ${field}`;
}

/** A genuinely blank model: no project-specific defaults, sample observations,
 * inferred compliance, generated quantities, signatures, or photo selections. */
export function blankSiteReportContent(
  type: SiteReportType
): SiteReportContent {
  const template = getSiteReportTemplate(type);
  const fields = SITE_REPORT_MODEL_FIELDS[type];
  const emptyRow = (columns: readonly string[]) =>
    Object.fromEntries(columns.map(column => [column, ""]));
  return {
    identification: emptyRow([
      ...fields.coverFields,
      ...fields.identificationFields,
    ]),
    indicators: template.indicatorLabels.map(label => ({
      label,
      start: "",
      added: "",
      end: "",
      notes: "",
    })),
    items: template.groups.flatMap(group =>
      group.items.map(item => ({
        number: item.number,
        status: "pending" as const,
        comment: "",
      }))
    ),
    nonConformities: Array.from({ length: 4 }, () =>
      emptyRow(fields.nonConformityColumns)
    ),
    closedActions: Array.from({ length: 3 }, () =>
      emptyRow(fields.closedActionColumns)
    ),
    logs: [
      ...Array.from({ length: 6 }, () => emptyRow(template.logColumns)),
      ...fields.logSummaryLabels.map(label => ({
        ...emptyRow(template.logColumns),
        [template.logColumns[0]]: label,
      })),
    ],
    attachments: template.attachmentLabels.map(label => ({
      label,
      checked: false,
    })),
    signoff: emptyRow(
      fields.signoffRoles.flatMap(role =>
        fields.signoffColumns
          .slice(1)
          .map(field => siteReportSignoffKey(role, field))
      )
    ),
  };
}
