import { useMemo, useState } from "react";
import { Boxes, ChevronDown, Layers3, SlidersHorizontal } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/LanguageContext";

export const BUILDING_AREAS = [
  { id: "estrutura", label: "Estrutura", detail: "Fundações, betão, aço e lajes", color: "#cbd5e1" },
  { id: "fachada", label: "Fachada e envolvente", detail: "Painéis, vidro, portas, isolamento e estanquidade", color: "#f4e7d0" },
  { id: "cobertura", label: "Cobertura", detail: "Membrana, isolamento, PV e drenagem", color: "#94a3b8" },
  { id: "salas_servidores", label: "Salas de servidores", detail: "Data halls, racks, contenção e pavimento técnico", color: "#f97316" },
  { id: "eletrico", label: "Sistema elétrico", detail: "Subestação, UPS, baterias, busways e distribuição", color: "#22c55e" },
  { id: "arrefecimento", label: "Arrefecimento", detail: "Dry coolers, chillers, CRAH, válvulas e tubagens", color: "#22d3ee" },
  { id: "geradores", label: "Geradores", detail: "Grupos, depósitos, escape e tratamento de combustível", color: "#a3a3a3" },
  { id: "agua", label: "Água e drenagem", detail: "Águas pluviais, tratamento, rede e monitorização", color: "#38bdf8" },
  { id: "conectividade", label: "Conectividade", detail: "Entradas, fibra, condutas, bandejas e rede", color: "#a78bfa" },
  { id: "exterior", label: "Exterior e implantação", detail: "Pavimentos, paisagem, iluminação e mobilidade", color: "#84cc16" },
] as const;

type AreaId = (typeof BUILDING_AREAS)[number]["id"];

type Piece = {
  id: string;
  areaId: AreaId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  depth?: number;
  dx: number;
  dy: number;
  rx?: number;
};

const PIECES: Piece[] = [
  { id: "site", areaId: "exterior", title: "Implantação", x: 72, y: 405, width: 668, height: 86, depth: 24, dx: 0, dy: 64 },
  { id: "structure", areaId: "estrutura", title: "Estrutura e laje", x: 210, y: 325, width: 388, height: 70, depth: 22, dx: -92, dy: 36 },
  { id: "envelope-left", areaId: "fachada", title: "Fachada oeste", x: 170, y: 265, width: 70, height: 138, depth: 18, dx: -110, dy: 0 },
  { id: "envelope-right", areaId: "fachada", title: "Fachada este", x: 585, y: 270, width: 70, height: 133, depth: 18, dx: 110, dy: 2 },
  { id: "roof", areaId: "cobertura", title: "Cobertura e PV", x: 211, y: 177, width: 386, height: 76, depth: 25, dx: 0, dy: -104 },
  { id: "hall-left", areaId: "salas_servidores", title: "Data hall A", x: 252, y: 270, width: 134, height: 92, depth: 18, dx: -46, dy: 2 },
  { id: "hall-right", areaId: "salas_servidores", title: "Data hall B", x: 408, y: 270, width: 134, height: 92, depth: 18, dx: 46, dy: 2 },
  { id: "electric", areaId: "eletrico", title: "Salas elétricas", x: 230, y: 231, width: 92, height: 50, depth: 14, dx: -74, dy: -42 },
  { id: "cooling", areaId: "arrefecimento", title: "Arrefecimento", x: 482, y: 232, width: 96, height: 50, depth: 14, dx: 74, dy: -44 },
  { id: "generators", areaId: "geradores", title: "Geradores", x: 102, y: 351, width: 92, height: 48, depth: 16, dx: -96, dy: 22 },
  { id: "water", areaId: "agua", title: "Água e drenagem", x: 607, y: 348, width: 88, height: 49, depth: 16, dx: 96, dy: 22 },
  { id: "connectivity", areaId: "conectividade", title: "Conectividade", x: 333, y: 236, width: 134, height: 28, depth: 10, dx: 0, dy: -60 },
];

