import { useMemo } from "react";
import { AlertTriangle, CheckCircle2, Database, Download, FolderKanban, ImageIcon, Link2, Users } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

type Props = { onNavigate: (tab: "projetos" | "users" | "images" | "tipos") => void };

function Metric({ icon: Icon, label, value, tone = "default" }: { icon: typeof Users; label: string; value: number | string; tone?: "default" | "good" | "warn" }) {
  return <div className={`rounded-2xl border p-4 ${tone === "good" ? "border-primary/25 bg-primary/5" : tone === "warn" ? "border-amber-400/35 bg-amber-400/5" : "border-border bg-card"}`}><div className="flex items-center justify-between gap-3"><span className="text-xs font-medium text-muted-foreground">{label}</span><Icon className={`h-4 w-4 ${tone === "warn" ? "text-amber-600" : "text-primary"}`} /></div><p className="mt-2 text-3xl font-semibold tracking-tight text-foreground">{value}</p></div>;
}

export default function AdminOverviewTab({ onNavigate }: Props) {
  const { t } = useLanguage();
  const overview = trpc.admin.overview.useQuery();
  const snapshot = trpc.admin.snapshot.useQuery(undefined, { enabled: false });
  const data = overview.data as any;
  const counts = data?.counts;
  const images = data?.imageSettings || [];
  const invalidImages = data?.imageIntegrity?.invalid || 0;
  const dataReady = data?.database === "connected" && (counts?.projects || 0) > 0 && (counts?.users || 0) > 0;
  const healthItems = useMemo(() => [
    { label: "Base de dados ligada", ok: data?.database === "connected", detail: data?.database === "connected" ? "O ambiente responde à base gerida." : "Não foi possível consultar a base." },
    { label: "Projetos disponíveis", ok: (counts?.projects || 0) > 0, detail: `${counts?.projects || 0} projetos encontrados.` },
    { label: "Utilizadores provisionados", ok: (counts?.users || 0) > 0, detail: `${counts?.users || 0} utilizadores encontrados.` },
    { label: "Referências de imagem", ok: invalidImages === 0 && images.length > 0, detail: `${data?.imageIntegrity?.durable || 0}/${images.length} referências duráveis.` },
  ], [counts?.projects, counts?.users, data?.database, data?.imageIntegrity?.durable, images.length, invalidImages]);

  const downloadSnapshot = async () => {
    try {
      const result = await snapshot.refetch();
      if (!result.data) throw new Error("Snapshot indisponível.");
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `northstart-bootstrap-${new Date().toISOString().slice(0, 10)}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      toast.success("Snapshot seguro exportado — sem passwords, tokens ou segredos.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível exportar o snapshot.");
    }
  };

  if (overview.isLoading) return <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{t("A verificar o estado da plataforma...")}</CardContent></Card>;
  if (overview.isError || !data) return <Card className="border-destructive/30"><CardContent className="p-8 text-center text-sm text-destructive">{t("Não foi possível ler o diagnóstico administrativo.")}</CardContent></Card>;

  return <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#0A3638]/20 bg-[#0A3638] p-5 text-white sm:flex-row sm:items-center">
      <div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#D9E7B6]">Estado NorthStart</p><h2 className="mt-1 text-xl font-semibold">{dataReady ? t("A plataforma tem dados operacionais") : t("A configuração precisa de atenção")}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-white/75">{t("Esta leitura ajuda a perceber se o ambiente de produção está ligado à base correta. Não substitui uma migração: deploy e restart não executam seeds.")}</p></div>
      <Button variant="secondary" className="shrink-0 gap-2" onClick={downloadSnapshot} disabled={snapshot.isFetching}><Download className="h-4 w-4" />{snapshot.isFetching ? "A preparar..." : "Exportar snapshot seguro"}</Button>
    </div>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Metric icon={Users} label="Utilizadores" value={counts?.users ?? 0} tone={counts?.users ? "good" : "warn"} />
      <Metric icon={FolderKanban} label="Projetos" value={counts?.projects ?? 0} tone={counts?.projects ? "good" : "warn"} />
      <Metric icon={Link2} label="Acessos a projetos" value={counts?.projectUsers ?? 0} />
      <Metric icon={ImageIcon} label="Imagens institucionais" value={counts?.institutionalImages ?? 0} tone={invalidImages ? "warn" : "good"} />
    </div>

    <div className="grid gap-5 xl:grid-cols-[1.15fr,0.85fr]">
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><Database className="h-4 w-4 text-primary" />{t("Checklist de ligação e integridade")}</CardTitle></CardHeader><CardContent className="space-y-2">{healthItems.map(item => <div key={item.label} className="flex items-start gap-3 rounded-xl border border-border p-3"><div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${item.ok ? "bg-primary/10 text-primary" : "bg-amber-500/10 text-amber-600"}`}>{item.ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}</div><div><p className="text-sm font-semibold">{item.label}</p><p className="text-xs leading-5 text-muted-foreground">{item.detail}</p></div></div>)}<p className="pt-2 text-[11px] leading-5 text-muted-foreground">{t("Última verificação:")} {new Date(data.checkedAt).toLocaleString("pt-PT")}. {t("Associações preservadas:")} {counts?.projectCompanies ?? 0} {t("empresas/projetos.")}</p></CardContent></Card>
      <Card><CardHeader><CardTitle className="flex items-center gap-2 text-base"><ImageIcon className="h-4 w-4 text-primary" />{t("Referências institucionais")}</CardTitle></CardHeader><CardContent className="space-y-2">{images.length ? images.map((image: any) => <div key={image.key} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"><div className="min-w-0"><p className="truncate text-xs font-semibold">{image.key.replace("image_", "")}</p><p className="truncate text-[11px] text-muted-foreground">{image.value || t("Sem referência")}</p></div><Badge variant={image.durable ? "default" : "destructive"}>{image.durable ? t("Durável") : t("Rever")}</Badge></div>) : <p className="text-sm text-muted-foreground">{t("Ainda não existem imagens configuradas.")}</p>}<Button variant="outline" className="mt-2 w-full" onClick={() => onNavigate("images")}>{t("Abrir gestão de imagens")}</Button></CardContent></Card>
    </div>

    <Card className="border-dashed"><CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-semibold">{t("Próximo passo recomendado")}</p><p className="text-xs leading-5 text-muted-foreground">{t("Se a publicação mostrar zero dados, compare esta leitura com a publicação. Se os números divergem, o ambiente publicado está a usar outra base/configuração; não volte a semear por cima dos dados existentes.")}</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => onNavigate("projetos")}>{t("Gerir projetos")}</Button><Button variant="outline" size="sm" onClick={() => onNavigate("users")}>{t("Gerir utilizadores")}</Button></div></CardContent></Card>
  </div>;
}
