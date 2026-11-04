import React from "react";
import { ArrowRight, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/_core/hooks/useAuth";
import { useProject } from "@/contexts/ProjectContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { getVisibleNavigationPaths } from "@/lib/role-navigation";
import {
  projectStandardsText,
  type ProjectStandardsTextKey,
} from "@/lib/project-standards-text";

/** Navigation only: never selects ISO programmes or writes matrix configuration. */
export default function StandardsMatrixEntry() {
  const { user } = useAuth();
  const { projects, setActiveProjectId } = useProject();
  const { language } = useLanguage();
  const tx = (key: ProjectStandardsTextKey) =>
    projectStandardsText(language === "en" ? "en" : "pt", key);
  const available = projects.filter(project =>
    getVisibleNavigationPaths({
      role: user?.role || "user",
      isAllProjects: false,
      isOperationOnly: project.code === "SIN01",
      enabledModules: project.enabledModules,
      pmAccessModules: project.pmAccessModules,
    }).includes("/standards")
  );
  if (!available.length) return null;
  return (
    <section
      className="std-matrix-entry"
      aria-labelledby="standards-matrices-heading"
    >
      <div className="std-matrix-entry-heading">
        <Table2 aria-hidden className="size-5 shrink-0" />
        <h2 id="standards-matrices-heading">{tx("entryTitle")}</h2>
      </div>
      <p>{tx("entryHelp")}</p>
      <div className="std-matrix-entry-projects">
        {available.map(project => (
          <Button
            key={project.id}
            variant="outline"
            aria-label={`${tx("openMatrix")} · ${project.code}`}
            title={`${project.code} · ${project.name}`}
            onClick={() => setActiveProjectId(project.id)}
          >
            {project.code}
            <ArrowRight aria-hidden className="size-4" />
          </Button>
        ))}
      </div>
    </section>
  );
}
