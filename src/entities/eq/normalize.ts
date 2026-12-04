import type { Band, SavedConfig } from "./types";

function normalizeBand(value: unknown): Band | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }
  const frequency =
    "frequency" in value && typeof value.frequency === "number"
      ? value.frequency
      : "Frequency" in value && typeof value.Frequency === "number"
        ? value.Frequency
        : null;
  const gain =
    "gain" in value && typeof value.gain === "number"
      ? value.gain
      : "Gain" in value && typeof value.Gain === "number"
        ? value.Gain
        : null;
  const q =
    "q" in value && typeof value.q === "number"
      ? value.q
      : "Q" in value && typeof value.Q === "number"
        ? value.Q
        : null;
  if (frequency === null || gain === null || q === null) {
    return null;
  }
  return { frequency, gain, q };
}

/** 兼容 camelCase 与旧 WPF 版 PascalCase 配置。 */
export function normalizeConfig(value: unknown): SavedConfig | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const eqEnabled =
    "eqEnabled" in value && typeof value.eqEnabled === "boolean"
      ? value.eqEnabled
      : "EqEnabled" in value && typeof value.EqEnabled === "boolean"
        ? value.EqEnabled
        : null;
  const category =
    "category" in value && typeof value.category === "string"
      ? value.category
      : "Category" in value && typeof value.Category === "string"
        ? value.Category
        : null;
  const preset =
    "preset" in value && typeof value.preset === "string"
      ? value.preset
      : "Preset" in value && typeof value.Preset === "string"
        ? value.Preset
        : null;
  const variant =
    "variant" in value && typeof value.variant === "number"
      ? Math.trunc(value.variant)
      : "Variant" in value && typeof value.Variant === "number"
        ? Math.trunc(value.Variant)
        : 0;
  const globalGain =
    "globalGain" in value && typeof value.globalGain === "number"
      ? value.globalGain
      : "GlobalGain" in value && typeof value.GlobalGain === "number"
        ? value.GlobalGain
        : null;
  const rawBands =
    "bands" in value && Array.isArray(value.bands)
      ? value.bands
      : "Bands" in value && Array.isArray(value.Bands)
        ? value.Bands
        : null;

  if (eqEnabled === null || category === null || preset === null || globalGain === null || rawBands === null) {
    return null;
  }

  const bands: Band[] = [];
  for (const item of rawBands) {
    const band = normalizeBand(item);
    if (band === null) {
      return null;
    }
    bands.push(band);
  }

  return { eqEnabled, category, preset, variant, globalGain, bands };
}
