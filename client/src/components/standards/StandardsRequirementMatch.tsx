import React, { useMemo } from "react";
import { FileText, Link2 } from "lucide-react";
import {
  standardsReuseLinks,
  standardsReuseOffers,
  type StandardsReuseLink,
  type StandardsReuseOffer,
} from "@shared/standards-reuse";
import { connectionActionSummary } from "@shared/standards-connection-actions";
import type {
  StandardAssessment,
  StandardDefinition,
  StandardEvidence,
  StandardRequirement,
} from "@shared/standards-types";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { DocumentLink } from "./StandardsPrimitives";
import "./iso-requirement-match.css";

const COPY = {
  pt: {
    label: "Ligação deste checkpoint",
    submitted: "Já submetido na {standard}",
    support: "Possível apoio",
    partial: "Sobreposição parcial; não demonstra evidência suficiente.",
    generic: "Família comum; não demonstra evidência suficiente.",
    reuse: "Base reutilizável",
    extra: "Acrescentar para {standard}",
    expected: "Rever em {standard}",
    genericBasis: "Estrutura, dados e registos da mesma família, a rever.",
    use: "Usar esta entrega",
    prepare: "Preparar as duas ISO",
    prepareOther: "Preparar em conjunto",
    version: "Versão",
    noVersion: "não indicada",
    otherDocuments: "Mais documentos ({count})",
    otherMatches: "Outras ligações ({count})",
    unavailable:
      "Há referências indisponíveis; só os documentos acessíveis podem ser usados.",
    readOnly: "Só de leitura",
    noAction: "Ação de preparação indisponível",
  },
  en: {
    label: "Checkpoint connection",
    submitted: "Already submitted in {standard}",
    support: "Possible support",
    partial: "Partial overlap; does not establish sufficient evidence.",
    generic: "Shared family; does not establish sufficient evidence.",
    reuse: "Reusable basis",
    extra: "Add for {standard}",
    expected: "Review in {standard}",
    genericBasis: "Same-family structure, data and records, subject to review.",
    use: "Use this submission",
    prepare: "Prepare both ISO standards",
    prepareOther: "Prepare together",
    version: "Version",
    noVersion: "not specified",
    otherDocuments: "More documents ({count})",
    otherMatches: "Other connections ({count})",
    unavailable:
      "Some references are unavailable; only accessible documents can be used.",
    readOnly: "Read only",
    noAction: "Preparation action unavailable",
  },
} as const;

const fill = (value: string, key: string, replacement: string) =>
  value.replace(`{${key}}`, replacement);
const isMainIsoPair = (link: StandardsReuseLink) =>
  (link.sourceStandard.id === "iso-9001" &&
    link.targetStandard.id === "iso-14001") ||
  (link.sourceStandard.id === "iso-14001" &&
    link.targetStandard.id === "iso-9001");

type RequirementMatch = {
  outgoing: StandardsReuseLink;
  /** The offer points back into the current requirement, not into the other ISO. */
  offer?: StandardsReuseOffer;
};

export type StandardsRequirementMatchProps = {
  standard: StandardDefinition;
  requirement: StandardRequirement;
  catalog: StandardDefinition[];
  assessments: StandardAssessment[];
  evidence: StandardEvidence[];
  canWrite?: boolean;
  onPrepareTogether?: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    link: StandardsReuseLink
  ) => void;
  onReuseSource?: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    offer: StandardsReuseOffer
  ) => void;
};

/** Discover actual links in each direction; swapping endpoints loses targetAdditions. */
function requirementMatches({
  catalog,
  standard,
  requirement,
  assessments,
  evidence,
}: StandardsRequirementMatchProps): RequirementMatch[] {
  const offers = standardsReuseOffers(
    catalog,
    standard.id,
    requirement,
    assessments,
    evidence
  ).filter(offer => offer.documents.length > 0);
  const matches = catalog
    .filter(other => other.id !== standard.id)
    .flatMap(other =>
      other.requirements
        .filter(
          otherRequirement =>
            otherRequirement.familyKey === requirement.familyKey
        )
        .flatMap(otherRequirement => {
          const outgoing = standardsReuseLinks(
            catalog,
            other.id,
            otherRequirement
          ).find(
            link =>
              link.sourceStandard.id === standard.id &&
              link.sourceRequirement.id === requirement.id
          );
          if (!outgoing) return [];
          const offer = offers.find(
            item =>
              item.link.sourceStandard.id === other.id &&
              item.link.sourceRequirement.id === otherRequirement.id
          );
          return [{ outgoing, offer }];
        })
    );
  const rank = ({ outgoing }: RequirementMatch) =>
    outgoing.explicit && isMainIsoPair(outgoing)
      ? 0
      : isMainIsoPair(outgoing) &&
          connectionActionSummary(outgoing, "en").reuseBullets.length
        ? 1
        : 2;
  return matches.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      Number(!!b.offer) - Number(!!a.offer) ||
      Number(b.offer?.sourceVerified ?? false) -
        Number(a.offer?.sourceVerified ?? false) ||
      a.outgoing.targetStandard.code.localeCompare(
        b.outgoing.targetStandard.code,
        "en"
      ) ||
      a.outgoing.targetRequirement.clause.localeCompare(
        b.outgoing.targetRequirement.clause,
        "en",
        { numeric: true }
      )
  );
}

