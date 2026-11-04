import { describe, expect, it, vi } from "vitest";
import {
  BUILDING_PIECES,
  SITE_SOLIDS,
  pieceOffset,
  type BuildingPiece,
  type BuildingSolid,
  type Vec3,
} from "../shared/leed-building-model";
import {
  LEED_MATERIAL_LIBRARY,
  type LeedBuildingArea,
} from "../shared/leed-material-library";

const AREAS: LeedBuildingArea[] = [
  "estrutura",
  "fachada",
  "cobertura",
  "salas_servidores",
  "eletrico",
  "arrefecimento",
  "geradores",
  "agua",
  "conectividade",
  "exterior",
];

function requiredPiece(id: string): BuildingPiece {
  const result = BUILDING_PIECES.find(piece => piece.id === id);
  expect(result, id).toBeDefined();
  return result!;
}

function expectFiniteVector(value: Vec3, context: string): void {
  expect(value, context).toHaveLength(3);
  for (const coordinate of value) {
    expect(Number.isFinite(coordinate), context).toBe(true);
  }
}

function solidBounds(
  solid: BuildingSolid,
  translation: Vec3
): { min: number[]; max: number[] } {
  // Axis-aligned enclosing box also handles any future Y-rotated box.
  const angle = solid.rotationY ?? 0;
  const cosine = Math.abs(Math.cos(angle));
  const sine = Math.abs(Math.sin(angle));
  const width =
    solid.shape === "cylinder"
      ? solid.size[0]
      : cosine * solid.size[0] + sine * solid.size[2];
  const depth =
    solid.shape === "cylinder"
      ? solid.size[2]
      : sine * solid.size[0] + cosine * solid.size[2];
  const extents = [width, solid.size[1], depth];
  return {
    min: solid.position.map(
      (v, axis) => v + translation[axis] - extents[axis] / 2
    ),
    max: solid.position.map(
      (v, axis) => v + translation[axis] + extents[axis] / 2
    ),
  };
}

function yRange(piece: BuildingPiece, explosion: number): [number, number] {
  const bounds = piece.solids.map(solid =>
    solidBounds(solid, pieceOffset(piece, explosion))
  );
  return [
    Math.min(...bounds.map(bound => bound.min[1])),
    Math.max(...bounds.map(bound => bound.max[1])),
  ];
}

