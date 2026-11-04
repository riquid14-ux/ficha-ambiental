import { useState } from "react";
import { ArrowRight, CheckCircle2, Link2, AlertTriangle } from "lucide-react";
import type { StandardsReuseOffer } from "@shared/standards-reuse";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DocumentLink, localDate } from "./StandardsPrimitives";
import "./standards-connections.css";

export function StandardsReuseSources({
  offers,
  selectedEvidenceIds,
  disabled,
  editable,
  onReuse,
}: {
  offers: StandardsReuseOffer[];
  selectedEvidenceIds: number[];
  disabled: boolean;
  editable: boolean;
  onReuse: (offer: StandardsReuseOffer) => void;
}) {
  const { language } = useLanguage();
  const t = (pt: string, en: string) => (language === "en" ? en : pt);
  const [showAll, setShowAll] = useState(false);
  const focused = offers.filter(offer => offer.link.explicit);
  const visible = showAll || !focused.length ? offers : focused;
  return (
    <section
      className="iso-reuse-sources"
      aria-label={t(
        "Já submetido noutras ISO",
        "Already submitted in other ISO standards"
      )}
    >
      <div className="iso-connections-title">
        <Link2 className="size-5" aria-hidden />
        <div>
          <h3 className="text-lg font-semibold">
            {t(
              "Já submeteste isto noutra ISO?",
              "Have you already submitted this in another ISO standard?"
            )}
          </h3>
          <p className="text-sm text-muted-foreground mt-2">
            {t(
              "Aproveita os mesmos documentos. Confere o que cobrem neste requisito e acrescenta apenas o que falta — sem repetir o upload.",
              "Use the same documents. Check what they cover for this checkpoint and add only what is missing — without uploading again."
            )}
          </p>
        </div>
      </div>
      {!offers.length ? (
        <div className="iso-connections-empty mt-4">
          <p className="font-medium">
            {t(
              "Ainda não há uma submissão relacionada com documentos associados.",
              "There is no related submission with linked documents yet."
            )}
          </p>
          <p className="text-sm text-muted-foreground mt-2">
            {t(
              "As relações abaixo mostram como preparar um documento integrado. Quando guardares uma avaliação noutra ISO com fontes documentais, ela aparecerá aqui.",
              "The relationships below show how to prepare an integrated document. Once you save an assessment in another ISO with document sources, it will appear here."
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-4 mt-4">
          {visible.map(offer => {
            const { link, assessment, documents } = offer;
            const linked =
              documents.length > 0 &&
              documents.every(doc => selectedEvidenceIds.includes(doc.id));
            return (
              <article
                className="iso-reuse-offer"
                key={`${link.sourceStandard.id}:${link.sourceRequirement.id}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="iso-connection-label">
                      {t(
                        "Origem · avaliação já guardada",
                        "Source · saved assessment"
                      )}
                    </p>
                    <h4 className="font-semibold mt-1">
                      {link.sourceStandard.code} ·{" "}
                      {link.sourceRequirement.clause}
                    </h4>
                    <p className="text-sm mt-1">
                      {link.sourceRequirement.title[language]}
                    </p>
                    <p className="text-xs text-muted-foreground mt-2">
                      {t("Revista em", "Reviewed on")}{" "}
                      {localDate(assessment.reviewedAt, language)} ·{" "}
                      {t("Responsável", "Owner")}:{" "}
                      {assessment.responsible || "—"}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      offer.sourceVerified ? "iso-source-verified" : ""
                    }
                  >
                    {offer.sourceVerified && (
                      <CheckCircle2 className="size-3.5 mr-1" />
                    )}
                    {offer.sourceVerified
                      ? t("Fonte verificada", "Source verified")
                      : t("Fonte em preparação", "Source in preparation")}
                  </Badge>
                </div>
                {assessment.notes && (
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer font-medium">
                      {t(
                        "Ver a conclusão já registada na origem",
                        "View the recorded source conclusion"
                      )}
                    </summary>
                    <blockquote className="iso-source-quote mt-2 whitespace-pre-wrap">
                      {assessment.notes}
                    </blockquote>
                  </details>
                )}
                <div className="iso-connection-columns mt-4">
                  <div className="iso-common">
                    <p className="iso-connection-label">
                      {t("O que podes aproveitar", "What you can reuse")}
                    </p>
                    <p className="mt-2 text-sm leading-6">
                      {link.commonBasis[language]}
                    </p>
                  </div>
                  <div className="iso-extra">
                    <p className="iso-connection-label">
                      {t("O que acrescentar para", "What to add for")}{" "}
                      {link.targetStandard.code}
                    </p>
                    <p className="mt-2 text-sm leading-6">
                      {link.targetAdditions[language]}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <p className="iso-connection-label">
                    {t(
                      "Documentos da submissão original",
                      "Documents from the original submission"
                    )}
                  </p>
                  <ul className="mt-2 space-y-2">
                    {documents.map(doc => (
                      <li key={doc.id} className="iso-source-document">
                        <DocumentLink evidence={doc}>{doc.title}</DocumentLink>
                        <span className="text-xs text-muted-foreground">
                          {t("Versão", "Version")} {doc.version || "—"} ·{" "}
                          {doc.sourceSystem}
                        </span>
                        {selectedEvidenceIds.includes(doc.id) && (
                          <Badge variant="secondary">
                            {t("Já associado aqui", "Already linked here")}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                  {offer.unavailableIds.length > 0 && (
                    <p className="text-sm mt-3 flex gap-2 items-start">
                      <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                      {t(
                        "Há referências expiradas, indisponíveis ou fora do âmbito. Não serão reutilizadas.",
                        "Some references are expired, unavailable or out of scope. They will not be reused."
                      )}
                    </p>
                  )}
                </div>
                {editable && (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      disabled={disabled || !documents.length || linked}
                      onClick={() => onReuse(offer)}
                    >
                      <Link2 className="size-4" />
                      {linked
                        ? t("Documentos associados", "Documents linked")
                        : t(
                            `Utilizar documentos da ${link.sourceStandard.code}`,
                            `Use documents from ${link.sourceStandard.code}`
                          )}
                    </Button>
                    <span className="text-xs text-muted-foreground">
                      {t(
                        "Só associa referências; a avaliação original não muda.",
                        "Only links references; the original assessment does not change."
                      )}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      {!!focused.length && focused.length < offers.length && (
        <Button
          className="mt-4"
          variant="ghost"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? t("Mostrar ISO 9001 / 14001", "Show ISO 9001 / 14001")
            : t(
                "Ver fontes de outras normas",
                "View sources from other standards"
              )}
          <ArrowRight className="size-4" />
        </Button>
      )}
    </section>
  );
}
