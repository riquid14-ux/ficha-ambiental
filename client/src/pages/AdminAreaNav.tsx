import { BarChart3, Building2, ChevronDown, Database, FileText, FolderKanban, ImageIcon, KeyRound, Settings2, ShieldCheck, SlidersHorizontal, Users, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useEffect, useState } from "react";

export type AdminAreaKey = "overview" | "projetos" | "users" | "tipos" | "companies" | "pedidos" | "pedidos-eep" | "images" | "documentos" | "operacao" | "email" | "notificacoes" | "auditoria" | "resiliencia" | "melhorias" | "navegacao";

type AdminAreaNavProps = {
  activeTab: AdminAreaKey;
  onChange: (tab: AdminAreaKey) => void;
  hasSin01: boolean;
};

type NavItem = { key: AdminAreaKey; label: string; icon: LucideIcon; description: string };
type NavGroup = { number: string; label: string; description: string; icon: LucideIcon; items: NavItem[] };

const groups: NavGroup[] = [
  {
    number: "01",
    label: "Visão geral",
    description: "Estado, integridade e orientação",
    icon: BarChart3,
    items: [{ key: "overview", label: "Estado da plataforma", icon: BarChart3, description: "Dados, integridade e próximos passos" }],
  },
  {
    number: "02",
    label: "Projetos e contextos",
    description: "Obras, operação e entidades",
    icon: FolderKanban,
    items: [
      { key: "projetos", label: "Projetos", icon: FolderKanban, description: "Criar, editar e desativar" },
      { key: "companies", label: "Empresas", icon: Building2, description: "Entidades, períodos e relações" },
    ],
  },
  {
    number: "03",
    label: "Pessoas e acessos",
    description: "Identidade, roles e convites",
    icon: Users,
    items: [
      { key: "users", label: "Utilizadores", icon: Users, description: "Roles, empresas, projetos e módulos" },
      { key: "tipos", label: "Tipos de utilizador", icon: ShieldCheck, description: "Catálogo de tipos e role-base" },
      { key: "pedidos", label: "Pedidos de acesso", icon: KeyRound, description: "Contas, convites e pedidos" },
      { key: "pedidos-eep", label: "Pedidos EEP", icon: Building2, description: "Parceiros e âmbito autorizado" },
    ],
  },
  {
    number: "04",
    label: "Conteúdos e definições",
    description: "Imagens, documentos e configuração",
    icon: ImageIcon,
    items: [
      { key: "images", label: "Imagens e marca", icon: ImageIcon, description: "Assets e referências persistentes" },
      { key: "documentos", label: "Documentação", icon: FileText, description: "Biblioteca e documentos globais" },
      { key: "operacao", label: "Operação", icon: Settings2, description: "Definições do SIN01" },
      { key: "email", label: "Email", icon: FileText, description: "SMTP e remetente" },
      { key: "notificacoes", label: "Notificações", icon: KeyRound, description: "Destinatários por projeto" },
      { key: "melhorias", label: "Melhorias", icon: FileText, description: "Feedback recebido" },
      { key: "navegacao", label: "Navegação", icon: SlidersHorizontal, description: "Grupos e ordem da barra lateral" },
    ],
  },
  {
    number: "05",
    label: "Auditoria e recuperação",
    description: "Rastreabilidade e continuidade",
    icon: Database,
    items: [
      { key: "auditoria", label: "Auditoria", icon: Database, description: "Histórico de ações" },
      { key: "resiliencia", label: "Resiliência", icon: ShieldCheck, description: "Diagnóstico e recuperação" },
    ],
  },
];

export default function AdminAreaNav({ activeTab, onChange, hasSin01 }: AdminAreaNavProps) {
  const { t } = useLanguage();
  const activeGroup = groups.findIndex(group => group.items.some(item => item.key === activeTab));
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ [groups[activeGroup]?.label || groups[0].label]: true });

  useEffect(() => {
    const group = groups[activeGroup];
    if (group) setOpenGroups(current => ({ ...current, [group.label]: true }));
  }, [activeGroup]);

  return (
    <nav aria-label="Áreas de administração" className="space-y-2 rounded-2xl border border-border bg-card p-3 shadow-[0_12px_32px_hsl(var(--shadow-color)/0.06)] lg:sticky lg:top-4 lg:self-start">
      <div className="border-b border-border px-2 pb-3">
        <p className="stand-kicker text-primary">NORTHSTART · ADMIN</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{t("Central de governação")}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Capítulos de gestão e subcapítulos operacionais.")}</p>
      </div>
      {groups.map(group => {
        const GroupIcon = group.icon;
        const items = group.items.filter(item => item.key !== "operacao" || hasSin01);
        if (!items.length) return null;
        const isOpen = openGroups[group.label] ?? false;
        const containsActive = items.some(item => item.key === activeTab);
        return (
          <div key={group.label} className={`rounded-xl border transition-colors ${containsActive ? "border-primary/25 bg-primary/[0.025]" : "border-transparent"}`}>
            <button type="button" className="flex w-full items-center gap-2.5 px-2.5 py-2 text-left" onClick={() => setOpenGroups(current => ({ ...current, [group.label]: !isOpen }))} aria-expanded={isOpen}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-bold ${containsActive ? "bg-[#0A3638] text-[#D9E7B6]" : "bg-muted text-muted-foreground"}`}>{group.number}</span>
              <GroupIcon className={`h-4 w-4 shrink-0 ${containsActive ? "text-primary" : "text-muted-foreground"}`} />
              <span className="min-w-0 flex-1"><span className="block text-xs font-bold uppercase tracking-[0.08em] text-foreground">{t(group.label)}</span><span className="block truncate text-[10px] text-muted-foreground">{t(group.description)}</span></span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
            </button>
            {isOpen && <div className="space-y-1 px-1.5 pb-1.5">{items.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return <button key={item.key} type="button" onClick={() => onChange(item.key)} className={`group flex w-full items-start gap-2.5 rounded-lg border-l-2 px-2.5 py-2 text-left transition-colors ${active ? "border-[#D9E7B6] bg-[#0A3638] text-white shadow-sm" : "border-transparent text-foreground hover:border-primary/30 hover:bg-muted"}`} aria-current={active ? "page" : undefined}><Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-[#D9E7B6]" : "text-primary"}`} /><span className="min-w-0"><span className="block text-xs font-semibold">{t(item.label)}</span><span className={`mt-0.5 block text-[11px] leading-4 ${active ? "text-white/75" : "text-muted-foreground"}`}>{t(item.description)}</span></span></button>;
            })}</div>}
          </div>
        );
      })}
    </nav>
  );
}
