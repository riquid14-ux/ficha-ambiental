import {
  LEED_MATERIAL_LIBRARY,
  type LeedBuildingArea,
} from "./leed-material-library";

export type Vec3 = readonly [number, number, number];

export type BuildingSolid = {
  position: Vec3;
  size: Vec3;
  color: string;
  rotationY?: number;
  shape?: "box" | "cylinder";
};

export type BuildingPiece = {
  id: string;
  area: LeedBuildingArea;
  label: string;
  labelEn: string;
  color: string;
  offset: Vec3;
  solids: BuildingSolid[];
  templateIds: string[];
};

/**
 * Referência arquitetónica esquemática, NÃO BIM, inventário instalado ou
 * especificação LEED. As associações à biblioteca são elementos a verificar;
 * dimensões, repetição de equipamentos e PV são apenas ilustrativos.
 *
 * Edifício nominal 80 × 52, eixo Y para cima, norte = -Z, este = +X.
 * Positions são centros absolutos na posição montada (explosion = 0).
 * Size é a caixa envolvente; cilindros verticais usam diâmetro em X/Z e altura
 * em Y. Só há rotação Y: tubos horizontais são pequenos prismas, não cilindros
 * deitados que exigiriam um contrato de rotação diferente. Cores opacas;
 * os painéis azuis sugerem vidro, sem depender de transparência ou de Three.js.
 */
const C = {
  concrete: "#BEC5C2",
  steel: "#71848C",
  white: "#F0F3F2",
  grey: "#D5DDDF",
  dark: "#35474C",
  seam: "#B6C3C7",
  blue: "#337D9D",
  glass: "#A5CDDB",
  green: "#5BA982",
  led: "#65E8A6",
  insulation: "#DBDED2",
  paving: "#A7B4B7",
  copper: "#B99A70",
};

function box(
  position: Vec3,
  size: Vec3,
  color: string,
  rotationY?: number
): BuildingSolid {
  return rotationY === undefined
    ? { position, size, color, shape: "box" }
    : { position, size, color, shape: "box", rotationY };
}

function cylinder(
  position: Vec3,
  diameter: number,
  height: number,
  color: string
): BuildingSolid {
  return {
    position,
    size: [diameter, height, diameter],
    color,
    shape: "cylinder",
  };
}

function piece(
  id: string,
  area: LeedBuildingArea,
  label: string,
  labelEn: string,
  color: string,
  offset: Vec3,
  templateIds: string[],
  solids: BuildingSolid[]
): BuildingPiece {
  return { id, area, label, labelEn, color, offset, solids, templateIds };
}

function foundation(): BuildingPiece {
  const solids = [box([0, 0.6, 0], [82, 0.6, 54], C.concrete)];
  for (const x of [-35, -14, 14, 35]) {
    for (const z of [-21, 0, 21]) {
      solids.push(box([x, 0.1, z], [3, 1.3, 3], C.concrete));
    }
  }
  // Rebar is a visible schematic sample at the slab edge, not a bar schedule.
  for (const x of [-30, -10, 10, 30]) {
    solids.push(box([x, 0.94, 24.8], [12, 0.08, 0.08], C.steel));
  }
  return piece(
    "concrete-foundation",
    "estrutura",
    "Fundações e laje de betão",
    "Concrete foundations and slab",
    C.concrete,
    [0, 0, 0],
    ["concrete", "rebar"],
    solids
  );
}

function steelFrame(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (const x of [-35, -14, 14, 35]) {
    for (const z of [-21, 0, 21]) {
      // Open H-section: web plus flanges, rather than a single solid column.
      solids.push(
        box([x, 6.6, z], [0.16, 11.4, 0.6], C.steel),
        box([x - 0.28, 6.6, z], [0.12, 11.4, 0.8], C.steel),
        box([x + 0.28, 6.6, z], [0.12, 11.4, 0.8], C.steel)
      );
    }
    solids.push(box([x, 12.1, 0], [0.5, 0.8, 51.5], C.steel));
  }
  for (const z of [-21, 0, 21]) {
    solids.push(box([0, 12.1, z], [79, 0.8, 0.5], C.steel));
  }
  return piece(
    "steel-frame",
    "estrutura",
    "Pórticos metálicos · pilares e vigas",
    "Steel frames · columns and beams",
    C.steel,
    [0, 16, 0],
    ["structural-steel"],
    solids
  );
}

