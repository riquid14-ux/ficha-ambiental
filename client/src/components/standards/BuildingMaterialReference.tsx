import { ExternalLink, FileCheck2, Leaf, ShieldAlert } from "lucide-react";
import { AMAZON_BUILDING_REFERENCE as reference } from "@shared/building-material-reference";
import { useLanguage } from "@/contexts/LanguageContext";

export function BuildingMaterialReference() {
  const { language } = useLanguage();
  const lang = language === "en" ? "en" : "pt";
  const copy = (pt: string, en: string) => (lang === "pt" ? pt : en);
  return (
    <section className="space-y-6" aria-label={reference.title[lang]}>
      <header className="standards-content-panel">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {reference.publisher}
            </p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">
              {reference.title[lang]}
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted-foreground">
              {copy(
                "Um referencial complementar para pedir dados comparáveis aos fornecedores, avaliar betão e aço e preparar o histórico de carbono dos materiais.",
                "A complementary reference for requesting comparable supplier data, evaluating concrete and steel and preparing material carbon records."
              )}
            </p>
          </div>
          <span className="rounded-full border bg-card px-4 py-2 text-xs font-medium text-card-foreground">
            {copy("Orientação voluntária", "Voluntary guidance")}
          </span>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {copy("Publicado", "Published")}: {reference.published} ·{" "}
          {copy("Consultado", "Checked")}: {reference.checkedAt}
        </p>
      </header>
      <aside className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-50 p-5 text-sm leading-6 text-amber-950 dark:bg-amber-950/25 dark:text-amber-100">
        <ShieldAlert className="mt-1 size-5 shrink-0" aria-hidden />
        <p>{reference.boundary[lang]}</p>
      </aside>
      <div className="space-y-3">
        {reference.checks.map((check, index) => (
          <details
            key={check.id}
            className="group rounded-xl border bg-card text-card-foreground"
            open={index === 0}
          >
            <summary className="flex cursor-pointer list-none items-start gap-4 p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
                <Leaf className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-base">{check.title[lang]}</strong>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {copy(
                    "Critério · evidência a pedir · limites de aplicação",
                    "Criterion · evidence to request · applicability limits"
                  )}
                </span>
              </span>
              <span
                className="text-xl text-muted-foreground group-open:rotate-45"
                aria-hidden
              >
                +
              </span>
            </summary>
            <div className="space-y-5 border-t p-5 sm:pl-[4.5rem]">
              <p className="text-sm leading-7">{check.intent[lang]}</p>
              <div>
                <h3 className="mb-3 text-sm font-semibold">
                  {copy(
                    "O que pedir ao fornecedor",
                    "What to request from the supplier"
                  )}
                </h3>
                <ul className="space-y-3">
                  {check.evidence.map((item, itemIndex) => (
                    <li
                      key={itemIndex}
                      className="flex items-start gap-3 text-sm leading-6 text-muted-foreground"
                    >
                      <FileCheck2
                        className="mt-1 size-4 shrink-0"
                        aria-hidden
                      />
                      <span>{item[lang]}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="rounded-lg bg-muted p-4 text-sm leading-6 text-muted-foreground">
                {check.boundary[lang]}
              </p>
              <a
                href={check.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium underline underline-offset-4"
              >
                {copy(
                  "Ler a posição original da Amazon",
                  "Read Amazon's original position"
                )}
                <ExternalLink className="size-4" aria-hidden />
              </a>
            </div>
          </details>
        ))}
      </div>
      <p className="text-sm leading-7 text-muted-foreground">
        {copy(
          "As fichas e EPD dos produtos concretos continuam a ser registadas no LEED de cada edifício. Não há uma conclusão de conformidade sem a ficha do produto, a meta aprovada e a revisão do âmbito de cálculo.",
          "Specific product datasheets and EPDs remain recorded in each building's LEED workspace. No compliance conclusion can be drawn without the product sheet, approved target and calculation-scope review."
        )}
      </p>
    </section>
  );
}
