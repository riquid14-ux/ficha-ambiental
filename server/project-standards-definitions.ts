import { TRPCError } from "@trpc/server";
import {
  matrixDefinitionReviewInvalidation,
  type ProjectReferenceContent,
} from "../shared/project-standards-definitions";
import type {
  MatrixCell,
  MatrixConfig,
} from "../shared/project-standards-matrix";

export function applyProjectReferenceChange(
  current: { config: MatrixConfig; cells: Record<string, MatrixCell> },
  cellKey: string,
  language: "pt" | "en",
  content: ProjectReferenceContent | null
) {
  const definitions = { ...current.config.referenceDefinitions };
  const before = definitions[cellKey]?.[language] ?? null;
  const definition = { ...definitions[cellKey] };
  if (content === null) delete definition[language];
  else definition[language] = content;
  if (!definition.pt && !definition.en) delete definitions[cellKey];
  else definitions[cellKey] = definition;
  const cells = { ...current.cells };
  if (JSON.stringify(before) !== JSON.stringify(content) && cells[cellKey])
    cells[cellKey] = matrixDefinitionReviewInvalidation(cells[cellKey]);
  return {
    current: {
      config: { ...current.config, referenceDefinitions: definitions },
      cells,
    },
    before: { cellKey, language, content: before },
    after: { cellKey, language, content },
  };
}

/** Sources are metadata, never fetched. Reuse the application's established URL policy. */
export function validateProjectReferenceSources(
  content: ProjectReferenceContent,
  validateUrl: (url: string) => string
): ProjectReferenceContent {
  return {
    ...content,
    sources: content.sources.map(source => ({
      ...source,
      url: validateUrl(source.url),
    })),
  };
}

export function validateProjectDefinitionKeys(config: MatrixConfig) {
  if (Object.keys(config.referenceDefinitions || {}).length > 4000)
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "Demasiadas referências / Too many references.",
    });
  for (const key of Object.keys(config.referenceDefinitions || {})) {
    // Hidden keys remain stored; LEED always includes its certification and version.
    if (
      !/^[a-z0-9][a-z0-9_-]{0,79}:(?:[a-z0-9][a-z0-9_-]{0,79}|leed-[1-9][0-9]*:[^\x00-\x1f]{1,120})$/.test(
        key
      )
    )
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Referência de projeto inválida / Invalid project reference.",
      });
  }
}
