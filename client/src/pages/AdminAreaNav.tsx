import { BarChart3, Building2, Database, FileText, FolderKanban, ImageIcon, KeyRound, Settings2, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export type AdminAreaKey = "overview" | "projetos" | "users" | "tipos" | "companies" | "pedidos" | "pedidos-eep" | "images" | "documentos" | "operacao" | "email" | "notificacoes" | "auditoria" | "resiliencia" | "melhorias";

type AdminAreaNavProps = {
  activeTab: AdminAreaKey;
  onChange: (tab: AdminAreaKey) => void;
  hasSin01: boolean;
};

type NavItem = { key: AdminAreaKey; label: string; icon: LucideIcon; description: string };
type NavGroup = { label: string; icon: LucideIcon; items: NavItem[] };

const groups: NavGroup[] = [
  {
    label: "Visão geral",
    icon: BarChart3,
    items: [{ key: "overview", label: "Estado da plataforma", icon: BarChart3, description: "Dados, integridade e próximos passos" }],
  },
  {
    label: "Estrutura",
    icon: FolderKanban,
    items: [
      { key: "projetos", label: "Projetos", icon: FolderKanban, description: "Criar, editar e desativar" },
      { key: "companies", label: "Empresas", icon: Building2, description: "Entidades, períodos e relações" },
    ],
  },
  {
    label: "Pessoas e acessos",
    icon: Users,
    items: [
      { key: "users", label: "Utilizadores", icon: Users, description: "Roles, empresas, projetos e módulos" },
      { key: "tipos", label: "Tipos de utilizador", icon: ShieldCheck, description: "Catálogo de tipos e role-base" },
      { key: "pedidos", label: "Pedidos de acesso", icon: KeyRound, description: "Contas, convites e pedidos" },
      { key: "pedidos-eep", label: "Pedidos EEP", icon: Building2, description: "Parceiros e âmbito autorizado" },
    ],
  },
  {
    label: "Conteúdos",
    icon: ImageIcon,
    items: [
      { key: "images", label: "Imagens e marca", icon: ImageIcon, description: "Assets e referências persistentes" },
      { key: "documentos", label: "Documentação", icon: FileText, description: "Biblioteca e documentos globais" },
    ],
  },
  {
    label: "Configuração",
    icon: Settings2,
    items: [
      { key: "operacao", label: "Operação", icon: Settings2, description: "Definições do SIN01" },
      { key: "email", label: "Email", icon: FileText, description: "SMTP e remetente" },
      { key: "notificacoes", label: "Notificações", icon: KeyRound, description: "Destinatários por projeto" },
      { key: "melhorias", label: "Melhorias", icon: FileText, description: "Feedback recebido" },
    ],
  },
  {
    label: "Auditoria e recuperação",
    icon: Database,
    items: [
      { key: "auditoria", label: "Auditoria", icon: Database, description: "Histórico de ações" },
      { key: "resiliencia", label: "Resiliência", icon: ShieldCheck, description: "Diagnóstico e recuperação" },
    ],
  },
];

export default function AdminAreaNav({ activeTab, onChange, hasSin01 }: AdminAreaNavProps) {
  const { t } = useLanguage();
  return (
    <nav aria-label="Áreas de administração" className="space-y-3 rounded-2xl border border-border bg-card p-3 shadow-[0_12px_32px_hsl(var(--shadow-color)/0.06)] lg:sticky lg:top-4 lg:self-start">
      <div className="border-b border-border px-2 pb-3">
        <p className="stand-kicker text-primary">NORTHSTART · ADMIN</p>
        <p className="mt-1 text-sm font-semibold text-foreground">{t("Central de governação")}</p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Escolha uma área. As alterações ficam auditadas.")}</p>
      </div>
      {groups.map(group => {
        const GroupIcon = group.icon;
        const items = group.items.filter(item => item.key !== "operacao" || hasSin01);
        if (!items.length) return null;
        return (
          <div key={group.label} className="space-y-1">
            <div className="flex items-center gap-2 px-2 pt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <GroupIcon className="h-3.5 w-3.5" /> {group.label}
            </div>
            {items.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => onChange(item.key)}
                  className={`group flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${active ? "bg-[#0A3638] text-white shadow-sm" : "text-foreground hover:bg-muted"}`}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${active ? "text-[#D9E7B6]" : "text-primary"}`} />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className={`mt-0.5 block text-[11px] leading-4 ${active ? "text-white/75" : "text-muted-foreground"}`}>{item.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
