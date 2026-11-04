import { useMemo, useState } from "react";
import { ArrowRight, Link2, FileCheck2 } from "lucide-react";
import type {
  StandardDefinition,
  StandardRequirement,
  StandardWorkspace,
} from "@shared/standards-types";
import {
  standardsReuseLinks,
  standardsReuseOffers,
} from "@shared/standards-reuse";
import {
  assessmentFor,
  requirementIsVerified,
  safeIds,
} from "@shared/standards-progress";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AssessmentBadge } from "./StandardsPrimitives";
import "./standards-connections.css";

export function StandardsConnections({
  workspace,
  onOpen,
  standardId,
}: {
  workspace: StandardWorkspace;
  onOpen: (
    standard: StandardDefinition,
    requirement: StandardRequirement,
    initialTab?: "review" | "analysis" | "connections"
  ) => void;
  standardId?: string;
}) {
  const { language } = useLanguage();
  const t = (pt: string, en: string) => (language === "en" ? en : pt);
  const first = workspace.catalog[0]?.id || "";
  const [targetId, setTargetId] = useState(
    standardId ||
      (workspace.catalog.some(s => s.id === "iso-9001") ? "iso-9001" : first)
  );
  const [sourceId, setSourceId] = useState(
    workspace.catalog.some(s => s.id === "iso-14001") &&
      (standardId || "iso-9001") !== "iso-14001"
      ? "iso-14001"
      : workspace.catalog.find(s => s.id !== (standardId || "iso-9001"))?.id ||
          first
  );
  const [filter, setFilter] = useState("all");
  const target = workspace.catalog.find(s => s.id === targetId);
  const source = workspace.catalog.find(s => s.id === sourceId);
  const rows = useMemo(
    () =>
      (target?.requirements || []).flatMap(requirement =>
        standardsReuseLinks(workspace.catalog, targetId, requirement)
          .filter(link => link.sourceStandard.id === sourceId)
          .map(link => {
            const origin = assessmentFor(
              workspace.assessments,
              null,
              sourceId,
              link.sourceRequirement.id
            );
            const destination = assessmentFor(
              workspace.assessments,
              null,
              targetId,
              requirement.id
            );
            const offer = standardsReuseOffers(
              workspace.catalog,
              targetId,
              requirement,
              workspace.assessments,
              workspace.evidence
            ).find(
              o =>
                o.link.sourceStandard.id === sourceId &&
                o.link.sourceRequirement.id === link.sourceRequirement.id
            );
            const documentIds = safeIds(destination?.evidenceIdsJson);
            const linked =
              !!offer?.documents.length &&
              offer.documents.every(doc => documentIds.includes(doc.id));
            return {
              link,
              origin,
              destination,
              offer,
              linked,
              verified: requirementIsVerified(
                requirement,
                destination,
                workspace.evidence
              ),
            };
          })
      ),
    [workspace, sourceId, targetId, target]
  );
  const filtered = rows.filter(
    row =>
      filter === "all" ||
      (filter === "available" ? !!row.offer?.documents.length : row.linked)
  );
  return (
    <section
      className="iso-connections space-y-5"
      aria-label={t("Conexões ISO", "ISO connections")}
    >
      <div className="iso-connections-title">
        <Link2 className="size-6" aria-hidden />
        <div>
          <h2 className="text-xl font-semibold">
            {t(
              "Um documento. Várias ISO. O que falta em cada uma?",
              "One document. Several ISO standards. What is missing in each?"
            )}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground max-w-3xl">
            {t(
              "Escolhe a ISO de origem e a ISO que queres completar. Vê a base comum, os extras do destino e os documentos já submetidos que podes reutilizar.",
              "Choose the source ISO and the ISO you want to complete. See the shared basis, the target additions and the previously submitted documents you can reuse."
            )}
          </p>
        </div>
      </div>
      <div className="iso-connection-selectors">
        <label>
          <span className="iso-connection-label">
            {t("Já estou a trabalhar na", "I am already working on")}
          </span>
          <select
            className="standards-select w-full mt-2"
            aria-label={t("ISO de origem", "Source ISO")}
            value={sourceId}
            onChange={e => setSourceId(e.target.value)}
          >
            {workspace.catalog.map(s => (
              <option key={s.id} value={s.id}>
                {s.code}
              </option>
            ))}
          </select>
        </label>
        <ArrowRight className="size-5 iso-direction-arrow" aria-hidden />
        <label>
          <span className="iso-connection-label">
            {t("Quero aproveitar para a", "I want to reuse for")}
          </span>
          <select
            className="standards-select w-full mt-2"
            aria-label={t("ISO de destino", "Target ISO")}
            value={targetId}
            onChange={e => setTargetId(e.target.value)}
          >
            {workspace.catalog.map(s => (
              <option key={s.id} value={s.id}>
                {s.code}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="iso-connection-label">{t("Mostrar", "Show")}</span>
          <select
            className="standards-select w-full mt-2"
            aria-label={t("Filtrar conexões", "Filter connections")}
            value={filter}
            onChange={e => setFilter(e.target.value)}
          >
            <option value="all">
              {t("Todas as relações", "All relationships")}
            </option>
            <option value="available">
              {t("Com documentos para reutilizar", "With documents to reuse")}
            </option>
            <option value="linked">
              {t("Já ligados nas duas ISO", "Already linked in both standards")}
            </option>
          </select>
        </label>
      </div>
      <div className="iso-connections-summary">
        <span>
          <strong>{rows.length}</strong>{" "}
          {t("relações a analisar", "relationships to review")}
        </span>
        <span>
          <strong>{rows.filter(r => r.offer?.documents.length).length}</strong>{" "}
          {t("com documentos disponíveis", "with available documents")}
        </span>
        <span>
          <strong>{rows.filter(r => r.linked).length}</strong>{" "}
          {t(
            "com as mesmas referências associadas",
            "with the same linked references"
          )}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          "Verde identifica uma base ou fonte já disponível; não significa que a outra ISO esteja aprovada. Reutilizar não altera a avaliação de origem.",
          "Green identifies an available basis or source; it does not mean the other ISO is approved. Reuse does not change the source assessment."
        )}
      </p>
      {!filtered.length ? (
        <div className="iso-connections-empty">
          {sourceId === targetId
            ? t(
                "Escolhe duas normas diferentes para comparar.",
                "Choose two different standards to compare."
              )
            : t(
                "Não existem relações com este filtro. Cada norma mantém os seus próprios requisitos.",
                "There are no relationships matching this filter. Each standard keeps its own requirements."
              )}
        </div>
      ) : (
        filtered.map(
          ({ link, origin, destination, offer, linked, verified }, index) => (
            <article
              className="iso-connection-card"
              key={`${link.sourceRequirement.id}:${link.targetRequirement.id}`}
            >
              <details open={index === 0}>
                <summary className="iso-connection-summary">
                  <div>
                    <span className="iso-connection-label">
                      {source?.code} → {target?.code}
                    </span>
                    <h3 className="font-semibold mt-1">
                      {link.targetRequirement.title[language]}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      {link.targetRequirement.clause}
                    </p>
                  </div>
                  <Badge variant="outline">
                    {linked
                      ? t("Referências já ligadas", "References already linked")
                      : offer?.documents.length
                        ? t(
                            "Documentos disponíveis na origem",
                            "Documents available at source"
                          )
                        : t("Por preparar", "To prepare")}
                  </Badge>
                  <span aria-hidden>⌄</span>
                </summary>
                <div className="iso-connection-columns mt-4">
                  <div>
                    <p className="iso-connection-label">
                      {t("Origem", "Source")} · {source?.code}
                    </p>
                    <h3 className="font-semibold mt-2">
                      {link.sourceRequirement.title[language]}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      {link.sourceRequirement.clause}
                    </p>
                    <div className="mt-3">
                      <AssessmentBadge
                        requirement={link.sourceRequirement}
                        assessment={origin}
                        evidence={workspace.evidence}
                      />
                    </div>
                  </div>
                  <div>
                    <p className="iso-connection-label">
                      {t("Destino", "Target")} · {target?.code}
                    </p>
                    <h3 className="font-semibold mt-2">
                      {link.targetRequirement.title[language]}
                    </h3>
                    <p className="text-xs text-muted-foreground mt-1">
                      {link.targetRequirement.clause}
                    </p>
                    <div className="mt-3">
                      <AssessmentBadge
                        requirement={link.targetRequirement}
                        assessment={destination}
                        evidence={workspace.evidence}
                      />
                    </div>
                  </div>
                  <div className="iso-common">
                    <p className="iso-connection-label">
                      {t(
                        "Base que pode ser aproveitada",
                        "Basis that can be reused"
                      )}
                    </p>
                    <p className="text-sm leading-6 mt-2">
                      {link.commonBasis[language]}
                    </p>
                  </div>
                  <div className="iso-extra">
                    <p className="iso-connection-label">
                      {t("Acrescentar para", "Add for")} {target?.code}
                    </p>
                    <p className="text-sm leading-6 mt-2">
                      {link.targetAdditions[language]}
                    </p>
                  </div>
                </div>
                <div className="iso-connection-action-row mt-4">
                  <div className="min-w-0 text-sm">
                    {offer?.documents.length ? (
                      <>
                        <Badge
                          variant="outline"
                          className="iso-source-verified"
                        >
                          <FileCheck2 className="size-3.5 mr-1" />
                          {linked
                            ? t(
                                "Referências já ligadas",
                                "References already linked"
                              )
                            : t(
                                "Documentos disponíveis na origem",
                                "Documents available at source"
                              )}
                        </Badge>
                        <p className="mt-2 break-words text-muted-foreground">
                          {offer.documents
                            .map(doc => `${doc.title} (${doc.version || "—"})`)
                            .join(" · ")}
                        </p>
                      </>
                    ) : (
                      <p className="text-muted-foreground">
                        {t(
                          "Ainda não há documentos válidos associados na origem. Começa por preparar e registar as fontes.",
                          "There are no current documents linked at source yet. Start by preparing and recording the sources."
                        )}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <Button
                      variant="outline"
                      onClick={() =>
                        onOpen(link.sourceStandard, link.sourceRequirement)
                      }
                    >
                      {t("Ver origem", "View source")}
                    </Button>
                    <Button
                      onClick={() =>
                        onOpen(
                          link.targetStandard,
                          link.targetRequirement,
                          "connections"
                        )
                      }
                    >
                      {verified
                        ? t("Rever destino", "Review target")
                        : offer?.documents.length
                          ? t("Reutilizar no destino", "Reuse in target")
                          : t("Preparar ambos", "Prepare both")}
                      <ArrowRight className="size-4" />
                    </Button>
                  </div>
                </div>
              </details>
            </article>
          )
        )
      )}
    </section>
  );
}
