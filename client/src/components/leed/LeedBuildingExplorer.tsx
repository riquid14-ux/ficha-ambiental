import { Component, ReactNode, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { Box, Layers3, Rotate3D, SlidersHorizontal } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

const MODEL_URL = "/manus-storage/leed-datacenter-exploded_9c62fd0a.glb";

export const BUILDING_AREAS = [
  { id: "estrutura", label: "Estrutura", detail: "Betão, aço estrutural e fundações", color: "#D4D0C4" },
  { id: "fachada", label: "Fachada", detail: "Envolvente, vidros e painéis", color: "#E7E4DB" },
  { id: "cobertura", label: "Cobertura", detail: "Cobertura, PV e isolamento", color: "#667585" },
  { id: "salas_servidores", label: "Salas de servidores", detail: "Data halls, racks e corredor técnico", color: "#D9782D" },
  { id: "eletrico", label: "Sistema elétrico", detail: "UPS, salas elétricas e distribuição", color: "#4EBD68" },
  { id: "arrefecimento", label: "Arrefecimento", detail: "Dry coolers, chillers e tubagens", color: "#2EA7C6" },
  { id: "geradores", label: "Geradores", detail: "Geradores de emergência e combustível", color: "#A8AEA9" },
  { id: "conectividade", label: "Conectividade", detail: "Condutas, bandejas e entradas de rede", color: "#8560B4" },
] as const;

class ViewerErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) {
    // O fallback é deliberado: um erro de GPU/CDN não pode impedir a gestão de evidências LEED.
    console.warn("[LEED 3D] visualizador indisponível; a usar modo de lista", error.message);
  }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

function ExplodedDataCenter({ exploded, onPieceClick }: { exploded: number; onPieceClick: (name: string) => void }) {
  const { scene } = useGLTF(MODEL_URL);
  const model = useMemo(() => scene.clone(true), [scene]);
  const pieces = useRef<Array<{ mesh: THREE.Object3D; home: THREE.Vector3; direction: THREE.Vector3 }>>([]);

  useEffect(() => {
    const next: Array<{ mesh: THREE.Object3D; home: THREE.Vector3; direction: THREE.Vector3 }> = [];
    let index = 0;
    model.traverse((object: THREE.Object3D) => {
      if (!(object as THREE.Mesh).isMesh) return;
      const angle = (index * 2.399963229728653) % (Math.PI * 2);
      next.push({
        mesh: object,
        home: object.position.clone(),
        direction: new THREE.Vector3(Math.cos(angle), 0.28 + (index % 3) * 0.16, Math.sin(angle)).normalize(),
      });
      index += 1;
    });
    pieces.current = next;
  }, [model]);

  useFrame(() => {
    for (const piece of pieces.current) {
      const target = piece.home.clone().add(piece.direction.clone().multiplyScalar(exploded * 2.2));
      piece.mesh.position.lerp(target, 0.09);
    }
  });

  return <primitive object={model} onClick={(event: any) => { event.stopPropagation(); onPieceClick(event.object?.name || "Componente do edifício"); }} />;
}

function ViewerFallback({ activeArea }: { activeArea: string }) {
  const { t } = useLanguage();
  const area = BUILDING_AREAS.find(item => item.id === activeArea) || BUILDING_AREAS[0];
  return (
    <div className="flex min-h-[380px] items-center justify-center rounded-[1.75rem] border border-dashed border-border bg-muted/30 p-8 text-center">
      <div className="max-w-sm space-y-3">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl" style={{ backgroundColor: `${area.color}33`, color: area.color }}><Box className="h-7 w-7" /></div>
        <p className="font-semibold text-foreground">{t("Explorador de edifício disponível em modo de lista")}</p>
        <p className="text-sm leading-6 text-muted-foreground">{t("O seu navegador não disponibilizou WebGL. Continua a poder selecionar uma área e gerir todos os materiais e requisitos LEED associados.")}</p>
      </div>
    </div>
  );
}

