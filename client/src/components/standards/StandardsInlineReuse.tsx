import React from "react";
import { FileText, Link2 } from "lucide-react";
import {
  standardsReuseLinks,
  standardsReuseOffers,
  type StandardsReuseLink,
  type StandardsReuseOffer,
} from "@shared/standards-reuse";
import { connectionActionSummary } from "@shared/standards-connection-actions";
import type {
  LocalText,
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
} from "@shared/standards-types";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "./StandardsPrimitives";
import "./standards-inline-reuse.css";

const COPY = {
  pt: {
    label: "Reutilizar documentos",
    submitted: "Já entregaste isto na {standard}",
    support: "Possível apoio",
    use: "Usar nesta ISO",
    linked: "Documentos associados",
    version: "Versão",
    noVersion: "não indicada",
    otherSources: "Outras fontes ({count})",
    preparation: "Podes preparar este documento também para {standard}.",
    reuse: "O que aproveitar",
    extra: "O que acrescentar para {standard}",
    expected: "Evidência esperada em {standard}",
    note: "Documentos partilhados; decisão própria em cada ISO.",
  },
  en: {
    label: "Reuse documents",
    submitted: "You already submitted this in {standard}",
    support: "Possible support",
    use: "Use in this ISO",
    linked: "Documents linked",
    version: "Version",
    noVersion: "not specified",
    otherSources: "Other sources ({count})",
    preparation: "You can prepare this document for {standard} too.",
    reuse: "What to reuse",
    extra: "What to add for {standard}",
    expected: "Expected evidence in {standard}",
    note: "Shared documents; independent decision in each ISO.",
  },
} as const;

type Language = keyof LocalText;
const fill = (value: string, key: string, replacement: string) =>
  value.replace(`{${key}}`, replacement);

export type StandardsInlineReuseProps = {
  catalog: StandardDefinition[];
  standard: StandardDefinition;
  requirement: StandardRequirement;
  assessments: StandardAssessment[];
  evidence: StandardEvidence[];
  /** IDs in the target's local draft, not a persisted approval. */
  selectedEvidenceIds: number[];
  disabled: boolean;
  /** The caller associates offer.documents IDs only; no source assessment fields. */
  onReuse: (offer: StandardsReuseOffer) => void;
  /** Reserved for a separate joint-preparation flow; never invoked here. */
  onPrepareTogether?: (link: StandardsReuseLink) => void;
};