function longFacade(north: boolean): BuildingPiece {
  const z = north ? -26.2 : 26.2;
  const outward = north ? -1 : 1;
  const solids: BuildingSolid[] = [];
  // Modular skins and narrow joints, plus base and parapet trims.
  for (let i = 0; i < 10; i++) {
    solids.push(
      box([-36 + i * 8, 6.9, z], [7.9, 12, 0.34], i % 2 ? C.white : "#E8EEEC")
    );
  }
  for (let i = 1; i < 10; i++) {
    solids.push(
      box([-40 + i * 8, 6.9, z + outward * 0.19], [0.08, 11.8, 0.08], C.seam)
    );
  }
  solids.push(
    box([0, 1.1, z + outward * 0.19], [80, 0.25, 0.12], C.blue),
    box([0, 12.85, z], [80.4, 0.2, 0.52], C.grey)
  );
  for (const x of [-24, 0, 24]) {
    solids.push(box([x, 2.65, z + outward * 0.22], [2.2, 3.4, 0.12], C.blue));
  }
  return piece(
    north ? "facade-north" : "facade-south",
    "fachada",
    north ? "Fachada norte · painéis" : "Fachada sul · painéis",
    north ? "North façade · panels" : "South façade · panels",
    C.white,
    [0, 2, outward * 20],
    ["facade-panels", "insulation"],
    solids
  );
}

function shortFacade(east: boolean): BuildingPiece {
  const x = east ? 40.2 : -40.2;
  const outward = east ? 1 : -1;
  const solids: BuildingSolid[] = [];
  for (let i = 0; i < 8; i++) {
    solids.push(
      box(
        [x, 6.9, -22.75 + i * 6.5],
        [0.34, 12, 6.4],
        east ? C.white : "#DCE8E8"
      )
    );
  }
  solids.push(
    box([x, 12.85, 0], [0.52, 0.2, 52.4], C.grey),
    box([x + outward * 0.2, 1.1, 0], [0.12, 0.25, 52], C.blue)
  );
  if (east) {
    for (const z of [-8, 8]) {
      solids.push(box([x + 0.22, 2.65, z], [0.12, 3.4, 2.2], C.blue));
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const z = -11 + i * 5;
      solids.push(
        box([x - 0.22, 3.4, z], [0.12, 3.6, 4.8], C.glass),
        box([x - 0.31, 3.4, z + 2.45], [0.12, 3.9, 0.1], C.steel)
      );
    }
    solids.push(box([-41.8, 5.6, -3.5], [3.2, 0.2, 21], C.white));
  }
  return piece(
    east ? "facade-east" : "facade-west",
    "fachada",
    east ? "Fachada este · acessos técnicos" : "Fachada oeste · envidraçados",
    east ? "East façade · service access" : "West façade · glazing",
    east ? C.white : C.glass,
    [outward * 20, 2, 0],
    east
      ? ["facade-panels", "insulation"]
      : ["facade-panels", "glazing", "insulation"],
    solids
  );
}

function roofInsulation(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (let i = 0; i < 8; i++) {
    solids.push(box([-35 + i * 10, 12.7, 0], [9.94, 0.2, 52], C.insulation));
  }
  solids.push(box([0, 12.57, 0], [80, 0.05, 52], C.grey));
  return piece(
    "roof-insulation",
    "cobertura",
    "Cobertura · isolamento e pára-vapor",
    "Roof · insulation and vapour control",
    C.insulation,
    [0, 23, 0],
    ["roof-insulation"],
    solids
  );
}

