// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  createBuildingScene,
  type SceneSnapshot,
  type SceneOptions,
  type SceneController,
} from "../client/src/components/leed/building-scene";
import { BUILDING_PIECES } from "../shared/leed-building-model";

let frames: Map<number, FrameRequestCallback>,
  frameId: number,
  controllers: SceneController[];
const base: SceneOptions = {
  explosion: 0,
  selectedId: null,
  hiddenIds: [],
  isolatedId: null,
};
function flush() {
  for (let i = 0; frames.size && i < 100; i++) {
    const batch = Array.from(frames.values());
    frames.clear();
    batch.forEach(fn => fn(performance.now()));
  }
}
function setup(initial = base) {
  const host = document.createElement("div");
  document.body.append(host);
  host.getBoundingClientRect = () => ({
    width: 800,
    height: 520,
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 520,
    right: 800,
    toJSON() {
      return {};
    },
  });
  let snapshot: SceneSnapshot | undefined;
  const pick = vi.fn();
  const controller = createBuildingScene(
    host,
    initial,
    pick,
    s => (snapshot = s),
    "Interactive building"
  );
  controllers.push(controller);
  flush();
  return {
    host,
    controller,
    pick,
    snapshot: () => snapshot!,
    canvas: () => host.querySelector("canvas")!,
  };
}

beforeEach(() => {
  frames = new Map();
  frameId = 0;
  controllers = [];
  vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) => {
    frames.set(++frameId, fn);
    return frameId;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  );
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  const ctx = {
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
    (kind: any) => (kind === "2d" ? (ctx as any) : null)
  );
  HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
});
afterEach(() => {
  controllers.forEach(c => c.dispose());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("LEED multipart 3D scene", () => {
  it("renders the actual geometry in compatible mode when WebGL is absent, not static images", () => {
    const s = setup();
    expect(s.snapshot().renderer).toBe("canvas");
    expect(s.snapshot().visiblePieces).toBe(BUILDING_PIECES.length);
    expect(s.host.querySelectorAll("img").length).toBe(0);
    expect(s.canvas().width).toBeGreaterThan(0);
  });
  it("explodes continuously and hides or restores individual pieces", () => {
    const s = setup();
    s.controller.update({
      ...base,
      explosion: 50,
      hiddenIds: [BUILDING_PIECES[0].id],
    });
    flush();
    expect(s.snapshot().explosion).toBe(50);
    expect(s.snapshot().visiblePieces).toBe(BUILDING_PIECES.length - 1);
    s.controller.update({ ...base, explosion: 100 });
    flush();
    expect(s.snapshot().explosion).toBe(100);
    expect(s.snapshot().visiblePieces).toBe(BUILDING_PIECES.length);
  });
  it("isolates one piece and selects it by raycasting the rendered geometry", () => {
    const s = setup();
    const piece =
      BUILDING_PIECES.find(p => p.id.includes("facade")) || BUILDING_PIECES[0];
    s.controller.update({
      ...base,
      selectedId: piece.id,
      isolatedId: piece.id,
      explosion: 100,
    });
    flush();
    expect(s.snapshot().visiblePieces).toBe(1);
    const anchor = s.snapshot().selectedAnchor!;
    expect(anchor).not.toBeNull();
    s.canvas().dispatchEvent(
      new MouseEvent("pointerdown", {
        clientX: anchor.x,
        clientY: anchor.y,
        bubbles: true,
      })
    );
    s.canvas().dispatchEvent(
      new MouseEvent("pointerup", {
        clientX: anchor.x,
        clientY: anchor.y,
        bubbles: true,
      })
    );
    expect(s.pick).toHaveBeenCalledWith(piece.id);
  });
  it("rotates and zooms the camera rather than replacing an image", () => {
    const s = setup();
    const initial = s.snapshot();
    s.canvas().dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
    );
    flush();
    expect(s.snapshot().yaw).not.toBe(initial.yaw);
    s.controller.zoom(0.85);
    flush();
    expect(s.snapshot().zoom).toBeLessThan(initial.zoom);
    s.controller.view("top");
    flush();
    expect(s.snapshot().selectedAnchor).toBeNull();
  });
  it("does not select a part after a drag or cancelled gesture", () => {
    const s = setup();
    s.canvas().dispatchEvent(
      new MouseEvent("pointerdown", {
        clientX: 300,
        clientY: 200,
        bubbles: true,
      })
    );
    s.canvas().dispatchEvent(
      new MouseEvent("pointermove", {
        clientX: 350,
        clientY: 210,
        bubbles: true,
      })
    );
    s.canvas().dispatchEvent(
      new MouseEvent("pointerup", { clientX: 350, clientY: 210, bubbles: true })
    );
    expect(s.pick).not.toHaveBeenCalled();
  });
  it("stops rendering and removes the canvas when leaving the module", () => {
    const s = setup();
    s.controller.zoom(0.8);
    s.controller.dispose();
    flush();
    expect(s.host.childElementCount).toBe(0);
    expect(frames.size).toBe(0);
  });
});
