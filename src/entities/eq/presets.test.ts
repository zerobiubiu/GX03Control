import { describe, expect, test } from "bun:test";
import {
  BAND_COUNT,
  bandsForVariant,
  CATEGORIES,
  DEFAULT_FREQUENCIES,
  defaultBands,
  findCategory,
  findPreset,
  flatBands,
} from "./presets";

describe("官方预设", () => {
  test("三个分类：游戏/音乐/电影", () => {
    expect(CATEGORIES.map((c) => c.name)).toEqual(["游戏", "音乐", "电影"]);
    for (const category of CATEGORIES) {
      expect(category.presets.length).toBeGreaterThan(0);
    }
  });

  test("默认 10 段平直", () => {
    const bands = defaultBands();
    expect(bands).toHaveLength(BAND_COUNT);
    expect(bands.map((b) => b.frequency)).toEqual(DEFAULT_FREQUENCIES);
    expect(bands.every((b) => b.gain === 0)).toBe(true);
  });

  test("未知分类/预设回退首项", () => {
    expect(findCategory("不存在")).toBe(CATEGORIES[0]);
    expect(findPreset(CATEGORIES[0], "不存在")).toBe(CATEGORIES[0].presets[0]);
  });

  test("变体应用：增益覆盖、频点回退", () => {
    const variant = { name: "v", gains: [1, 2, 3], globalGain: 0 };
    const bands = bandsForVariant(defaultBands(), variant);
    expect(bands[0].gain).toBe(1);
    expect(bands[3].gain).toBe(0);
    expect(bands[0].frequency).toBe(DEFAULT_FREQUENCIES[0]);
  });

  test("平直曲线保留频点、增益归零", () => {
    const bands = defaultBands().map((b) => ({ ...b, gain: 5 }));
    const flat = flatBands(bands);
    expect(flat.every((b) => b.gain === 0)).toBe(true);
    expect(flat.map((b) => b.frequency)).toEqual(bands.map((b) => b.frequency));
  });
});