function roofMembrane(): BuildingPiece {
  const solids = [box([0, 12.96, 0], [81, 0.12, 53], C.white)];
  for (const z of [-26.3, 26.3]) {
    solids.push(box([0, 13.4, z], [81, 0.76, 0.3], C.grey));
  }
  for (const x of [-40.3, 40.3]) {
    solids.push(box([x, 13.4, 0], [0.3, 0.76, 52.3], C.grey));
  }
  for (const x of [-28, 28]) {
    solids.push(box([x, 13.04, -24], [0.7, 0.05, 0.7], C.dark));
  }
  return piece(
    "roof-membrane",
    "cobertura",
    "Cobertura · membrana e remates",
    "Roof · membrane and trims",
    C.white,
    [0, 27, 0],
    ["roof-membrane"],
    solids
  );
}

function illustrativePv(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  // Central strip leaves the outer roof zones free for the illustrative AHUs.
  for (const z of [-2, 3]) {
    for (let i = 0; i < 6; i++) {
      const x = -25 + i * 10;
      solids.push(
        box([x, 13.6, z], [8, 0.2, 3.6], "#2D5870"),
        box([x, 13.32, z], [7.6, 0.48, 0.16], C.steel)
      );
    }
  }
  solids.push(box([34, 13.66, 3], [1.2, 1.2, 1.5], C.grey));
  return piece(
    "roof-pv-illustrative",
    "cobertura",
    "PV de cobertura · ilustração da biblioteca, não instalado",
    "Roof PV · library illustration, not installed",
    C.blue,
    [0, 35, 0],
    ["pv"],
    solids
  );
}

function raisedFloor(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (let i = 0; i < 6; i++) {
    solids.push(box([-22.5 + i * 9, 1.42, 0], [8.92, 0.16, 28], C.grey));
  }
  for (const x of [-24, -8, 8, 24]) {
    for (const z of [-12, 0, 12]) {
      solids.push(cylinder([x, 1.12, z], 0.18, 0.44, C.steel));
    }
  }
  for (const z of [-13.6, 13.6]) {
    solids.push(box([0, 1.51, z], [54, 0.03, 0.08], C.green));
  }
  return piece(
    "hall-raised-floor",
    "salas_servidores",
    "Sala de dados · pavimento técnico",
    "Data hall · raised access floor",
    C.grey,
    [0, 4, 0],
    ["raised-floor"],
    solids
  );
}

function rackHall(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (const z of [-9, -3, 3, 9]) {
    for (let i = 0; i < 8; i++) {
      const x = -22 + i * 6;
      solids.push(
        box([x, 3.6, z], [2.1, 4.2, 2.2], C.dark),
        box([x, 4.9, z + (z < 0 ? 1.12 : -1.12)], [0.75, 0.08, 0.04], C.led)
      );
    }
  }
  for (const z of [-6, 6]) {
    solids.push(box([0, 6, z], [47, 0.14, 3.5], C.glass));
    for (const x of [-24, 24]) {
      solids.push(box([x, 3.7, z], [0.1, 4.4, 3.5], C.glass));
    }
  }
  return piece(
    "hall-racks",
    "salas_servidores",
    "Sala de dados · bastidores e contenção",
    "Data hall · racks and aisle containment",
    C.dark,
    [0, 7, 0],
    ["rack", "containment"],
    solids
  );
}