export function LeedBuildingExplorer({ activeArea, onAreaChange }: { activeArea: string; onAreaChange: (area: string) => void }) {
  const { t } = useLanguage();
  const [explode, setExplode] = useState(32);
  const [renderFailed, setRenderFailed] = useState(false);
  const [lastPiece, setLastPiece] = useState<string | null>(null);

  useEffect(() => {
    const canvas = document.createElement("canvas");
    if (!canvas.getContext("webgl") && !canvas.getContext("experimental-webgl" as any)) setRenderFailed(true);
  }, []);

  const active = BUILDING_AREAS.find(item => item.id === activeArea) || BUILDING_AREAS[0];
  return (
    <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-[0_24px_65px_-48px_rgba(8,51,54,0.75)]">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="relative min-h-[420px] overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,rgba(92,170,158,.23),transparent_64%),linear-gradient(145deg,#082d30,#0d191b_64%,#071112)]">
          <div className="absolute left-5 top-5 z-10 rounded-xl border border-white/10 bg-[#082224]/85 px-3 py-2 text-xs text-white/80 backdrop-blur-md"><Rotate3D className="mr-1.5 inline h-3.5 w-3.5 text-emerald-300" />Arraste para rodar · scroll para aproximar</div>
          <div className="absolute bottom-5 left-5 right-5 z-10 rounded-2xl border border-white/10 bg-[#071719]/90 p-3.5 text-white backdrop-blur-md">
            <div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold text-white"><SlidersHorizontal className="mr-1.5 inline h-3.5 w-3.5 text-emerald-300" />Montado</span><span className="text-white/60">Explodido</span></div>
            <Slider value={[explode]} onValueChange={([value]) => setExplode(value)} min={0} max={100} step={1} aria-label={t("Nível de desmontagem do edifício")} />
          </div>
          {!renderFailed ? <ViewerErrorBoundary fallback={<ViewerFallback activeArea={active.id} />}><Canvas camera={{ position: [8, 6, 9], fov: 40 }} dpr={[1, 1.5]} gl={{ antialias: true, powerPreference: "high-performance" }} onCreated={({ gl }) => { gl.setClearColor("#081719"); }}>
            <ambientLight intensity={1.7} />
            <directionalLight position={[5, 8, 4]} intensity={2.5} color="#e9fff4" />
            <pointLight position={[-5, 3, -4]} intensity={18} color="#24c68e" />
            <Suspense fallback={null}><ExplodedDataCenter exploded={explode / 100} onPieceClick={setLastPiece} /></Suspense>
            <OrbitControls enablePan={false} minDistance={5.5} maxDistance={16} autoRotate={false} />
          </Canvas></ViewerErrorBoundary> : <ViewerFallback activeArea={active.id} />}
          {lastPiece && <div className="absolute right-5 top-5 z-10 max-w-52 rounded-xl border border-white/10 bg-[#082224]/85 px-3 py-2 text-xs text-white/85 backdrop-blur-md">{t("Peça selecionada:")} <strong className="font-medium text-white">{lastPiece}</strong></div>}
        </div>
        <aside className="border-t border-border bg-card p-4 lg:border-l lg:border-t-0">
          <div className="mb-4 flex items-start gap-3"><div className="mt-0.5 rounded-xl p-2" style={{ backgroundColor: `${active.color}22`, color: active.color }}><Layers3 className="h-4 w-4" /></div><div><p className="text-sm font-bold text-foreground">{t("Explorar por sistema")}</p><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{t("Escolha a peça para gerir os seus materiais e créditos.")}</p></div></div>
          <div className="max-h-[355px] space-y-1 overflow-y-auto pr-1">
            {BUILDING_AREAS.map(area => <button key={area.id} type="button" onClick={() => onAreaChange(area.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${activeArea === area.id ? "bg-muted text-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: area.color }} /><span className="min-w-0"><span className="block text-xs font-semibold">{area.label}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{area.detail}</span></span></button>)}
          </div>
          <Button variant="outline" className="mt-4 w-full text-xs" onClick={() => setExplode(0)}>{t("Ver edifício montado")}</Button>
        </aside>
      </div>
    </section>
  );
}

useGLTF.preload(MODEL_URL);
