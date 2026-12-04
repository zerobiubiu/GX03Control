import { describe, expect, test } from "bun:test";
import { normalizeConfig } from "./normalize";

const valid = {
  eqEnabled: true,
  category: "游戏",
  preset: "FPS",
  variant: 1,
  globalGain: -2.5,
  bands: [{ frequency: 32, gain: 3, q: 0.7 }],
};

describe("配置归一化", () => {
  test("camelCase 直通", () => {
    expect(normalizeConfig(valid)).toEqual(valid);
  });

  test("兼容旧 WPF PascalCase", () => {
    const legacy = {
      EqEnabled: false,
      Category: "音乐",
      Preset: "流行",
      Variant: 2.9,
      GlobalGain: 1,
      Bands: [{ Frequency: 100, Gain: -1, Q: 1 }],
    };
    expect(normalizeConfig(legacy)).toEqual({
      eqEnabled: false,
      category: "音乐",
      preset: "流行",
      variant: 2,
      globalGain: 1,
      bands: [{ frequency: 100, gain: -1, q: 1 }],
    });
  });

  test("缺关键字段返回 null", () => {
    expect(normalizeConfig({ ...valid, preset: undefined })).toBeNull();
    expect(normalizeConfig(null)).toBeNull();
    expect(normalizeConfig("x")).toBeNull();
  });

  test("非法 band 返回 null", () => {
    expect(normalizeConfig({ ...valid, bands: [{ frequency: 32 }] })).toBeNull();
  });

  test("variant 缺省为 0", () => {
    const { eqEnabled, category, preset, globalGain, bands } = valid;
    expect(normalizeConfig({ eqEnabled, category, preset, globalGain, bands })?.variant).toBe(0);
  });
});