function electricalBlock(east: boolean): BuildingPiece {
  const center = east ? 14.5 : -14.5;
  const solids = [box([center, 1.02, 21], [26, 0.24, 8], C.grey)];
  for (let i = 0; i < 3; i++) {
    const x = center - 8 + i * 8;
    solids.push(
      box([x, 2.85, 23.3], [2.6, 3.4, 1.5], C.white),
      box([x, 4.02, 24.07], [0.9, 0.12, 0.04], C.led),
      box([x, 2.45, 21], [2.6, 2.6, 1.3], C.dark)
    );
  }
  solids.push(
    box([center - 6, 2.7, 18.5], [3, 3.1, 2.1], C.blue),
    box([center + 6, 2.7, 18.5], [5, 3.1, 1.4], C.grey)
  );
  for (let i = 0; i < 4; i++) {
    solids.push(
      box([center - 7.1 + i * 0.7, 2.7, 19.63], [0.1, 2.5, 0.15], C.steel)
    );
  }
  solids.push(
    box([center, 6.7, 19.9], [22, 0.4, 0.5], C.copper),
    box([center, 4.02, 18.5], [0.3, 5.7, 0.3], C.copper),
    box([center, 3.6, 16.85], [26, 4.9, 0.12], C.white)
  );
  return piece(
    east ? "electrical-east" : "electrical-west",
    "eletrico",
    east
      ? "Bloco elétrico este · UPS e transformador"
      : "Bloco elétrico oeste · UPS e transformador",
    east
      ? "East electrical block · UPS and transformer"
      : "West electrical block · UPS and transformer",
    C.green,
    [east ? 10 : -10, 4, 12],
    ["transformer", "ups", "busway"],
    solids
  );
}

function mechanicalRoom(): BuildingPiece {
  const solids = [box([0, 1.02, -21], [76, 0.24, 8], C.grey)];
  for (const x of [-27, -9, 9, 27]) {
    // Chiller base, heat-exchanger shells, control face and small pump.
    solids.push(
      box([x, 1.36, -22.5], [7, 0.44, 3.6], C.steel),
      box([x, 2.6, -22.5], [6.6, 2, 3.2], C.blue),
      cylinder([x - 1.8, 3.8, -22.5], 1.5, 0.4, C.grey),
      cylinder([x + 1.8, 3.8, -22.5], 1.5, 0.4, C.grey),
      box([x, 2.5, -20.85], [1.1, 1.4, 0.15], C.white),
      cylinder([x, 1.75, -18.3], 1.1, 1.2, C.blue)
    );
  }
  solids.push(
    box([0, 4.5, -18.8], [71, 0.32, 0.32], C.blue),
    box([0, 5.3, -19.6], [71, 0.32, 0.32], C.green)
  );
  for (const x of [-27, -9, 9, 27]) {
    solids.push(box([x, 3.1, -18.8], [0.26, 2.8, 0.26], C.blue));
  }
  return piece(
    "mechanical-room",
    "arrefecimento",
    "Sala mecânica · chillers, bombas e coletores",
    "Mechanical room · chillers, pumps and headers",
    C.blue,
    [0, 4, -12],
    ["pipes"],
    solids
  );
}

function indoorHvac(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (const z of [-9, 9]) {
    solids.push(box([0, 9.2, z], [52, 0.8, 1.1], C.grey));
  }
  for (const x of [-20, 0, 20]) {
    solids.push(box([x, 8.4, 0], [0.8, 0.7, 26], C.grey));
  }
  for (const z of [-12.6, 12.6]) {
    for (const x of [-19, 0, 19]) {
      solids.push(
        box([x, 2.9, z], [2.4, 2.8, 1.1], C.white),
        box([x, 3.6, z + (z < 0 ? 0.57 : -0.57)], [2, 0.8, 0.05], C.steel)
      );
    }
  }
  for (const x of [-22, 22]) {
    solids.push(box([x, 5.4, -15.2], [0.8, 7.8, 0.8], C.grey));
  }
  return piece(
    "hvac-interior",
    "arrefecimento",
    "AVAC interior · condutas e unidades de sala",
    "Indoor HVAC · ducts and room units",
    C.grey,
    [0, 12, 0],
    ["crac"],
    solids
  );
}

