export type NavigationGroupId = "view" | "compliance" | "performance" | "resources";

export type NavigationGroupConfig = {
  id: NavigationGroupId;
  label: string;
  description: string;
};

export const DEFAULT_NAVIGATION_GROUPS: NavigationGroupConfig[] = [
  { id: "view", label: "Visão", description: "Entrada, dashboards e controlo" },
  { id: "compliance", label: "Conformidade", description: "Calendários, fases e requisitos" },
  { id: "performance", label: "Desempenho e Monitorização Ambiental", description: "Operação, KPI, resíduos e previsões" },
  { id: "resources", label: "Recursos", description: "Documentação, formação e administração" },
];

export function parseNavigationGroups(raw?: string | null): NavigationGroupConfig[] {
  if (!raw) return DEFAULT_NAVIGATION_GROUPS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_NAVIGATION_GROUPS;
    const byId = new Map(parsed.map(item => [item?.id, item]));
    return DEFAULT_NAVIGATION_GROUPS.map(group => {
      const saved = byId.get(group.id);
      return saved && typeof saved.label === "string" && typeof saved.description === "string"
        ? { ...group, label: saved.label.slice(0, 80), description: saved.description.slice(0, 160) }
        : group;
    });
  } catch {
    return DEFAULT_NAVIGATION_GROUPS;
  }
}
