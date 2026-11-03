import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock3,
  FileCheck2,
  Leaf,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  Zap,
  Building2,
  Scale,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
  StandardStatus,
} from "@shared/standards-types";
import { requirementIsVerified } from "@shared/standards-progress";
import { Badge } from "@/components/ui/badge";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  standardStatusText,
  standardsText,
  type StandardsLanguage,
} from "@/lib/standards-ui-text";

export function isSafeHttps(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function evidenceIsCurrent(
  evidence: StandardEvidence,
  now = Date.now()
) {
  return (
    isSafeHttps(evidence.sourceUrl) &&
    (evidence.validUntil === null || evidence.validUntil > now)
  );
}
export function localDate(
  value: number | null | undefined,
  language: StandardsLanguage,
  includeTime = false
) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return includeTime
    ? date.toLocaleString(language === "en" ? "en-GB" : "pt-PT")
    : date.toLocaleDateString(language === "en" ? "en-GB" : "pt-PT");
}
export function dateInput(value: number | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
/** Date controls are interpreted in local time; persistence uses UTC epoch milliseconds. */
export function dateTimestamp(value: string): number | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day, 23, 59, 59, 999);
  return Number.isFinite(date.getTime()) ? date.getTime() : null;
}
export const standardVisuals: Record<
  string,
  { tone: string; Icon: typeof Leaf }
> = {
  "iso-9001": { tone: "blue", Icon: ShieldCheck },
  "iso-14001": { tone: "teal", Icon: Leaf },
  "iso-27001": { tone: "indigo", Icon: LockKeyhole },
  "iso-42001": { tone: "indigo", Icon: Sparkles },
  "iso-45001": { tone: "amber", Icon: ShieldCheck },
  "iso-50001": { tone: "teal", Icon: Zap },
  "iso-14064": { tone: "teal", Icon: Leaf },
  "iso-22237": { tone: "blue", Icon: Building2 },
  "iso-22301": { tone: "blue", Icon: ShieldCheck },
  "iso-14090": { tone: "teal", Icon: Leaf },
  "iso-31000": { tone: "amber", Icon: Scale },
  "iso-37001": { tone: "indigo", Icon: Scale },
  "iso-20400": { tone: "amber", Icon: FileCheck2 },
  "iso-14040": { tone: "teal", Icon: Leaf },
  "iso-14060": { tone: "teal", Icon: Leaf },
};
export function visualFor(standard: StandardDefinition) {
  return standardVisuals[standard.id] || { tone: "blue", Icon: FileCheck2 };
}
const statusIcons = {
  not_started: CircleDashed,
  in_progress: Clock3,
  under_review: FileCheck2,
  verified: CheckCircle2,
  not_applicable: CircleDashed,
};
export function StatusBadge({
  status = "not_started",
  needsReview = false,
}: {
  status?: StandardStatus;
  needsReview?: boolean;
}) {
  const { language } = useLanguage();
  const text = standardsText(language);
  const Icon = needsReview ? AlertTriangle : statusIcons[status];
  return (
    <Badge
      variant="outline"
      className={`standards-status standards-status-${needsReview ? "in_progress" : status}`}
    >
      <Icon aria-hidden className="size-3.5" />
      {needsReview
        ? text("needsRenewal")
        : standardStatusText[status][language]}
    </Badge>
  );
}
export function AssessmentBadge({
  requirement,
  assessment,
  evidence,
}: {
  requirement: StandardRequirement;
  assessment?: StandardAssessment;
  evidence: StandardEvidence[];
}) {
  return (
    <StatusBadge
      status={assessment?.status}
      needsReview={
        assessment?.status === "verified" &&
        !requirementIsVerified(requirement, assessment, evidence)
      }
    />
  );
}
export function ReadinessBar({
  percent,
  label,
}: {
  percent: number;
  label: string;
}) {
  return (
    <div
      className="standards-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div style={{ width: `${percent}%` }} />
    </div>
  );
}
export function EmptyState({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="standards-empty">
      <FileCheck2
        aria-hidden
        className="mx-auto mb-3 size-7 text-muted-foreground/70"
      />
      <p className="font-medium text-foreground">{title}</p>
      {description && (
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">
          {description}
        </p>
      )}
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
export function DocumentLink({
  evidence,
  children,
}: {
  evidence: StandardEvidence;
  children: ReactNode;
}) {
  return isSafeHttps(evidence.sourceUrl) ? (
    <a
      href={evidence.sourceUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="standards-source-link"
    >
      {children}
    </a>
  ) : (
    <span className="text-muted-foreground">{children}</span>
  );
}