function rooftopHvac(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (const z of [-16, 16]) {
    for (const x of [-24, 0, 24]) {
      solids.push(
        box([x, 14.2, z], [6, 2.2, 3.8], C.grey),
        cylinder([x - 1.5, 15.39, z], 1.7, 0.16, C.dark),
        cylinder([x + 1.5, 15.39, z], 1.7, 0.16, C.dark),
        box([x, 13.7, z + (z < 0 ? 3.8 : -3.8)], [1, 1.1, 3.8], C.grey)
      );
    }
    solids.push(
      box([0, 13.7, z + (z < 0 ? 5.5 : -5.5)], [62, 1.1, 1.2], C.grey)
    );
  }
  return piece(
    "hvac-roof",
    "arrefecimento",
    "AVAC de cobertura · UTA e ventiladores",
    "Rooftop HVAC · AHUs and fans",
    C.grey,
    [0, 31, 0],
    ["crac"],
    solids
  );
}

function dryCoolerYard(): BuildingPiece {
  const solids: BuildingSolid[] = [];
  for (let i = 0; i < 5; i++) {
    const z = -16 + i * 8;
    solids.push(
      box([55, 0.2, z], [6, 0.4, 6], C.concrete),
      box([55, 1.9, z], [5, 3, 5.4], C.white),
      cylinder([55, 3.52, z - 1.3], 1.9, 0.2, C.dark),
      cylinder([55, 3.52, z + 1.3], 1.9, 0.2, C.dark),
      box([52.45, 1.9, z], [0.1, 2.4, 4.8], C.steel)
    );
  }
  solids.push(
    box([49, 0.95, 0], [0.28, 0.28, 37], C.blue),
    box([48, 1.45, 0], [0.28, 0.28, 37], C.green)
  );
  return piece(
    "dry-cooler-yard",
    "arrefecimento",
    "Parque de arrefecedores secos",
    "Dry cooler yard",
    C.white,
    [10, 0, 0],
    ["dry-cooler", "pipes"],
    solids
  );
}

function generatorRow(second: boolean): BuildingPiece {
  const z = second ? 43 : 33;
  const solids = [box([5, 0.2, z], [62, 0.4, 6], C.concrete)];
  for (let i = 0; i < 5; i++) {
    const x = -19 + i * 12;
    solids.push(
      // Day tank below an enclosure; grille, stack and silencer remain legible.
      box([x, 0.8, z], [7.2, 0.8, 3.8], C.dark),
      box([x, 2.7, z], [7, 3, 3.8], C.white),
      box([x, 2.7, z - 1.96], [5.9, 2.3, 0.1], C.steel),
      cylinder([x + 2.1, 4.8, z + 0.7], 0.4, 2, C.dark),
      cylinder([x + 2.1, 4.6, z + 0.7], 0.85, 0.8, C.grey),
      box([x - 2.2, 3.3, z + 1.96], [0.35, 0.12, 0.04], C.led)
    );
  }
  solids.push(box([5, 0.55, z - 2.7], [60, 0.28, 0.28], C.steel));
  return piece(
    second ? "generator-row-b" : "generator-row-a",
    "geradores",
    second
      ? "Geradores · linha B e depósitos de diesel"
      : "Geradores · linha A e depósitos de diesel",
    second
      ? "Generators · row B and diesel tanks"
      : "Generators · row A and diesel tanks",
    C.white,
    [0, 0, 10],
    ["generator", "fuel-tank", "exhaust"],
    solids
  );
}

