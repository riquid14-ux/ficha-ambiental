export const LEED_MATERIAL_VISUAL_KEYS = {
  concrete: "branding/leed-library/2026-11-08/concrete.png",
  steel: "branding/leed-library/2026-11-08/steel.png",
  facade: "branding/leed-library/2026-11-08/facade.png",
  lighting: "branding/leed-library/2026-11-08/lighting.png",
  faucet: "branding/leed-library/2026-11-08/faucet.png",
} as const;
const groups: Record<string, keyof typeof LEED_MATERIAL_VISUAL_KEYS> = {
  concrete: "concrete",
  "precast-concrete": "concrete",
  rebar: "steel",
  "structural-steel": "steel",
  "facade-panels": "facade",
  "interior-lighting": "lighting",
  lighting: "lighting",
  "handwash-faucet": "faucet",
  "kitchen-faucet": "faucet",
};
/** Illustrative library assets: never photos of the supplied or installed product. */
export function materialVisual(categoryId: string) {
  const group = groups[categoryId];
  return group
    ? {
        src: `/api/brand/media?key=${encodeURIComponent(LEED_MATERIAL_VISUAL_KEYS[group])}`,
        label: {
          pt: "Ilustração da categoria, não do produto instalado",
          en: "Category illustration, not the installed product",
        },
      }
    : null;
}
