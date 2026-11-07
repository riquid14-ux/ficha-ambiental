import type { StandardWorkspace } from "../shared/standards-types";

/** Corporate recommendation is metadata, never a confirmed assessment or plan. */
export type CorporateStandardRecommendation = {
  standardId: string;
  recommended: boolean;
};
export type CorporateStandardsWorkspace = StandardWorkspace & {
  recommendations?: CorporateStandardRecommendation[];
};