function shade(hex: string, amount: number) {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((index) => Math.max(0, Math.min(255, parseInt(value.slice(index, index + 2), 16) + amount)));
  return `rgb(${channels.join(",")})`;
}

function ExplodedPiece({ piece, color, explode, active, onClick }: { piece: Piece; color: string; explode: number; active: boolean; onClick: () => void }) {
  const multiplier = explode / 100;
  const x = piece.x + piece.dx * multiplier;
  const y = piece.y + piece.dy * multiplier;
  const depth = piece.depth || 0;
  const hover = active ? "drop-shadow(0 12px 20px rgba(16,185,129,.38))" : "drop-shadow(0 14px 16px rgba(15,23,42,.32))";
  return <g role="button" tabIndex={0} aria-label={piece.title} onClick={onClick} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onClick(); }} className="cursor-pointer outline-none" style={{ filter: hover, transition: "filter 180ms var(--ease-out, ease-out)" }}>
    {depth > 0 && <polygon points={`${x},${y + piece.height} ${x + depth},${y + piece.height - depth} ${x + piece.width + depth},${y + piece.height - depth} ${x + piece.width},${y + piece.height}`} fill={shade(color, -42)} />}
    {depth > 0 && <polygon points={`${x + piece.width},${y} ${x + piece.width + depth},${y - depth} ${x + piece.width + depth},${y + piece.height - depth} ${x + piece.width},${y + piece.height}`} fill={shade(color, -28)} />}
    <rect x={x} y={y} width={piece.width} height={piece.height} rx={piece.rx || 4} fill={color} stroke={active ? "#d1fae5" : "rgba(255,255,255,.32)"} strokeWidth={active ? 3 : 1} />
    {piece.areaId === "salas_servidores" && Array.from({ length: 6 }, (_, index) => <rect key={index} x={x + 12 + (index % 3) * 38} y={y + 18 + Math.floor(index / 3) * 32} width="25" height="18" rx="2" fill="#6b2d16" opacity=".78" />)}
    {piece.areaId === "eletrico" && <><circle cx={x + 26} cy={y + 25} r="8" fill="#14532d" /><rect x={x + 44} y={y + 16} width="32" height="20" rx="3" fill="#166534" /></>}
    {piece.areaId === "arrefecimento" && Array.from({ length: 3 }, (_, index) => <circle key={index} cx={x + 22 + index * 27} cy={y + 25} r="9" fill="#155e75" />)}
    {piece.areaId === "geradores" && <rect x={x + 12} y={y + 13} width={piece.width - 24} height="22" rx="3" fill="#52525b" />}
    {piece.areaId === "agua" && <path d={`M ${x + 18} ${y + 34} C ${x + 36} ${y + 2}, ${x + 56} ${y + 6}, ${x + 68} ${y + 34}`} stroke="#075985" strokeWidth="7" fill="none" strokeLinecap="round" />}
    {piece.areaId === "cobertura" && Array.from({ length: 9 }, (_, index) => <line key={index} x1={x + 28 + index * 37} y1={y + 11} x2={x + 16 + index * 37} y2={y + 59} stroke="#334155" strokeWidth="3" opacity=".75" />)}
  </g>;
}

