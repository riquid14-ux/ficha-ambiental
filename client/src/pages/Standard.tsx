import { useEffect, useMemo, useState } from "react";
import AppLayout from "@/components/AppLayout";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { StandPageHeader } from "@/components/stand/StandPageHeader";
import { useBrandImage } from "@/hooks/useBrandImage";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck, ExternalLink, Layers3 } from "lucide-react";

const SUPPORTED_PROJECTS = ["SIN02", "SIN03", "SIN04", "SIN05", "SIN06", "SIN07"];

export default function Standard() {
  const { t } = useLanguage();
  const { activeProject, projects, setActiveProjectId } = useProject();
  const image = useBrandImage("certificacoes");
  const initial = activeProject?.code && SUPPORTED_PROJECTS.includes(activeProject.code) ? activeProject.code : "SIN02";
  const [projectCode, setProjectCode] = useState(initial);
  const selectedProject = useMemo(() => projects.find(project => project.code === projectCode), [projects, projectCode]);

  useEffect(() => {
    if (selectedProject && activeProject?.id !== selectedProject.id) setActiveProjectId(selectedProject.id);
  }, [selectedProject, activeProject?.id, setActiveProjectId]);

  return (
    <AppLayout>
      <div className="space-y-5 stand-page-enter">
        <StandPageHeader
          eyebrow={`STAND · STANDARD · ${projectCode}`}
          title={t("Start Campus Standard")}
          description={t("Explore o edifício, selecione cada sistema e consulte os materiais, requisitos e evidências para o projeto.")}
          context={projectCode}
          tone="operations"
          image={image.url}
          imagePosition={image.position}
          imageMode={image.mode}
        />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-3"><div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary"><Layers3 className="size-5" /></div><div><p className="font-semibold">{t("Modelo Standard por projeto")}</p><p className="text-xs text-muted-foreground">{t("A consola original mantém o modelo 3D, materiais, camadas e modo de desmontagem.")}</p></div></div>
          <div className="flex items-center gap-2"><Badge variant="outline"><ShieldCheck className="mr-1 size-3" />{t("Acesso restrito")}</Badge><Select value={projectCode} onValueChange={value => setProjectCode(value)}><SelectTrigger className="w-[150px]"><SelectValue /></SelectTrigger><SelectContent>{SUPPORTED_PROJECTS.map(code => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select></div>
        </div>

        <Card className="overflow-hidden border-[#0A3638] bg-[#061f20] shadow-2xl">
          <CardContent className="p-0">
            <iframe title={t("Start Campus Standard — exploração 3D")} src="/stand-campus-standard.html" className="block h-[min(78vh,900px)] min-h-[680px] w-full border-0" allow="fullscreen" />
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3 text-xs text-muted-foreground"><span>{t("Os requisitos técnicos são uma base de trabalho Standard e devem ser validados pela equipa responsável antes de aprovação.")}</span><a className="inline-flex items-center gap-1 font-semibold text-primary hover:underline" href="/stand-campus-standard.html" target="_blank" rel="noreferrer">{t("Abrir em ecrã completo")} <ExternalLink className="size-3" /></a></div>
      </div>
    </AppLayout>
  );
}
