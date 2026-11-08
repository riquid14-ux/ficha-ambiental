import * as THREE from "three";
import {
  BUILDING_PIECES,
  SITE_SOLIDS,
  LANDSCAPE_SOLIDS,
  pieceOffset,
  type BuildingSolid,
} from "@shared/leed-building-model";

export type SceneOptions = {
  explosion: number;
  selectedId: string | null;
  hiddenIds: string[];
  isolatedId: string | null;
};
export type SceneSnapshot = {
  renderer: "webgl" | "canvas";
  explosion: number;
  visiblePieces: number;
  yaw: number;
  zoom: number;
  selectedAnchor: { x: number; y: number } | null;
};
export type SceneController = {
  update: (options: SceneOptions) => void;
  view: (view: "iso" | "front" | "top") => void;
  zoom: (factor: number) => void;
  dispose: () => void;
};
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

type Face = { vertices: THREE.Vector3[]; normal: THREE.Vector3 };
type RenderSolid = {
  mesh: THREE.Mesh;
  pieceId: string | null;
  color: THREE.Color;
  faces: Face[];
};
const UP = new THREE.Vector3(0, 1, 0);

function solidFaces(solid: BuildingSolid): Face[] {
  const [w, h, d] = solid.size;
  if (solid.shape === "cylinder") {
    const ring = (y: number) =>
      Array.from(
        { length: 12 },
        (_, i) =>
          new THREE.Vector3(
            (Math.cos((i * Math.PI) / 6) * w) / 2,
            y,
            (Math.sin((i * Math.PI) / 6) * d) / 2
          )
      );
    const top = ring(h / 2),
      bottom = ring(-h / 2);
    return [
      { vertices: top, normal: UP.clone() },
      { vertices: [...bottom].reverse(), normal: UP.clone().negate() },
      ...top.map((v, i) => ({
        vertices: [v, top[(i + 1) % 12], bottom[(i + 1) % 12], bottom[i]],
        normal: new THREE.Vector3(
          Math.cos(((i + 0.5) * Math.PI) / 6),
          0,
          Math.sin(((i + 0.5) * Math.PI) / 6)
        ),
      })),
    ];
  }
  const x = w / 2,
    y = h / 2,
    z = d / 2;
  const v = (a: number, b: number, c: number) => new THREE.Vector3(a, b, c);
  return [
    {
      vertices: [v(-x, y, -z), v(-x, y, z), v(x, y, z), v(x, y, -z)],
      normal: v(0, 1, 0),
    },
    {
      vertices: [v(-x, -y, z), v(-x, -y, -z), v(x, -y, -z), v(x, -y, z)],
      normal: v(0, -1, 0),
    },
    {
      vertices: [v(x, -y, -z), v(x, y, -z), v(x, y, z), v(x, -y, z)],
      normal: v(1, 0, 0),
    },
    {
      vertices: [v(-x, -y, z), v(-x, y, z), v(-x, y, -z), v(-x, -y, -z)],
      normal: v(-1, 0, 0),
    },
    {
      vertices: [v(-x, -y, z), v(x, -y, z), v(x, y, z), v(-x, y, z)],
      normal: v(0, 0, 1),
    },
    {
      vertices: [v(x, -y, -z), v(-x, -y, -z), v(-x, y, -z), v(x, y, -z)],
      normal: v(0, 0, -1),
    },
  ];
}

