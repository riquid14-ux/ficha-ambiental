import AppLayout from "@/components/AppLayout";
import OperationGhgTab from "@/components/operation-ghg/OperationGhgTab";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";

export default function OperationGhg() {
  const { activeProject, isAllProjects } = useProject();
  const { language } = useLanguage();
  return <AppLayout><section className="mb-6"><p className="text-xs font-semibold uppercase tracking-[.18em] text-muted-foreground">{activeProject?.code} · {language === "pt" ? "Operação" : "Operations"}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight">{language === "pt" ? "Inventário de emissões GHG" : "GHG emissions inventory"}</h1></section>{activeProject && !isAllProjects && <OperationGhgTab key={activeProject.id} projectId={activeProject.id} />}</AppLayout>;
}
