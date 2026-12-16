export type NavigationGroupId = "view" | "compliance" | "performance" | "resources";
export type NavigationGroupConfig = { id: NavigationGroupId; label: string; description: string };
export const DEFAULT_NAVIGATION_GROUPS: NavigationGroupConfig[] = [
  { id: "view", label: "Visão", description: "Entrada, dashboards e controlo" },
  { id: "compliance", label: "Conformidade", description: "Calendários, fases e requisitos" },
  { id: "performance", label: "Desempenho e Monitorização Ambiental", description: "Operação, KPI, resíduos e previsões" },
  { id: "resources", label: "Recursos", description: "Documentação, formação e administração" },
];
export function parseNavigationGroups(raw?: string | null): NavigationGroupConfig[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return DEFAULT_NAVIGATION_GROUPS.map(group => ({ ...group }));
    const result: NavigationGroupConfig[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const group = DEFAULT_NAVIGATION_GROUPS.find(group => group.id === item.id);
      if (!group || result.some(saved => saved.id === group.id)) continue;
      result.push({ ...group, label: typeof item.label === "string" && item.label.trim() ? item.label.trim().slice(0, 80) : group.label, description: typeof item.description === "string" ? item.description.slice(0, 160) : group.description });
    }
    for (const group of DEFAULT_NAVIGATION_GROUPS) if (!result.some(saved => saved.id === group.id)) result.push({ ...group });
    return result;
  } catch { return DEFAULT_NAVIGATION_GROUPS.map(group => ({ ...group })); }
}