function waterPlant(): BuildingPiece {
  const solids = [box([27, 0.2, -40], [19, 0.4, 9], C.concrete)];
  for (const x of [22, 32]) {
    solids.push(
      cylinder([x, 3.8, -40], 4.5, 6.8, C.grey),
      cylinder([x, 7.3, -40], 4.3, 0.2, C.white),
      cylinder([x, 1.2, -40], 4.58, 0.12, C.blue),
      cylinder([x, 6.4, -40], 4.58, 0.12, C.blue)
    );
  }
  // Rainwater storage and a small filtration/dosing skid; no asserted capacity.
  solids.push(
    cylinder([4, 2.15, -40], 5, 3.5, C.blue),
    box([11, 0.6, -40], [4.2, 0.4, 3.2], C.steel),
    cylinder([10, 2.3, -40], 1.4, 3, C.white),
    cylinder([12, 2.3, -40], 1.4, 3, C.white),
    box([14, 1.8, -40], [1.1, 2.8, 1.1], C.green),
    box([19, 1.3, -32], [30, 0.3, 0.3], C.blue),
    box([4, 1.3, -35.8], [0.3, 0.3, 8.4], C.blue),
    box([32, 1.3, -35.8], [0.3, 0.3, 8.4], C.blue),
    box([4, 1.3, -28], [0.3, 0.3, 8], C.blue),
    box([4, 6.8, -27.2], [0.3, 11, 0.3], C.blue)
  );
  return piece(
    "water-plant",
    "agua",
    "Água · reservatórios, pluviais e filtração",
    "Water · vessels, rainwater and filtration",
    C.blue,
    [0, 0, -10],
    ["rainwater", "water-treatment"],
    solids
  );
}

function sanitaryFitout(): BuildingPiece {
  const solids = [box([-34, 1.02, 10], [8, 0.24, 8], "#DCE6E4")];
  for (let i = 0; i < 3; i++) {
    const z = 7.3 + i * 2.6;
    solids.push(
      box([-34, 2.65, z + 1.2], [7.8, 3, 0.1], C.grey),
      box([-36.4, 1.55, z], [0.9, 0.8, 1.2], C.white),
      box([-36.4, 2.05, z - 0.45], [0.9, 0.9, 0.35], C.white),
      box([-31.5, 1.85, z], [1.2, 0.22, 0.8], C.white),
      cylinder([-31.5, 2.12, z], 0.1, 0.32, C.steel)
    );
  }
  solids.push(box([-30.7, 1.35, 10], [0.12, 0.12, 7.8], C.blue));
  return piece(
    "sanitary-fitout",
    "agua",
    "Escritórios · instalações sanitárias",
    "Offices · sanitary fixtures",
    C.glass,
    [-12, 4, 8],
    ["plumbing"],
    solids
  );
}

function connectivity(): BuildingPiece {
  const solids = [box([34, 1.02, 0], [8, 0.24, 28], C.grey)];
  for (const z of [-9, -3, 3, 9]) {
    solids.push(
      box([33, 3.35, z], [2, 4.4, 1.6], "#28566B"),
      box([33, 4.8, z - 0.83], [0.6, 0.07, 0.04], C.led),
      box([35.9, 2.8, z], [1, 1.2, 1.2], C.grey)
    );
  }
  for (const x of [30.5, 37]) {
    solids.push(
      box([x, 6.4, 0], [0.45, 0.15, 25], C.steel),
      box([x, 6.52, 0], [0.12, 0.08, 25], C.green)
    );
  }
  for (const z of [-11, 11]) {
    solids.push(
      box([42, 0.28, z], [2.2, 0.18, 2.2], C.dark),
      box([39.6, 0.55, z], [4.8, 0.14, 0.14], C.green)
    );
  }
  return piece(
    "fiber-rooms",
    "conectividade",
    "Conectividade · salas e entradas de fibra",
    "Connectivity · rooms and fibre entries",
    C.blue,
    [12, 4, 0],
    ["fiber", "cable-trays", "network"],
    solids
  );
}

