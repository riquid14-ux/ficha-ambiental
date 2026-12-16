import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, RotateCcw, Save } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { DEFAULT_NAVIGATION_GROUPS, parseNavigationGroups, type NavigationGroupConfig } from "@/lib/navigation-groups";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

export default function NavigationSettingsTab() {
  const { t } = useLanguage();
  const query = trpc.appSettings.get.useQuery({ key: "navigation_groups" });
  const update = trpc.appSettings.update.useMutation({ onSuccess: () => { void query.refetch(); toast.success(t("Organização da barra lateral guardada.")); }, onError: error => toast.error(error.message) });
  const [groups, setGroups] = useState<NavigationGroupConfig[]>(DEFAULT_NAVIGATION_GROUPS);
  useEffect(() => { setGroups(parseNavigationGroups(query.data)); }, [query.data]);
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= groups.length) return;
    const next = [...groups];
    [next[index], next[target]] = [next[target], next[index]];
    setGroups(next);
  };
  const reset = () => setGroups(DEFAULT_NAVIGATION_GROUPS);
  const save = () => update.mutate({ key: "navigation_groups", value: JSON.stringify(groups) });
  return <div className="space-y-4">
    <Card>
      <CardHeader><CardTitle>{t("Organização da barra lateral")}</CardTitle><p className="text-sm text-muted-foreground">{t("Altere os títulos, descrições e ordem dos grupos. As abas continuam sujeitas às permissões do utilizador e aos módulos ativos do projeto.")}</p></CardHeader>
      <CardContent className="space-y-3">
        {groups.map((group, index) => <div key={group.id} className="grid gap-3 rounded-xl border bg-card p-4 md:grid-cols-[auto_1fr_1fr_auto] md:items-end">
          <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A3638] text-xs font-bold text-[#D9E7B6]">{String(index + 1).padStart(2, "0")}</span><span className="text-xs font-mono text-muted-foreground">{group.id}</span></div>
          <div><Label>{t("Título")}</Label><Input className="mt-1" value={group.label} onChange={event => setGroups(current => current.map(item => item.id === group.id ? { ...item, label: event.target.value } : item))} /></div>
          <div><Label>{t("Descrição curta")}</Label><Input className="mt-1" value={group.description} onChange={event => setGroups(current => current.map(item => item.id === group.id ? { ...item, description: event.target.value } : item))} /></div>
          <div className="flex gap-1"><Button variant="outline" size="icon" aria-label="Mover para cima" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp className="h-4 w-4" /></Button><Button variant="outline" size="icon" aria-label="Mover para baixo" disabled={index === groups.length - 1} onClick={() => move(index, 1)}><ArrowDown className="h-4 w-4" /></Button></div>
        </div>)}
        <div className="flex flex-wrap justify-end gap-2"><Button variant="outline" onClick={reset}><RotateCcw className="mr-2 h-4 w-4" />{t("Repor padrão")}</Button><Button onClick={save} disabled={update.isPending}><Save className="mr-2 h-4 w-4" />{t("Guardar organização")}</Button></div>
      </CardContent>
    </Card>
  </div>;
}