describe("LEED procedural multipart building model", () => {
  it("expõe 18–24 peças independentes com IDs únicos, nomes bilingues e o contrato público", () => {
    expect(BUILDING_PIECES.length).toBeGreaterThanOrEqual(18);
    expect(BUILDING_PIECES.length).toBeLessThanOrEqual(24);
    expect(new Set(BUILDING_PIECES.map(piece => piece.id)).size).toBe(
      BUILDING_PIECES.length
    );
    for (const piece of BUILDING_PIECES) {
      expect(piece.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(AREAS).toContain(piece.area);
      expect(piece.label.trim().length).toBeGreaterThan(5);
      expect(piece.labelEn.trim().length).toBeGreaterThan(5);
      expect(piece.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(piece.solids.length, piece.id).toBeGreaterThan(1);
      expectFiniteVector(piece.offset, piece.id);
      expect(new Set(piece.templateIds).size, piece.id).toBe(
        piece.templateIds.length
      );
      expect(Object.keys(piece).sort()).toEqual(
        [
          "id",
          "area",
          "label",
          "labelEn",
          "color",
          "offset",
          "solids",
          "templateIds",
        ].sort()
      );
    }
  });

  it("cobre todas as áreas e todos os IDs exatos da biblioteca, sem inventar materiais", () => {
    expect(new Set(BUILDING_PIECES.map(piece => piece.area))).toEqual(
      new Set(AREAS)
    );
    const materials = new Map(
      LEED_MATERIAL_LIBRARY.map(template => [template.id, template])
    );
    const covered = new Set<string>();
    for (const piece of BUILDING_PIECES) {
      for (const id of piece.templateIds) {
        expect(materials.has(id), `${piece.id}: ${id}`).toBe(true);
        expect(materials.get(id)!.area, `${piece.id}: ${id}`).toBe(piece.area);
        covered.add(id);
      }
    }
    expect(covered).toEqual(new Set(materials.keys()));
    for (const area of AREAS) {
      expect(
        BUILDING_PIECES.some(
          piece => piece.area === area && piece.templateIds.length > 0
        ),
        area
      ).toBe(true);
    }
    // The expanded reference library now includes actual fit-out families;
    // associations still describe examples to investigate, not installations.
    expect(new Set(requiredPiece("office-fitout").templateIds)).toEqual(new Set([
      "paint", "paint-flat", "paint-nonflat", "primers", "adhesives",
      "partition", "composite-wood", "furniture", "acoustic-doors", "acoustic-ceiling",
    ]));
  });

  it("mantém coordenadas finitas, dimensões positivas e sólidos compatíveis com o renderizador", () => {
    for (const piece of BUILDING_PIECES) {
      for (const solid of piece.solids) {
        expectFiniteVector(solid.position, piece.id);
        expectFiniteVector(solid.size, piece.id);
        for (const size of solid.size)
          expect(size, piece.id).toBeGreaterThan(0);
        expect(solid.color, piece.id).toMatch(/^#[0-9a-f]{6}$/i);
        expect([undefined, "box", "cylinder"]).toContain(solid.shape);
        if (solid.rotationY !== undefined)
          expect(Number.isFinite(solid.rotationY)).toBe(true);
        if (solid.shape === "cylinder")
          expect(solid.size[0]).toBe(solid.size[2]);
        expect(
          Object.keys(solid).every(key =>
            ["position", "size", "color", "rotationY", "shape"].includes(key)
          )
        ).toBe(true);
      }
    }
    for (const solid of SITE_SOLIDS) {
      expectFiniteVector(solid.position, "site");
      expectFiniteVector(solid.size, "site");
      expect(solid.size.every(size => size > 0)).toBe(true);
      expect(solid.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect([undefined, "box", "cylinder"]).toContain(solid.shape);
      if (solid.rotationY !== undefined)
        expect(Number.isFinite(solid.rotationY)).toBe(true);
    }
  });

  it("preserva a escala arquitetónica, um sítio compacto e uma base que toca as fundações", () => {
    const slab = requiredPiece("concrete-foundation").solids[0];
    expect(slab.size[0]).toBeGreaterThanOrEqual(80);
    expect(slab.size[0]).toBeLessThanOrEqual(84);
    expect(slab.size[2]).toBeGreaterThanOrEqual(52);
    expect(slab.size[2]).toBeLessThanOrEqual(56);
    expect(SITE_SOLIDS[0].size).toEqual([135, 0.5, 110]);
    const platform = solidBounds(SITE_SOLIDS[0], [0, 0, 0]);
    const foundation = yRange(requiredPiece("concrete-foundation"), 0);
    expect(platform.max[1]).toBe(0);
    expect(foundation[0]).toBeLessThan(platform.max[1]);
    expect(foundation[1]).toBeGreaterThan(platform.max[1]);
    for (const id of [
      "dry-cooler-yard",
      "generator-row-a",
      "generator-row-b",
      "water-plant",
      "exterior-paving-ev",
    ]) {
      expect(yRange(requiredPiece(id), 0)[0], id).toBeCloseTo(platform.max[1]);
    }
    for (const solid of SITE_SOLIDS) {
      const bounds = solidBounds(solid, [0, 0, 0]);
      expect(bounds.min[0]).toBeGreaterThanOrEqual(-67.5);
      expect(bounds.max[0]).toBeLessThanOrEqual(67.5);
      expect(bounds.min[2]).toBeGreaterThanOrEqual(-55);
      expect(bounds.max[2]).toBeLessThanOrEqual(55);
      expect(solid.size[1]).toBeLessThanOrEqual(0.5);
    }
    // Mounted equipment and all architectural parts stay over the compact site.
    for (const piece of BUILDING_PIECES) {
      for (const solid of piece.solids) {
        const bounds = solidBounds(solid, [0, 0, 0]);
        expect(bounds.min[0], piece.id).toBeGreaterThanOrEqual(-67.5);
        expect(bounds.max[0], piece.id).toBeLessThanOrEqual(67.5);
        expect(bounds.min[2], piece.id).toBeGreaterThanOrEqual(-55);
        expect(bounds.max[2], piece.id).toBeLessThanOrEqual(55);
        // Footings intentionally penetrate the platform; everything else is above ground.
        expect(bounds.min[1], piece.id).toBeGreaterThanOrEqual(
          piece.id === "concrete-foundation" ? -0.6 : platform.max[1] - 1e-8
        );
        expect(bounds.max[1], piece.id).toBeLessThan(18);
      }
    }
  });

  it("inclui detalhes de equipamentos e LEDs em vez de dez caixas opacas", () => {
    const cylinders = BUILDING_PIECES.flatMap(piece => piece.solids).filter(
      solid => solid.shape === "cylinder"
    );
    expect(cylinders.length).toBeGreaterThan(40);
    for (const id of [
      "hall-racks",
      "electrical-east",
      "electrical-west",
      "generator-row-a",
      "generator-row-b",
      "fiber-rooms",
    ]) {
      const piece = requiredPiece(id);
      expect(
        piece.solids.some(
          solid => solid.color === "#65E8A6" && Math.min(...solid.size) <= 0.08
        ),
        id
      ).toBe(true);
    }
    expect(
      requiredPiece("steel-frame").solids.filter(solid => solid.size[1] > 10)
        .length
    ).toBeGreaterThanOrEqual(30);
    for (const id of [
      "mechanical-room",
      "hvac-interior",
      "hvac-roof",
      "dry-cooler-yard",
      "water-plant",
    ]) {
      expect(requiredPiece(id).solids.length, id).toBeGreaterThanOrEqual(15);
    }
    const pv = requiredPiece("roof-pv-illustrative");
    expect(pv.label).toMatch(/ilustração.*não instalado/i);
    expect(pv.labelEn).toMatch(/illustration.*not installed/i);
  });

  it("respeita um orçamento conjunto de até 650 sólidos para fallback por software", () => {
    const count = BUILDING_PIECES.reduce(
      (sum, piece) => sum + piece.solids.length,
      SITE_SOLIDS.length
    );
    expect(count).toBeGreaterThan(350);
    expect(count).toBeLessThanOrEqual(650);
    expect(SITE_SOLIDS.length).toBeLessThanOrEqual(20);
  });

  it("calcula offsets lineares e faz clamp de valores finitos sem mutar as peças", () => {
    const before = JSON.stringify(BUILDING_PIECES);
    for (const piece of BUILDING_PIECES) {
      const scaled = (fraction: number) =>
        piece.offset.map(value =>
          value === 0 || fraction === 0 ? 0 : value * fraction
        );
      expect(pieceOffset(piece, 0)).toEqual([0, 0, 0]);
      expect(pieceOffset(piece, 25)).toEqual(scaled(0.25));
      expect(pieceOffset(piece, 50)).toEqual(scaled(0.5));
      expect(pieceOffset(piece, 100)).toEqual(scaled(1));
      expect(pieceOffset(piece, -12)).toEqual([0, 0, 0]);
      expect(pieceOffset(piece, 250)).toEqual(scaled(1));
      expect(pieceOffset(piece, -Number.MAX_VALUE)).toEqual([0, 0, 0]);
      expect(pieceOffset(piece, Number.MAX_VALUE)).toEqual(scaled(1));
      expect(pieceOffset(piece, -0)).toEqual([0, 0, 0]);
      for (const axis of [0, 1, 2]) {
        let previous = 0;
        for (const explosion of [0, 10, 25, 50, 75, 100]) {
          const value = Math.abs(pieceOffset(piece, explosion)[axis]);
          expect(value).toBeGreaterThanOrEqual(previous);
          previous = value;
        }
      }
    }
    expect(JSON.stringify(BUILDING_PIECES)).toBe(before);
    const returned = pieceOffset(requiredPiece("steel-frame"), 50);
    returned[1] = 999;
    expect(requiredPiece("steel-frame").offset).toEqual([0, 16, 0]);
  });

  it("trata NaN e infinitos como montagem segura, sem NaN ou zero negativo", () => {
    for (const piece of BUILDING_PIECES) {
      for (const value of [NaN, Infinity, -Infinity]) {
        const offset = pieceOffset(piece, value);
        expect(offset).toEqual([0, 0, 0]);
        expect(offset.every(Number.isFinite)).toBe(true);
        expect(offset.some(coordinate => Object.is(coordinate, -0))).toBe(
          false
        );
      }
    }
  });

  it("separa as camadas da cobertura monotonamente para cima, com os limites pedidos", () => {
    expect(requiredPiece("steel-frame").offset).toEqual([0, 16, 0]);
    const layers = [
      "steel-frame",
      "roof-insulation",
      "roof-membrane",
      "hvac-roof",
      "roof-pv-illustrative",
    ].map(requiredPiece);
    for (const layer of layers) {
      expect(layer.offset[0]).toBe(0);
      expect(layer.offset[2]).toBe(0);
      expect(layer.offset[1]).toBeLessThanOrEqual(35);
    }
    for (let i = 1; i < layers.length; i++) {
      expect(layers[i].offset[1]).toBeGreaterThan(layers[i - 1].offset[1]);
      const initialGap = yRange(layers[i], 0)[0] - yRange(layers[i - 1], 0)[1];
      let previousGap = initialGap;
      for (const explosion of [0, 25, 50, 75, 100]) {
        const gap =
          yRange(layers[i], explosion)[0] - yRange(layers[i - 1], explosion)[1];
        expect(gap).toBeGreaterThanOrEqual(previousGap - 1e-8);
        previousGap = gap;
      }
      expect(previousGap).toBeGreaterThan(0);
    }
    expect(requiredPiece("facade-north").offset[2]).toBe(-20);
    expect(requiredPiece("facade-south").offset[2]).toBe(20);
    expect(requiredPiece("facade-east").offset[0]).toBe(20);
    expect(requiredPiece("facade-west").offset[0]).toBe(-20);
    expect(requiredPiece("fiber-rooms").offset).toEqual([12, 4, 0]);
    expect(requiredPiece("mechanical-room").offset).toEqual([0, 4, -12]);
    expect(requiredPiece("exterior-paving-ev").offset).toEqual([-10, 0, 0]);
  });

  it("não deixa sólidos de peças diferentes sobrepostos na explosão máxima", () => {
    const moved = BUILDING_PIECES.map(piece => ({
      id: piece.id,
      bounds: piece.solids.map(solid =>
        solidBounds(solid, pieceOffset(piece, 100))
      ),
    }));
    const collisions: string[] = [];
    for (let i = 0; i < moved.length; i++) {
      for (let j = i + 1; j < moved.length; j++) {
        const intersects = moved[i].bounds.some(a =>
          moved[j].bounds.some(b =>
            [0, 1, 2].every(
              axis =>
                Math.min(a.max[axis], b.max[axis]) -
                  Math.max(a.min[axis], b.min[axis]) >
                1e-6
            )
          )
        );
        if (intersects) collisions.push(`${moved[i].id} / ${moved[j].id}`);
      }
    }
    // Solid contacts within a multipart equipment assembly are intentional;
    // the fixed ground is not an explodable building piece.
    expect(collisions).toEqual([]);
  });

  it("gera a mesma geometria num novo carregamento do módulo, sem aleatoriedade", async () => {
    const before = JSON.stringify({
      pieces: BUILDING_PIECES,
      site: SITE_SOLIDS,
    });
    vi.resetModules();
    const reloaded = await import("../shared/leed-building-model");
    expect(
      JSON.stringify({
        pieces: reloaded.BUILDING_PIECES,
        site: reloaded.SITE_SOLIDS,
      })
    ).toBe(before);
    expect(reloaded.BUILDING_PIECES).not.toBe(BUILDING_PIECES);
  });
});
