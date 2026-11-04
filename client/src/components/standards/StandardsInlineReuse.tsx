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
    supportBasis:
      "Rever estrutura, dados e registos pertinentes; confirmar a adequação ao destino.",
    use: "Usar nesta ISO",
    linked: "Documentos associados",
    version: "Versão",
    noVersion: "não indicada",
    otherSources: "Outras fontes ({count})",
    preparation: "Preparação conjunta",
    prepareTogether: "Preparar as duas ISO",
    reuse: "O que aproveitar",
    extra: "O que acrescentar para {standard}",
    expected: "Evidência esperada em {standard}",
    more: "Mais elementos ({count})",
    note: "Documentos partilhados; decisão própria em cada ISO.",
  },
  en: {
    label: "Reuse documents",
    submitted: "You already submitted this in {standard}",
    support: "Possible support",
    supportBasis:
      "Review relevant structure, data and records; confirm suitability for the target.",
    use: "Use in this ISO",
    linked: "Documents linked",
    version: "Version",
    noVersion: "not specified",
    otherSources: "Other sources ({count})",
    preparation: "Joint preparation",
    prepareTogether: "Prepare both ISO standards",
    reuse: "What to reuse",
    extra: "What to add for {standard}",
    expected: "Expected evidence in {standard}",
    more: "More items ({count})",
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
  /** Opens joint preparation with the current clause as source and the other ISO as target. */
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
  const visibleExtras = actions.extraBullets.slice(0, 2);
  const remainingExtras = actions.extraBullets.slice(2);
  return (
    <div className="iso-inline-reuse-actions">
      <div>
        <p className="iso-inline-reuse-list-label">
          {actions.reuseBullets.length > 0 ? copy.reuse : copy.support}
        </p>
        <p className="iso-inline-reuse-basis">
          {actions.reuseBullets[0] || copy.supportBasis}
        </p>
      </div>
      <div>
        <p className="iso-inline-reuse-list-label">
          {fill(
            actions.possibleSupport ? copy.expected : copy.extra,
            "standard",
            link.targetStandard.code
          )}
        </p>
        <ul>
          {visibleExtras.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </ul>
        {remainingExtras.length > 0 && (
          <details className="iso-inline-reuse-details">
            <summary>
              {fill(copy.more, "count", String(remainingExtras.length))}
            </summary>
            <ul>
              {remainingExtras.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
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
      <ActionDetails link={link} language={language} />
      <div className="iso-inline-reuse-footer">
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

/** Read-only discovery; actions delegate references or joint preparation to the caller. */
export function StandardsInlineReuse({
  catalog,
  standard,
  requirement,
  assessments,
  evidence,
  selectedEvidenceIds,
  disabled,
  onReuse,
  onPrepareTogether,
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
          link.explicit
            ? 0
            : connectionActionSummary(link, language).reuseBullets.length > 0
              ? 1
              : ["iso-9001", "iso-14001"].includes(link.sourceStandard.id)
                ? 2
                : 3;
        return rank(a) - rank(b);
      }
    )[0];
    if (!related) return null;
    // Recompute the outgoing mapping, including the OTHER ISO's actual additions.
    const preparationLink = standardsReuseLinks(
      catalog,
      related.sourceStandard.id,
      related.sourceRequirement
    ).find(
      link =>
        link.sourceStandard.id === standard.id &&
        link.sourceRequirement.id === requirement.id
    );
    if (!preparationLink) return null;
    const actions = connectionActionSummary(preparationLink, language);
    return (
      <section
        className="iso-inline-reuse iso-inline-reuse-preparation"
        aria-label={copy.label}
      >
        <h4 className="iso-inline-reuse-preparation-title">
          {actions.possibleSupport
            ? `${copy.support} · ${copy.preparation}`
            : copy.preparation}
        </h4>
        <p className="iso-inline-reuse-route">
          {preparationLink.sourceStandard.code}{" "}
          {preparationLink.sourceRequirement.clause} →{" "}
          {preparationLink.targetStandard.code}{" "}
          {preparationLink.targetRequirement.clause}
        </p>
        <p className="iso-inline-reuse-source">
          {preparationLink.targetRequirement.title[language]}
        </p>
        <ActionDetails link={preparationLink} language={language} />
        <div className="iso-inline-reuse-footer">
          <Button
            type="button"
            size="sm"
            disabled={disabled || !onPrepareTogether}
            onClick={() => {
              if (!disabled) onPrepareTogether?.(preparationLink);
            }}
          >
            {copy.prepareTogether}
          </Button>
        </div>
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