export function LeedBuildingExplorer({ activeArea, onAreaChange, materialCounts = {} }: { activeArea: string; onAreaChange: (area: string) => void; materialCounts?: Partial<Record<AreaId, number>> }) {
  const { t } = useLanguage();
  const [explode, setExplode] = useState(36);
  const active = BUILDING_AREAS.find((item) => item.id === activeArea) || BUILDING_AREAS[0];
  const activePieces = useMemo(() => new Set(PIECES.filter((piece) => piece.areaId === active.id).map((piece) => piece.id)), [active.id]);

  return <section className="overflow-hidden rounded-[2rem] border border-border bg-card shadow-[0_24px_65px_-48px_rgba(8,51,54,0.75)]">
    <div className="grid lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_0%,rgba(34,197,94,.19),transparent_62%),linear-gradient(155deg,#062a2b,#082022_55%,#0c1416)] p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white/70"><span className="rounded-full border border-white/10 bg-[#061819]/80 px-3 py-1.5"><Boxes className="mr-1.5 inline h-3.5 w-3.5 text-emerald-300" />{t("Modelo exploratório por sistemas")}</span><span>{t("Clique numa peça para abrir o respetivo dossiê")}</span></div>
        <div className="relative overflow-hidden rounded-[1.4rem] border border-white/10 bg-[#cfe0e8] shadow-inner">
          <svg viewBox="0 0 820 540" className="block aspect-[1.52/1] w-full min-w-[600px]" aria-label={t("Esquema desmontável do edifício de data center")}>
            <defs><linearGradient id="sky" x1="0" x2="0" y1="0" y2="1"><stop stopColor="#dcecf1" /><stop offset="1" stopColor="#9fcf95" /></linearGradient><pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse"><path d="M36 0H0V36" fill="none" stroke="#355563" strokeOpacity=".1" /></pattern></defs>
            <rect width="820" height="540" fill="url(#sky)" /><rect width="820" height="540" fill="url(#grid)" />
            <path d="M0 460 L220 370 L760 408 L820 508 L310 540 Z" fill="#84b870" opacity=".54" />
            <path d="M0 480 L260 392 L820 440" fill="none" stroke="#64748b" strokeWidth="28" opacity=".65" />
            <g style={{ transformOrigin: "410px 302px", transition: "transform 240ms var(--ease-out, ease-out)" }}>{PIECES.map((piece) => { const area = BUILDING_AREAS.find((item) => item.id === piece.areaId)!; return <ExplodedPiece key={piece.id} piece={piece} color={area.color} explode={explode} active={activePieces.has(piece.id)} onClick={() => onAreaChange(piece.areaId)} />; })}</g>
            <g opacity=".36">{Array.from({ length: 22 }, (_, index) => <circle key={index} cx={42 + (index * 73) % 760} cy={424 + (index * 31) % 94} r={5 + index % 5} fill="#2f6a4e" />)}</g>
          </svg>
        </div>
        <div className="mt-3 rounded-2xl border border-white/10 bg-[#061819]/90 p-3.5 text-white backdrop-blur-md"><div className="mb-2 flex items-center justify-between text-xs"><span className="font-semibold"><SlidersHorizontal className="mr-1.5 inline h-3.5 w-3.5 text-emerald-300" />{t("Montado")}</span><span className="text-white/65">{t("Explodido")}</span></div><Slider value={[explode]} onValueChange={([value]) => setExplode(value)} min={0} max={100} step={1} aria-label={t("Nível de desmontagem do edifício")} /></div>
      </div>
      <aside className="border-t border-border bg-card p-4 lg:border-l lg:border-t-0"><div className="mb-4 flex items-start gap-3"><div className="mt-0.5 rounded-xl p-2" style={{ backgroundColor: `${active.color}22`, color: active.color }}><Layers3 className="h-4 w-4" /></div><div><p className="text-sm font-bold text-foreground">{t("Explorar por sistema")}</p><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{t("A vista organiza o edifício por sistemas; o registo de materiais só fica confirmado depois de ligado a uma fonte documental.")}</p></div></div><div className="max-h-[445px] space-y-1 overflow-y-auto pr-1">{BUILDING_AREAS.map((area) => <button key={area.id} type="button" onClick={() => onAreaChange(area.id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${activeArea === area.id ? "bg-muted text-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"}`}><span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: area.color }} /><span className="min-w-0 flex-1"><span className="block text-xs font-semibold">{t(area.label)}</span><span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{t(area.detail)}</span></span><span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{materialCounts[area.id] || 0}</span></button>)}</div><Button variant="outline" className="mt-4 w-full text-xs" onClick={() => setExplode(0)}><ChevronDown className="mr-1.5 h-3.5 w-3.5" />{t("Ver edifício montado")}</Button><p className="mt-3 text-[11px] leading-5 text-muted-foreground">{t("Representação funcional para organizar materiais e evidências; não substitui o modelo BIM nem desenhos aprovados.")}</p></aside>
    </div>
  </section>;
}
