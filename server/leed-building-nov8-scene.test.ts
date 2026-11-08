// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import {
  BUILDING_PIECES,
  LANDSCAPE_SOLIDS,
  SITE_SOLIDS,
} from "../shared/leed-building-model";
import {
  createBuildingScene,
  type SceneController,
  type SceneOptions,
  type SceneSnapshot,
} from "../client/src/components/leed/building-scene";

const rendererMocks = vi.hoisted(() => ({
  failInit: false,
  failRender: false,
  render: vi.fn(),
}));
vi.mock("three", async importOriginal => {
  const actual = await importOriginal<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      constructor() {
        if (rendererMocks.failInit) throw new Error("Unavailable GPU");
      }
      setPixelRatio() {}
      setSize() {}
      render() {
        rendererMocks.render();
        if (rendererMocks.failRender) throw new Error("GPU cannot render");
      }
      dispose() {}
    },
  };
});

const initial: SceneOptions = {
  explosion: 0,
  selectedId: null,
  hiddenIds: [],
  isolatedId: null,
};
let frames: Map<number, FrameRequestCallback>;
let frameId: number;
let controllers: SceneController[];
let fixedMeshes: Set<THREE.Mesh>;
let webgl: boolean;
let ctx: Record<string, any>;
function flush() {
  for (let iteration = 0; frames.size && iteration < 100; iteration++) {
    const batch = [...frames.values()];
    frames.clear();
    batch.forEach(callback => callback(performance.now()));
  }
}
function setup() {
  const host = document.createElement("div");
  document.body.append(host);
  host.getBoundingClientRect = () => ({
    width: 800,
    height: 520,
    left: 0,
    top: 0,
    right: 800,
    bottom: 520,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  let snapshot: SceneSnapshot | undefined;
  const controller = createBuildingScene(
    host,
    initial,
    vi.fn(),
    value => {
      snapshot = value;
    },
    "Interactive building and keyboard piece list"
  );
  controllers.push(controller);
  flush();
  return { host, controller, snapshot: () => snapshot! };
}

beforeEach(() => {
  frames = new Map();
  frameId = 0;
  controllers = [];
  fixedMeshes = new Set();
  webgl = false;
  rendererMocks.failInit = false;
  rendererMocks.failRender = false;
  rendererMocks.render.mockClear();
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++frameId, callback);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    }
  );
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  ctx = {
    setTransform: vi.fn(),
    fillRect: vi.fn(),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    closePath: vi.fn(),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    (kind: any) => (kind === "2d" ? ctx : webgl ? {} : null) as any
  );
  const updateWorld = THREE.Mesh.prototype.updateMatrixWorld;
  vi.spyOn(THREE.Mesh.prototype, "updateMatrixWorld").mockImplementation(
    function (this: THREE.Mesh, force?: boolean) {
      if (this.userData.pieceId === null) fixedMeshes.add(this);
      return updateWorld.call(this, force);
    }
  );
});
afterEach(() => {
  controllers.forEach(controller => controller.dispose());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("November 8 fixed landscaping", () => {
  it("keeps the complete scene below 650 solids with grass, shrubs and grounded tree trunks", () => {
    expect(
      BUILDING_PIECES.reduce(
        (sum, piece) => sum + piece.solids.length,
        SITE_SOLIDS.length + LANDSCAPE_SOLIDS.length
      )
    ).toBeLessThanOrEqual(650);
    expect(LANDSCAPE_SOLIDS.length).toBeGreaterThan(25);
    const trunks = LANDSCAPE_SOLIDS.filter(solid => solid.color === "#89725A");
    expect(trunks).toHaveLength(8);
    for (const trunk of trunks) {
      expect(trunk.shape).toBe("cylinder");
      expect(trunk.position[1] - trunk.size[1] / 2).toBeCloseTo(0.12);
      expect(BUILDING_PIECES.some(piece => piece.solids.includes(trunk))).toBe(
        false
      );
    }
    expect(
      LANDSCAPE_SOLIDS.some(
        solid => solid.shape === "box" && solid.size[1] < 0.2
      )
    ).toBe(true);
    expect(
      LANDSCAPE_SOLIDS.some(solid => solid.size[1] > 0.5 && solid.size[1] < 1.5)
    ).toBe(true);
    for (const solid of LANDSCAPE_SOLIDS) {
      expect(solid.size.every(size => Number.isFinite(size) && size > 0)).toBe(
        true
      );
      expect(solid.position.every(Number.isFinite)).toBe(true);
      expect(
        Math.abs(solid.position[0]) + solid.size[0] / 2
      ).toBeLessThanOrEqual(67.5);
      expect(
        Math.abs(solid.position[2]) + solid.size[2] / 2
      ).toBeLessThanOrEqual(55);
    }
  });

  it.each([false, true])(
    "renders the same fixed solids in renderer webgl=%s and keeps them grounded during explosion",
    supportsWebgl => {
      webgl = supportsWebgl;
      const scene = setup();
      expect(scene.snapshot().renderer).toBe(
        supportsWebgl ? "webgl" : "canvas"
      );
      expect(fixedMeshes.size).toBe(
        SITE_SOLIDS.length + LANDSCAPE_SOLIDS.length
      );
      const before = [...fixedMeshes].map(mesh => ({
        matrix: mesh.matrixWorld.toArray(),
        color: (
          mesh.material as THREE.MeshStandardMaterial
        ).color.getHexString(),
      }));
      expect(before.map(solid => solid.color)).toEqual(
        [...SITE_SOLIDS, ...LANDSCAPE_SOLIDS].map(solid =>
          solid.color.slice(1).toLowerCase()
        )
      );
      scene.controller.update({ ...initial, explosion: 100 });
      flush();
      expect(scene.snapshot().explosion).toBe(100);
      expect(
        [...fixedMeshes].map(mesh => ({
          matrix: mesh.matrixWorld.toArray(),
          color: (
            mesh.material as THREE.MeshStandardMaterial
          ).color.getHexString(),
        }))
      ).toEqual(before);
      for (const [index, mesh] of [...fixedMeshes].entries()) {
        const position = new THREE.Vector3().setFromMatrixPosition(
          mesh.matrixWorld
        );
        expect(position.toArray()).toEqual(
          [...SITE_SOLIDS, ...LANDSCAPE_SOLIDS][index].position
        );
      }
      if (!supportsWebgl) expect(ctx.fill).toHaveBeenCalled();
      scene.controller.update({
        ...initial,
        isolatedId: "steel-frame",
        selectedId: "steel-frame",
      });
      flush();
      expect(scene.snapshot().visiblePieces).toBe(1);
      expect([...fixedMeshes].every(mesh => !mesh.parent?.visible)).toBe(true);
      scene.controller.update(initial);
      flush();
      expect([...fixedMeshes].every(mesh => mesh.parent?.visible)).toBe(true);
    }
  );

  it.each(["initialization", "render"] as const)(
    "falls back to real canvas geometry after WebGL %s fails",
    failure => {
      webgl = true;
      rendererMocks.failInit = failure === "initialization";
      rendererMocks.failRender = failure === "render";
      const scene = setup();
      expect(scene.snapshot().renderer).toBe("canvas");
      expect(scene.host.querySelector("canvas")?.dataset.renderer).toBe(
        "canvas"
      );
      expect(ctx.fill).toHaveBeenCalled();
      expect(scene.snapshot().visiblePieces).toBe(BUILDING_PIECES.length);
      expect(fixedMeshes.size).toBe(
        SITE_SOLIDS.length + LANDSCAPE_SOLIDS.length
      );
      scene.controller.update({
        ...initial,
        explosion: 100,
        selectedId: "facade-south",
      });
      flush();
      expect(scene.snapshot().explosion).toBe(100);
      expect(scene.host.querySelector("canvas")?.dataset.selectedPiece).toBe(
        "facade-south"
      );
    }
  );

  it("recovers from context loss without losing keyboard view controls or accessible label", () => {
    webgl = true;
    const scene = setup();
    const oldCanvas = scene.host.querySelector("canvas")!;
    oldCanvas.dispatchEvent(
      new Event("webglcontextlost", { cancelable: true })
    );
    flush();
    const canvas = scene.host.querySelector("canvas")!;
    expect(canvas).not.toBe(oldCanvas);
    expect(canvas.dataset.renderer).toBe("canvas");
    expect(canvas.getAttribute("aria-label")).toContain("keyboard piece list");
    const yaw = scene.snapshot().yaw;
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    flush();
    expect(scene.snapshot().yaw).not.toBe(yaw);
    expect(ctx.fill).toHaveBeenCalled();
  });

  it("reconstructs deterministic landscaping after module reload", async () => {
    const before = JSON.stringify(LANDSCAPE_SOLIDS);
    vi.resetModules();
    const reloaded = await import("../shared/leed-building-model");
    expect(JSON.stringify(reloaded.LANDSCAPE_SOLIDS)).toBe(before);
  });
});