function MatchCard({
  match,
  standard,
  requirement,
  canWrite = false,
  onPrepareTogether,
  onReuseSource,
}: Pick<
  StandardsRequirementMatchProps,
  | "standard"
  | "requirement"
  | "canWrite"
  | "onPrepareTogether"
  | "onReuseSource"
> & { match: RequirementMatch }) {
  const { language } = useLanguage();
  const copy = COPY[language];
  const { outgoing, offer } = match;
  const other = outgoing.targetStandard;
  const otherRequirement = outgoing.targetRequirement;
  // Preparation adds to the OTHER ISO. Reuse adapts the source into the CURRENT ISO.
  const actionLink = offer ? offer.link : outgoing;
  const actions = connectionActionSummary(actionLink, language);
  const support = !outgoing.explicit || actions.possibleSupport;
  const submitted = `${fill(copy.submitted, "standard", other.code)} · ${otherRequirement.clause}`;
  const heading = support
    ? `${copy.support} · ${other.code}`
    : offer
      ? submitted
      : `${standard.code} · ${requirement.clause} ↔ ${other.code} · ${otherRequirement.clause}`;
  const documents = offer?.documents ?? [];
  const documentItem = (document: StandardEvidence) => (
    <li key={document.id}>
      <FileText className="size-4 shrink-0" aria-hidden />
      <DocumentLink evidence={document}>{document.title}</DocumentLink>
      <span>
        {copy.version} {document.version || copy.noVersion}
      </span>
    </li>
  );
  const hasCallback = offer ? !!onReuseSource : !!onPrepareTogether;
  return (
    <article
      className={`iso-requirement-match-card${support ? " is-support" : ""}`}
      aria-label={heading}
    >
      <div className="iso-requirement-match-heading">
        <Link2 className="size-4 shrink-0" aria-hidden />
        <h6>{heading}</h6>
      </div>
      {support && (
        <p className="iso-requirement-match-muted">
          {offer
            ? submitted
            : `${standard.code} · ${requirement.clause} ↔ ${other.code} · ${otherRequirement.clause}`}
        </p>
      )}
      {support && (
        <p className="iso-requirement-match-muted">
          {requirement.familyKey === "inventory" && actions.reuseBullets.length
            ? copy.partial
            : copy.generic}
        </p>
      )}
      {offer ? (
        <>
          <ul className="iso-requirement-match-documents">
            {documents.slice(0, 1).map(documentItem)}
          </ul>
          {documents.length > 1 && (
            <details className="iso-requirement-match-details">
              <summary>
                {fill(
                  copy.otherDocuments,
                  "count",
                  String(documents.length - 1)
                )}
              </summary>
              <ul className="iso-requirement-match-documents">
                {documents.slice(1).map(documentItem)}
              </ul>
            </details>
          )}
          {offer.unavailableIds.length > 0 && (
            <p className="iso-requirement-match-muted">{copy.unavailable}</p>
          )}
        </>
      ) : (
        <p>
          <strong>{copy.reuse}: </strong>
          {actions.reuseBullets[0] || copy.genericBasis}
        </p>
      )}
      <div className="iso-requirement-match-footer">
        <div className="iso-requirement-match-extras">
          <p className="iso-requirement-match-list-label">
            {fill(
              support ? copy.expected : copy.extra,
              "standard",
              actionLink.targetStandard.code
            )}
          </p>
          <ul>
            {actions.extraBullets.slice(0, 2).map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
        <Button
          type="button"
          size="sm"
          className="iso-requirement-match-cta"
          disabled={!canWrite || !hasCallback}
          title={
            !canWrite ? copy.readOnly : !hasCallback ? copy.noAction : undefined
          }
          onClick={() => {
            if (!canWrite) return;
            if (offer) onReuseSource?.(standard, requirement, offer);
            else onPrepareTogether?.(standard, requirement, outgoing);
          }}
        >
          {offer
            ? copy.use
            : isMainIsoPair(outgoing)
              ? copy.prepare
              : copy.prepareOther}
        </Button>
      </div>
    </article>
  );
}

/** Visible read-only discovery, with one primary card and no writes or invented records. */
export function StandardsRequirementMatch(
  props: StandardsRequirementMatchProps
) {
  const { language } = useLanguage();
  const copy = COPY[language];
  const { catalog, standard, requirement, assessments, evidence } = props;
  const matches = useMemo(
    () => requirementMatches(props),
    [catalog, standard, requirement, assessments, evidence]
  );
  const [best, ...others] = matches;
  if (!best) return null;
  return (
    <section className="iso-requirement-match" aria-label={copy.label}>
      <MatchCard {...props} match={best} />
      {others.length > 0 && (
        <details className="iso-requirement-match-others">
          <summary>
            {fill(copy.otherMatches, "count", String(others.length))}
          </summary>
          <div>
            {others.map(match => (
              <MatchCard
                key={`${match.outgoing.targetStandard.id}:${match.outgoing.targetRequirement.id}`}
                {...props}
                match={match}
              />
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