function officeFitout(): BuildingPiece {
  const solids = [box([-34, 1.02, -5], [8, 0.24, 18], "#CAD7D2")];
  for (const z of [-10, -4, 2]) {
    solids.push(
      box([-34, 3.5, z + 2.5], [8, 4.7, 0.12], C.white),
      box([-32.2, 3.5, z], [0.12, 4.7, 4.8], C.glass),
      box([-35.5, 1.95, z], [2.5, 0.15, 1.6], "#C7BAA4"),
      box([-35.5, 1.55, z], [0.18, 0.8, 1.2], C.steel),
      cylinder([-33.7, 1.65, z], 0.8, 1, C.dark),
      box([-34, 6, z], [6.8, 0.14, 4.7], C.white)
    );
  }
  // No fit-out template exists in this library; do not invent an ID or map
  // furniture to an unrelated material. This ancillary room remains selectable.
  return piece(
    "office-fitout",
    "salas_servidores",
    "Zona de apoio · escritórios esquemáticos",
    "Support zone · schematic offices",
    C.green,
    [-12, 4, -8],
    [],
    solids
  );
}

function exterior(): BuildingPiece {
  const solids = [
    box([-49, 0.2, 0], [10, 0.4, 52], C.paving),
    box([-43.5, 0.3, 0], [1, 0.6, 52], C.grey),
    box([-33, 0.2, 34], [12, 0.4, 12], C.concrete),
  ];
  for (let i = 0; i < 9; i++) {
    solids.push(box([-49, 0.42, -24 + i * 6], [9, 0.04, 0.1], C.white));
  }
  for (const z of [-15, 3, 21]) {
    solids.push(
      box([-49, 0.43, z], [8.5, 0.04, 5.6], C.green),
      box([-44.8, 1.4, z], [0.6, 1.9, 0.5], C.white),
      box([-45.13, 1.75, z], [0.05, 0.28, 0.22], C.led)
    );
  }
  for (const z of [-20, 0, 20]) {
    solids.push(
      cylinder([-59, 3, z], 0.18, 6, C.steel),
      box([-58.5, 6.05, z], [1.3, 0.2, 0.5], C.white),
      box([-58.5, 5.93, z], [0.9, 0.04, 0.34], C.glass)
    );
  }
  for (const z of [-20, -6, 8, 22]) {
    solids.push(
      box([-62, 0.28, z], [3, 0.56, 6], C.grey),
      box([-62, 0.9, z], [2.5, 0.7, 5.4], C.green)
    );
  }
  return piece(
    "exterior-paving-ev",
    "exterior",
    "Exterior · pavimento, parque EV e vegetação",
    "Exterior · paving, EV parking and planting",
    C.green,
    [-10, 0, 0],
    ["paving", "landscape", "lighting"],
    solids
  );
}

/** Independently selectable/explodable parts, not merely one block per area. */
export const BUILDING_PIECES: BuildingPiece[] = [
  foundation(),
  steelFrame(),
  longFacade(true),
  longFacade(false),
  shortFacade(true),
  shortFacade(false),
  roofInsulation(),
  roofMembrane(),
  illustrativePv(),
  raisedFloor(),
  rackHall(),
  electricalBlock(false),
  electricalBlock(true),
  mechanicalRoom(),
  indoorHvac(),
  rooftopHvac(),
  dryCoolerYard(),
  generatorRow(false),
  generatorRow(true),
  waterPlant(),
  sanitaryFitout(),
  connectivity(),
  officeFitout(),
  exterior(),
];

// Extend documentary associations, not geometry or installed inventory. Every
// reference material is reachable from an appropriate existing system piece.
const linkedTemplates = new Set(
  BUILDING_PIECES.flatMap(piece => piece.templateIds)
);
for (const template of LEED_MATERIAL_LIBRARY) {
  if (linkedTemplates.has(template.id)) continue;
  const areaPieces = BUILDING_PIECES.filter(
    piece => piece.area === template.area
  );
  let preferred: string | undefined;
  if (template.area === "estrutura")
    preferred = /aluminium|anchors|timber/.test(template.id)
      ? "steel-frame"
      : "concrete-foundation";
  else if (template.area === "fachada")
    preferred = /frames|doors/.test(template.id)
      ? "facade-west"
      : "facade-north";
  else if (template.area === "cobertura") preferred = "roof-membrane";
  else if (template.area === "salas_servidores")
    preferred = /floor|carpet/.test(template.id)
      ? "hall-raised-floor"
      : /fire/.test(template.id)
        ? "hall-racks"
        : "office-fitout";
  else if (template.area === "arrefecimento")
    preferred = /chiller|cooling-tower/.test(template.id)
      ? "dry-cooler-yard"
      : /ventilation|ductwork/.test(template.id)
        ? "hvac-interior"
        : "mechanical-room";
  else if (template.area === "agua")
    preferred = /faucet|showers|wc|urinals|dhw/.test(template.id)
      ? "sanitary-fitout"
      : "water-plant";
  const piece = areaPieces.find(item => item.id === preferred) || areaPieces[0];
  if (!piece)
    throw new Error(`Missing schematic system for material ${template.id}`);
  piece.templateIds.push(template.id);
  linkedTemplates.add(template.id);
}