function ActionDetails({
  link,
  language,
}: {
  link: StandardsReuseLink;
  language: Language;
}) {
  const copy = COPY[language];
  const actions = connectionActionSummary(link, language);
  return (
    <details className="iso-inline-reuse-details">
      <summary>
        {fill(
          actions.possibleSupport ? copy.expected : copy.extra,
          "standard",
          link.targetStandard.code
        )}
      </summary>
      <div className="iso-inline-reuse-actions">
        {actions.reuseBullets.length > 0 && (
          <div>
            <p className="iso-inline-reuse-list-label">{copy.reuse}</p>
            <ul>
              {actions.reuseBullets.map(item => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        <div>
          <p className="iso-inline-reuse-list-label">
            {fill(
              actions.possibleSupport ? copy.expected : copy.extra,
              "standard",
              link.targetStandard.code
            )}
          </p>
          <ul>
            {actions.extraBullets.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}

function ReuseCard({
  offer,
  language,
  selectedEvidenceIds,
  disabled,
  onReuse,
}: {
  offer: StandardsReuseOffer;
  language: Language;
  selectedEvidenceIds: number[];
  disabled: boolean;
  onReuse: StandardsInlineReuseProps["onReuse"];
}) {
  const copy = COPY[language];
  const { link, documents } = offer;
  const possibleSupport = connectionActionSummary(
    link,
    language
  ).possibleSupport;
  const linked =
    documents.length > 0 &&
    documents.every(doc => selectedEvidenceIds.includes(doc.id));
  return (
    <article className="iso-inline-reuse-card">
      <div className="iso-inline-reuse-heading">
        <Link2 className="size-4 shrink-0" aria-hidden />
        <div>
          <h4>
            {possibleSupport
              ? `${copy.support} · ${link.sourceStandard.code}`
              : fill(copy.submitted, "standard", link.sourceStandard.code)}
          </h4>
          <p className="iso-inline-reuse-source">
            {link.sourceRequirement.clause} ·{" "}
            {link.sourceRequirement.title[language]}
          </p>
        </div>
      </div>
      <ul className="iso-inline-reuse-documents">
        {documents.map(doc => (
          <li key={doc.id}>
            <FileText className="size-3.5 shrink-0" aria-hidden />
            <DocumentLink evidence={doc}>{doc.title}</DocumentLink>
            <span>
              {copy.version} {doc.version || copy.noVersion}
            </span>
          </li>
        ))}
      </ul>
      <div className="iso-inline-reuse-footer">
        <ActionDetails link={link} language={language} />
        <Button
          type="button"
          size="sm"
          variant={linked ? "outline" : "default"}
          disabled={disabled || linked}
          onClick={() => onReuse(offer)}
        >
          {linked ? copy.linked : copy.use}
        </Button>
      </div>
    </article>
  );
}

/** Read-only discovery; the sole action delegates document references to the target draft. */
export function StandardsInlineReuse({
  catalog,
  standard,
  requirement,
  assessments,
  evidence,
  selectedEvidenceIds,
  disabled,
  onReuse,
}: StandardsInlineReuseProps) {
  const { language } = useLanguage();
  const copy = COPY[language];
  const offers = standardsReuseOffers(
    catalog,
    standard.id,
    requirement,
    assessments,
    evidence
  ).filter(offer => offer.documents.length > 0);
  const [best, ...others] = offers;

  if (!best) {
    const related = standardsReuseLinks(catalog, standard.id, requirement).sort(
      (a, b) => {
        const rank = (link: StandardsReuseLink) =>
          connectionActionSummary(link, language).reuseBullets.length > 0
            ? 0
            : ["iso-9001", "iso-14001"].includes(link.sourceStandard.id)
              ? 1
              : 2;
        return rank(a) - rank(b);
      }
    )[0];
    if (!related) return null;
    // Preparation targets the OTHER ISO, so use its own additions/evidence.
    const preparationLink: StandardsReuseLink = {
      ...related,
      sourceStandard: related.targetStandard,
      sourceRequirement: related.targetRequirement,
      targetStandard: related.sourceStandard,
      targetRequirement: related.sourceRequirement,
    };
    const actions = connectionActionSummary(preparationLink, language);
    return (
      <section
        className="iso-inline-reuse iso-inline-reuse-preparation"
        aria-label={copy.label}
      >
        <p className="iso-inline-reuse-preparation-title">
          {actions.possibleSupport && <span>{copy.support} · </span>}
          {fill(copy.preparation, "standard", related.sourceStandard.code)}
        </p>
        <ActionDetails link={preparationLink} language={language} />
        <p className="iso-inline-reuse-note">{copy.note}</p>
      </section>
    );
  }

  return (
    <section className="iso-inline-reuse" aria-label={copy.label}>
      <ReuseCard
        {...{ offer: best, language, selectedEvidenceIds, disabled, onReuse }}
      />
      {others.length > 0 && (
        <details className="iso-inline-reuse-others">
          <summary>
            {fill(copy.otherSources, "count", String(others.length))}
          </summary>
          <div>
            {others.map(offer => (
              <ReuseCard
                key={`${offer.link.sourceStandard.id}:${offer.link.sourceRequirement.id}`}
                {...{ offer, language, selectedEvidenceIds, disabled, onReuse }}
              />
            ))}
          </div>
        </details>
      )}
      <p className="iso-inline-reuse-note">{copy.note}</p>
    </section>
  );
}