/** One scene, same solids and raycasting in both renderers. No remote models or CDN. */
export function createBuildingScene(
  host: HTMLElement,
  initial: SceneOptions,
  onPick: (id: string) => void,
  onSnapshot: (state: SceneSnapshot) => void,
  accessibleLabel: string
): SceneController {
  let options = initial,
    currentExplosion = initial.explosion,
    alive = true,
    frame = 0;
  let yaw = -0.72,
    pitch = 0.64,
    distance = 245,
    width = 1,
    height = 1;
  let renderer: THREE.WebGLRenderer | null = null,
    ctx: CanvasRenderingContext2D | null = null;
  let canvas = document.createElement("canvas");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#edf3f4");
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 1500);
  const target = new THREE.Vector3(0, 8, 0);
  const groups = new Map<string, THREE.Group>();
  const solids: RenderSolid[] = [];
  const raycaster = new THREE.Raycaster();
  let needsFocus = false;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const materials: THREE.Material[] = [],
    geometries: THREE.BufferGeometry[] = [];
  const meshes: THREE.Mesh[] = [];

  function addSolid(
    solid: BuildingSolid,
    group: THREE.Group,
    pieceId: string | null
  ) {
    const geometry =
      solid.shape === "cylinder"
        ? new THREE.CylinderGeometry(
            solid.size[0] / 2,
            solid.size[0] / 2,
            solid.size[1],
            12
          )
        : new THREE.BoxGeometry(...solid.size);
    if (solid.shape === "cylinder")
      geometry.scale(1, 1, solid.size[2] / solid.size[0]);
    const material = new THREE.MeshStandardMaterial({
      color: solid.color,
      roughness: 0.72,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...solid.position);
    mesh.rotation.y = solid.rotationY || 0;
    mesh.userData.pieceId = pieceId;
    group.add(mesh);
    materials.push(material);
    geometries.push(geometry);
    meshes.push(mesh);
    if (Math.max(...solid.size) > 7 && Math.min(...solid.size) > 0.12) {
      const edgeGeometry = new THREE.EdgesGeometry(geometry);
      const edgeMaterial = new THREE.LineBasicMaterial({
        color: "#49626d",
        transparent: true,
        opacity: 0.2,
      });
      mesh.add(new THREE.LineSegments(edgeGeometry, edgeMaterial));
      materials.push(edgeMaterial);
      geometries.push(edgeGeometry);
    }
    solids.push({
      mesh,
      pieceId,
      color: new THREE.Color(solid.color),
      faces: solidFaces(solid),
    });
  }
  const site = new THREE.Group();
  scene.add(site);
  [...SITE_SOLIDS, ...LANDSCAPE_SOLIDS].forEach(s => addSolid(s, site, null));
  BUILDING_PIECES.forEach(piece => {
    const group = new THREE.Group();
    groups.set(piece.id, group);
    scene.add(group);
    piece.solids.forEach(s => addSolid(s, group, piece.id));
  });
  scene.add(new THREE.HemisphereLight(0xffffff, 0x798b91, 1.35));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-70, 120, 70);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdceeff, 0.65);
  fill.position.set(60, 40, -60);
  scene.add(fill);
  const grid = new THREE.GridHelper(180, 24, 0xc3d1d4, 0xdce5e7);
  grid.position.y = -1.7;
  scene.add(grid);

  function initRenderer() {
    try {
      const context = canvas.getContext("webgl2", {
        antialias: true,
        alpha: false,
        powerPreference: "low-power",
      });
      if (!context) throw new Error("WebGL unavailable");
      renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
    } catch {
      renderer?.dispose();
      renderer = null;
      canvas = document.createElement("canvas");
      ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("No compatible building renderer available");
    }
    canvas.style.cssText =
      "display:block;width:100%;height:100%;touch-action:none;cursor:grab";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", accessibleLabel);
    canvas.setAttribute("role", "img");
    canvas.dataset.leedScene = "true";
    canvas.dataset.renderer = renderer ? "webgl" : "canvas";
    host.replaceChildren(canvas);
  }
  initRenderer();
  const normalMatrix = new THREE.Matrix3(),
    world = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    center = new THREE.Vector3(),
    toCamera = new THREE.Vector3();
  const light = new THREE.Vector3(-0.4, 0.85, 0.55).normalize();

  function updateCamera() {
    camera.position.set(
      target.x + distance * Math.sin(yaw) * Math.cos(pitch),
      target.y + distance * Math.sin(pitch),
      target.z + distance * Math.cos(yaw) * Math.cos(pitch)
    );
    camera.lookAt(target);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
  }
  function drawCanvas() {
    if (!ctx) return;
    const dpi = Math.min(window.devicePixelRatio || 1, 1.5);
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
    ctx.fillStyle = "#edf3f4";
    ctx.fillRect(0, 0, width, height);
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, "#f7fafb");
    gradient.addColorStop(1, "#dfe9ec");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    // Projected ground grid, not a screenshot: it rotates with the same camera.
    ctx.strokeStyle = "rgba(122,149,158,.17)";
    ctx.lineWidth = 1;
    for (let x = -90; x <= 90; x += 10) {
      const a = new THREE.Vector3(x, -1.8, -80).project(camera),
        b = new THREE.Vector3(x, -1.8, 80).project(camera);
      ctx.beginPath();
      ctx.moveTo(((a.x + 1) * width) / 2, ((1 - a.y) * height) / 2);
      ctx.lineTo(((b.x + 1) * width) / 2, ((1 - b.y) * height) / 2);
      ctx.stroke();
      const c = new THREE.Vector3(-90, -1.8, x).project(camera),
        d = new THREE.Vector3(90, -1.8, x).project(camera);
      ctx.beginPath();
      ctx.moveTo(((c.x + 1) * width) / 2, ((1 - c.y) * height) / 2);
      ctx.lineTo(((d.x + 1) * width) / 2, ((1 - d.y) * height) / 2);
      ctx.stroke();
    }
    const faces: {
      polygon: number[][];
      depth: number;
      color: string;
      selected: boolean;
    }[] = [];
    for (const solid of solids) {
      if (solid.pieceId ? !groups.get(solid.pieceId)?.visible : !site.visible)
        continue;
      normalMatrix.getNormalMatrix(solid.mesh.matrixWorld);
      for (const face of solid.faces) {
        normal.copy(face.normal).applyMatrix3(normalMatrix).normalize();
        center.set(0, 0, 0);
        face.vertices.forEach(v => center.add(v));
        center
          .divideScalar(face.vertices.length)
          .applyMatrix4(solid.mesh.matrixWorld);
        toCamera.subVectors(camera.position, center);
        if (normal.dot(toCamera) <= 0) continue;
        const projected = face.vertices.map(v =>
          world
            .copy(v)
            .applyMatrix4(solid.mesh.matrixWorld)
            .project(camera)
            .clone()
        );
        if (projected.some(v => v.z < -1 || v.z > 1)) continue;
        const shade = 0.48 + 0.44 * Math.max(0, normal.dot(light));
        const selected =
          !!solid.pieceId && solid.pieceId === options.selectedId;
        const base = selected
          ? solid.color.clone().lerp(new THREE.Color("#16bc80"), 0.3)
          : solid.color;
        const col = base.clone().multiplyScalar(shade).getStyle();
        faces.push({
          polygon: projected.map(v => [
            ((v.x + 1) * width) / 2,
            ((1 - v.y) * height) / 2,
          ]),
          depth: projected.reduce((n, v) => n + v.z, 0) / projected.length,
          color: col,
          selected,
        });
      }
    }
    faces.sort((a, b) => b.depth - a.depth);
    for (const face of faces) {
      ctx.beginPath();
      face.polygon.forEach(([x, y], i) =>
        i ? ctx!.lineTo(x, y) : ctx!.moveTo(x, y)
      );
      ctx.closePath();
      ctx.fillStyle = face.color;
      ctx.fill();
      ctx.strokeStyle = face.selected
        ? "rgba(5,127,88,.8)"
        : "rgba(38,63,72,.13)";
      ctx.lineWidth = face.selected ? 0.8 : 0.35;
      ctx.stroke();
    }
  }
  function render() {
    if (!alive) return;
    frame = 0;
    const delta = options.explosion - currentExplosion;
    currentExplosion =
      Math.abs(delta) < 0.08 || reducedMotion
        ? options.explosion
        : currentExplosion + delta * 0.26;
    const excluded = new Set(options.hiddenIds);
    for (const piece of BUILDING_PIECES) {
      const group = groups.get(piece.id)!;
      group.position.set(...pieceOffset(piece, currentExplosion));
      group.visible =
        !excluded.has(piece.id) &&
        (!options.isolatedId || options.isolatedId === piece.id);
      piece.solids.forEach((solid, i) => {
        const mesh = group.children[i] as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.set(solid.color);
        if (piece.id === options.selectedId)
          mat.color.lerp(new THREE.Color("#16bc80"), 0.3);
        mat.emissive.set(
          piece.id === options.selectedId ? "#0b7049" : "#000000"
        );
        mat.emissiveIntensity = 0.2;
      });
    }
    site.visible = !options.isolatedId;
    if (needsFocus) {
      const isolated = options.isolatedId
        ? groups.get(options.isolatedId)
        : null;
      if (isolated) {
        const bounds = new THREE.Box3().setFromObject(isolated);
        bounds.getCenter(target);
        const size = bounds.getSize(new THREE.Vector3());
        distance = Math.max(55, Math.max(size.x, size.y, size.z) * 2.5);
      } else {
        target.set(0, 8, 0);
        distance = 245;
      }
      needsFocus = false;
    }
    // Zoom target stays stable during explosion so camera does not fight gestures.
    updateCamera();
    scene.updateMatrixWorld(true);
    if (renderer) {
      try {
        renderer.render(scene, camera);
      } catch {
        // Some devices expose WebGL2 but cannot render this scene. Recover with
        // the same geometry instead of leaving an apparently ready black canvas.
        switchToCanvas();
        drawCanvas();
      }
    } else drawCanvas();
    const selected = options.selectedId ? groups.get(options.selectedId) : null;
    let anchor: SceneSnapshot["selectedAnchor"] = null;
    if (selected?.visible) {
      const box = new THREE.Box3().setFromObject(selected);
      const p = box.getCenter(new THREE.Vector3()).project(camera);
      anchor = { x: ((p.x + 1) * width) / 2, y: ((1 - p.y) * height) / 2 };
    }
    canvas.dataset.explosion = currentExplosion.toFixed(1);
    canvas.dataset.selectedPiece = options.selectedId || "";
    canvas.dataset.yaw = yaw.toFixed(3);
    canvas.dataset.zoom = distance.toFixed(1);
    const visiblePieces = Array.from(groups.values()).filter(
      g => g.visible
    ).length;
    canvas.dataset.visiblePieces = String(visiblePieces);
    onSnapshot({
      renderer: renderer ? "webgl" : "canvas",
      explosion: currentExplosion,
      visiblePieces,
      yaw,
      zoom: distance,
      selectedAnchor: anchor,
    });
    if (Math.abs(options.explosion - currentExplosion) > 0.08) invalidate();
  }
  function invalidate() {
    if (alive && !frame && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function resize() {
    const bounds = host.getBoundingClientRect();
    width = Math.max(1, bounds.width);
    height = Math.max(1, bounds.height);
    camera.aspect = width / height;
    if (renderer) renderer.setSize(width, height, false);
    else {
      const dpi = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpi);
      canvas.height = Math.round(height * dpi);
    }
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  let gesture: {
    x: number;
    y: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null = null;
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchDistance = 0;
  function down(event: PointerEvent) {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture = {
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    };
    canvas.style.cursor = "grabbing";
  }
  function move(event: PointerEvent) {
    if (!pointers.has(event.pointerId) || !gesture) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      const [a, b] = Array.from(pointers.values());
      const pd = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDistance)
        distance = clamp((distance * pinchDistance) / pd, 70, 360);
      pinchDistance = pd;
      gesture.moved = true;
    } else {
      const dx = event.clientX - gesture.x,
        dy = event.clientY - gesture.y;
      yaw -= dx * 0.008;
      pitch = clamp(pitch + dy * 0.006, 0.12, 1.52);
      if (
        Math.hypot(
          event.clientX - gesture.startX,
          event.clientY - gesture.startY
        ) > 4
      )
        gesture.moved = true;
    }
    gesture.x = event.clientX;
    gesture.y = event.clientY;
    invalidate();
  }
  function up(event: PointerEvent) {
    if (!gesture?.moved && pointers.size === 1) {
      const rect = canvas.getBoundingClientRect();
      const ndc = new THREE.Vector2(
        ((event.clientX - rect.left) / width) * 2 - 1,
        1 - ((event.clientY - rect.top) / height) * 2
      );
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(
        meshes.filter(
          m => m.userData.pieceId && groups.get(m.userData.pieceId)?.visible
        ),
        false
      );
      if (hits.length) onPick(hits[0].object.userData.pieceId);
    }
    pointers.delete(event.pointerId);
    pinchDistance = 0;
    if (!pointers.size) gesture = null;
    canvas.style.cursor = "grab";
  }
  function cancel(event: PointerEvent) {
    pointers.delete(event.pointerId);
    gesture = null;
    pinchDistance = 0;
    canvas.style.cursor = "grab";
  }
  function wheel(event: WheelEvent) {
    event.preventDefault();
    distance = clamp(distance * Math.exp(event.deltaY * 0.001), 70, 360);
    invalidate();
  }
  function key(event: KeyboardEvent) {
    if (
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "+",
        "-",
        "=",
      ].includes(event.key)
    ) {
      event.preventDefault();
      if (event.key === "ArrowLeft") yaw -= 0.12;
      if (event.key === "ArrowRight") yaw += 0.12;
      if (event.key === "ArrowUp") pitch = clamp(pitch + 0.1, 0.12, 1.52);
      if (event.key === "ArrowDown") pitch = clamp(pitch - 0.1, 0.12, 1.52);
      if (event.key === "+" || event.key === "=")
        distance = clamp(distance * 0.9, 70, 360);
      if (event.key === "-") distance = clamp(distance * 1.1, 70, 360);
      invalidate();
    }
  }
  function visibility() {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else invalidate();
  }
  function contextLost(event: Event) {
    event.preventDefault();
    switchToCanvas();
  }
  function switchToCanvas() {
    renderer?.dispose();
    renderer = null;
    unbind();
    canvas.remove();
    canvas = document.createElement("canvas");
    ctx = canvas.getContext("2d");
    canvas.style.cssText =
      "display:block;width:100%;height:100%;touch-action:none;cursor:grab";
    canvas.tabIndex = 0;
    canvas.setAttribute("aria-label", accessibleLabel);
    canvas.setAttribute("role", "img");
    canvas.dataset.leedScene = "true";
    canvas.dataset.renderer = "canvas";
    pointers.clear();
    gesture = null;
    pinchDistance = 0;
    host.append(canvas);
    bind();
    resize();
  }
  function bind() {
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", cancel);
    canvas.addEventListener("wheel", wheel, { passive: false });
    canvas.addEventListener("keydown", key);
    canvas.addEventListener("webglcontextlost", contextLost);
  }
  function unbind() {
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointermove", move);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("pointercancel", cancel);
    canvas.removeEventListener("wheel", wheel);
    canvas.removeEventListener("keydown", key);
    canvas.removeEventListener("webglcontextlost", contextLost);
  }
  bind();
  document.addEventListener("visibilitychange", visibility);
  resize();
  return {
    update(next) {
      if (
        options.isolatedId !== next.isolatedId ||
        (next.isolatedId && options.explosion !== next.explosion)
      )
        needsFocus = true;
      options = next;
      invalidate();
    },
    view(view) {
      yaw = view === "front" ? 0 : -0.72;
      pitch = view === "top" ? 1.52 : view === "front" ? 0.18 : 0.64;
      distance = 245;
      target.set(0, 8, 0);
      needsFocus = !!options.isolatedId;
      invalidate();
    },
    zoom(factor) {
      distance = clamp(distance * factor, 70, 360);
      invalidate();
    },
    dispose() {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      unbind();
      document.removeEventListener("visibilitychange", visibility);
      renderer?.dispose();
      geometries.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
      grid.geometry.dispose();
      (grid.material as THREE.Material).dispose();
      host.replaceChildren();
    },
  };
}