/** Fixed, compact site; intentionally no ocean or giant landscape. */
export const SITE_SOLIDS: BuildingSolid[] = [
  box([0, -0.25, 0], [135, 0.5, 110], "#DCE2DF"),
  box([0, 0.04, -51], [126, 0.08, 5], C.paving),
  box([0, 0.04, 51], [126, 0.08, 5], C.paving),
  box([-65, 0.04, 0], [4, 0.08, 106], C.paving),
  box([65, 0.04, 0], [4, 0.08, 106], C.paving),
  ...[-40, -20, 0, 20, 40].map(x =>
    box([x, 0.01, 0], [0.06, 0.02, 96], "#C9D3D0")
  ),
  ...[-40, -20, 0, 20, 40].map(z =>
    box([0, 0.01, z], [124, 0.02, 0.06], "#C9D3D0")
  ),
];

/** Fixed landscaping, shared by both renderers, outside the explodable pieces.
 * Illustrative only: no species, irrigation, installed quantity or LEED claim.
 * Low-poly cylinders and boxes keep the compatible canvas path lightweight.
 */
export const LANDSCAPE_SOLIDS: BuildingSolid[] = [
  box([-30, 0.06, -40], [46, 0.12, 12], "#A1BC83"),
  box([52, 0.06, -39], [18, 0.12, 15], "#A1BC83"),
  box([49, 0.06, 39], [22, 0.12, 15], "#AAC48A"),
  box([-49, 0.06, 40], [20, 0.12, 15], "#AAC48A"),
  box([-57, 0.06, 0], [4, 0.12, 51], "#A1BC83"),
  ...(
    [
      [-46, -41],
      [-29, -41],
      [-12, -41],
      [52, -39],
      [45, 39],
      [55, 42],
      [-50, 40],
      [-43, 44],
    ] as const
  ).flatMap(([x, z], index) => [
    // Trunks start on the lawn; canopy tiers touch rather than float.
    cylinder([x, 1.92, z], 0.46, 3.6, "#89725A"),
    cylinder([x, 4.02, z], 4.2, 2.6, index % 2 ? "#6F9765" : "#5E895E"),
    cylinder([x, 5.62, z], 2.8, 1.2, "#82A771"),
  ]),
  ...([-21, -7, 7, 21] as const).map(z =>
    box([-57, 0.65, z], [2.8, 1.06, 3.2], "#789C65")
  ),
  ...(
    [
      [-38, -36],
      [-20, -36],
      [46, -34],
      [57, 35],
    ] as const
  ).map(([x, z]) => cylinder([x, 0.62, z], 2.6, 1, "#88A86F")),
];

/** Pure translation: finite values clamp to 0..100; all non-finite input = 0. */
export function pieceOffset(
  piece: BuildingPiece,
  explosion: number
): [number, number, number] {
  const fraction = Number.isFinite(explosion)
    ? Math.min(100, Math.max(0, explosion)) / 100
    : 0;
  // Canonical positive zero also avoids -0 for west/north offsets when mounted.
  return piece.offset.map(value =>
    fraction === 0 || value === 0 ? 0 : value * fraction
  ) as [number, number, number];
}
