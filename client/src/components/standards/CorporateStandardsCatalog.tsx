import { useId, useRef, useState } from "react";
import { CalendarDays, Layers3, Loader2, Search, Star } from "lucide-react";
import { toast } from "sonner";
import type { StandardDefinition } from "@shared/standards-types";
import type { CorporateStandardsWorkspace } from "../../../../server/standards-corporate-types";
import { useLanguage } from "@/contexts/LanguageContext";
import { trpc } from "@/lib/trpc";
import { standardsText } from "@/lib/standards-ui-text";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "./StandardsPrimitives";
import {
  StandardsPreparationTimeline,
  orderPreparationStandards,
  preparationText,
} from "./StandardsPreparationTimeline";
import {
  corporateStandardGroups,
  corporateStandardsText,
  isCorporateStandardRecommended,
} from "./standards-corporate-model";
import "./standards-corporate.css";

/** Mounted only for an administrator; the server reuses the existing planProcedure. */
function RecommendationButton({
  standard,
  recommended,
  onSaved,
}: {
  standard: StandardDefinition;
  recommended: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const text = corporateStandardsText(language);
  const mutation = trpc.standards.saveRecommendation.useMutation();
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [refreshFailed, setRefreshFailed] = useState(false);
  async function toggle() {
    if (lock.current || mutation.isPending || refreshFailed) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await mutation.mutateAsync({
        standardId: standard.id,
        recommended: !recommended,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("saveError"));
      lock.current = false;
      setBusy(false);
      return;
    }
    try {
      await onSaved();
      toast.success(text("saved"));
    } catch {
      setRefreshFailed(true);
      setError(text("refreshError"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="std-corporate-recommendation-action">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy || mutation.isPending || refreshFailed}
        aria-pressed={recommended}
        aria-label={`${text(recommended ? "unRecommend" : "recommend")}: ${standard.code}`}
        onClick={() => void toggle()}
      >
        {busy ? (
          <Loader2 aria-hidden className="size-4 animate-spin" />
        ) : (
          <Star
            aria-hidden
            className={`size-4 ${recommended ? "fill-current" : ""}`}
          />
        )}
        {text(recommended ? "unRecommend" : "recommend")}
      </Button>
      {error && (
        <p role="alert" className="standards-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function CorporateStandardsCatalog({
  workspace,
  canPlan,
  onSelect,
  onPrepare,
  onSaved,
}: {
  workspace: CorporateStandardsWorkspace;
  canPlan: boolean;
  onSelect: (standard: StandardDefinition) => void;
  onPrepare: (standard: StandardDefinition) => void;
  onSaved: () => Promise<unknown>;
}) {
  const { language } = useLanguage();
  const text = corporateStandardsText(language);
  const common = standardsText(language);
  const preparation = preparationText(language);
  const [search, setSearch] = useState("");
  const [draftStandardId, setDraftStandardId] = useState("");
  const id = useId();
  const groups = corporateStandardGroups(workspace);
  const filtered = (standards: StandardDefinition[]) =>
    standards.filter(standard =>
      `${standard.code} ${standard.title[language]} ${standard.domain[language]}`
        .toLocaleLowerCase(language)
        .includes(search.trim().toLocaleLowerCase(language))
    );
  const categories = ["possible", "recommended", "preparation"] as const;
  const icons = {
    possible: Layers3,
    recommended: Star,
    preparation: CalendarDays,
  };
  const labels = {
    possible: "possibleHint",
    recommended: "recommendedHint",
    preparation: "preparationHint",
  } as const;
  const empty = {
    possible: "noPossible",
    recommended: "noRecommended",
    preparation: "noPreparation",
  } as const;
  function option(standard: StandardDefinition) {
    const recommended = isCorporateStandardRecommended(workspace, standard.id);
    const plan = workspace.plans?.find(
      item => item.scopeKey === "corporate" && item.standardId === standard.id
    );
    return (
      <article
        key={standard.id}
        className="std-preparation-option std-corporate-option"
      >
        <div className="min-w-0">
          <h3>{standard.code}</h3>
          <p title={standard.title[language]}>{standard.domain[language]}</p>
          <span className="std-preparation-kind">
            {preparation(standard.kind)}
          </span>
          {recommended && (
            <p className="std-corporate-recommendation-badge">
              {text("recommendationBadge")}
            </p>
          )}
          {plan && (
            <p className="text-xs text-muted-foreground">{text("draft")}</p>
          )}
        </div>
        <div className="std-preparation-option-actions">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`${common("continue")}: ${standard.code}`}
            onClick={() => onSelect(standard)}
          >
            {preparation("requirements")}
          </Button>
          {canPlan && (
            <>
              <RecommendationButton
                standard={standard}
                recommended={recommended}
                onSaved={onSaved}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`${preparation("prepare")}: ${standard.code}`}
                onClick={() => onPrepare(standard)}
              >
                {preparation("prepare")}
              </Button>
            </>
          )}
        </div>
      </article>
    );
  }
  return (
    <section
      className="std-simple-catalog std-preparation-catalog std-corporate-catalog"
      aria-label={common("catalogHeading")}
    >
      <nav className="std-corporate-summary" aria-label={text("summary")}>
        {categories.map(category => {
          const Icon = icons[category];
          return (
            <a
              key={category}
              href={`#${id}-${category}`}
              className={`std-corporate-summary-card is-${category}`}
            >
              <Icon aria-hidden className="size-5" />
              <span>{text(category)}</span>
              <strong>{groups[category].length}</strong>
              <small>{text(labels[category])}</small>
            </a>
          );
        })}
      </nav>
      <p className="std-preparation-boundary">{text("promotionHint")}</p>
      {canPlan && (
        <div className="std-preparation-admin">
          <label htmlFor={`${id}-prepare-selector`}>
            {language === "en"
              ? "Choose an ISO standard to prepare"
              : "Escolher ISO a preparar"}
          </label>
          <select
            id={`${id}-prepare-selector`}
            className="standards-select"
            value={draftStandardId}
            onChange={event => setDraftStandardId(event.target.value)}
          >
            <option value="">{preparation("choosePlaceholder")}</option>
            {workspace.catalog.map(standard => (
              <option key={standard.id} value={standard.id}>
                {standard.code} · {standard.domain[language]}
              </option>
            ))}
          </select>
          <Button
            type="button"
            disabled={!draftStandardId}
            onClick={() => {
              const standard = workspace.catalog.find(
                item => item.id === draftStandardId
              );
              if (standard) onPrepare(standard);
            }}
          >
            {preparation("prepare")}
          </Button>
        </div>
      )}
      <label className="std-simple-search">
        <span className="sr-only">{common("searchStandards")}</span>
        <Search aria-hidden className="size-4" />
        <Input
          className="h-10 bg-background pl-10"
          placeholder={common("searchStandards")}
          value={search}
          onChange={event => setSearch(event.target.value)}
        />
      </label>
      {categories.map(category => {
        const visible =
          category === "preparation"
            ? orderPreparationStandards(
                filtered(groups.preparation),
                workspace.plans
              )
            : filtered(groups[category]);
        return (
          <section
            key={category}
            id={`${id}-${category}`}
            aria-label={text(category)}
            className={`std-corporate-section is-${category}`}
          >
            <div className="std-preparation-section-heading">
              <h2>
                {text(category)}{" "}
                <span className="text-muted-foreground">
                  ({groups[category].length})
                </span>
              </h2>
              <p>{text(labels[category])}</p>
            </div>
            <div
              className={
                category === "preparation"
                  ? "std-preparation-selected"
                  : "std-preparation-options-list"
              }
            >
              {visible.map(standard =>
                category === "preparation" ? (
                  <div key={standard.id}>
                    <StandardsPreparationTimeline
                      standard={standard}
                      workspace={workspace}
                      canPlan={canPlan}
                      onRequirements={() => onSelect(standard)}
                      onConfigure={() => onPrepare(standard)}
                    />
                    {canPlan && (
                      <div className="std-corporate-preparation-recommendation">
                        <RecommendationButton
                          standard={standard}
                          recommended={isCorporateStandardRecommended(
                            workspace,
                            standard.id
                          )}
                          onSaved={onSaved}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  option(standard)
                )
              )}
              {!visible.length && (
                <EmptyState
                  title={text(
                    groups[category].length ? "noResults" : empty[category]
                  )}
                />
              )}
            </div>
          </section>
        );
      })}
      {search && (
        <Button type="button" variant="ghost" onClick={() => setSearch("")}>
          {common("clearFilters")}
        </Button>
      )}
      <p className="std-preparation-boundary">{preparation("boundary")}</p>
    </section>
  );
}
