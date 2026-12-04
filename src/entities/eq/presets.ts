import raw from "./preseteq.json";
import { clampGain } from "./limits";
import type { Band, Preset, PresetCategory, PresetVariant } from "./types";

interface RawPreset {
  name_zh?: string;
  name_en?: string;
  eqs?: number[][];
  frequency?: number[][];
  q?: number[][];
  globalGain?: number[];
  eq_name_zh?: string[];
}

export const DEFAULT_FREQUENCIES = [32, 87, 158, 301, 541, 1001, 1851, 3431, 6351, 11761];
export const DEFAULT_Q = 0.7;
export const BAND_COUNT = 10;

const sections = [
  ["eq_game", "游戏"],
  ["eq_music", "音乐"],
  ["eq_movie", "电影"],
] as const;

const render = raw.render;

function pickRow(rows: number[][] | undefined, index: number): number[] | undefined {
  if (!rows || rows.length === 0) {
    return undefined;
  }
  return rows[Math.min(index, rows.length - 1)];
}

function buildVariant(preset: RawPreset, gains: number[], index: number): PresetVariant {
  const frequencies = pickRow(preset.frequency, index);
  const qs = pickRow(preset.q, index);
  const script = preset.eq_name_zh?.[index];
  return {
    name: script && script.trim().length > 0 ? script : (preset.name_zh ?? ""),
    gains: Array.from({ length: BAND_COUNT }, (_, i) => gains[i] ?? 0).map(clampGain),
    frequencies: frequencies?.slice(0, BAND_COUNT),
    qs: qs?.slice(0, BAND_COUNT),
    globalGain: preset.globalGain?.[Math.min(index, Math.max(0, (preset.globalGain?.length ?? 1) - 1))] ?? 0,
  };
}

function buildPreset(preset: RawPreset): Preset {
  const rows = preset.eqs && preset.eqs.length > 0 ? preset.eqs : [new Array(BAND_COUNT).fill(0)];
  return {
    nameZh: preset.name_zh ?? "",
    nameEn: preset.name_en ?? "",
    variants: rows.map((row, index) => buildVariant(preset, row, index)),
  };
}

export const CATEGORIES: PresetCategory[] = sections.map(([key, name]) => {
  const rows: RawPreset[] = render[key] ?? [];
  return { name, presets: rows.map(buildPreset) };
});

export function defaultBands(): Band[] {
  return DEFAULT_FREQUENCIES.map((frequency) => ({ frequency, gain: 0, q: DEFAULT_Q }));
}

export function bandsForVariant(previous: Band[], variant: PresetVariant): Band[] {
  return Array.from({ length: BAND_COUNT }, (_, i) => ({
    frequency: variant.frequencies?.[i] ?? previous[i]?.frequency ?? DEFAULT_FREQUENCIES[i],
    gain: variant.gains[i] ?? 0,
    q: variant.qs?.[i] ?? DEFAULT_Q,
  }));
}

export function flatBands(previous: Band[]): Band[] {
  return previous.map((band) => ({ frequency: band.frequency, gain: 0, q: DEFAULT_Q }));
}

export function findCategory(name: string): PresetCategory {
  return CATEGORIES.find((category) => category.name === name) ?? CATEGORIES[0];
}

export function findPreset(category: PresetCategory, name: string): Preset {
  return category.presets.find((preset) => preset.nameZh === name) ?? category.presets[0];
}
