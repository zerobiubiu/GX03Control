import { describe, expect, test } from "bun:test";
import { defaultBands } from "./presets";
import { bandDb, frequencyToT, MAX_DB, totalDb, tToFrequency } from "./response";

describe("频率响应", () => {
  test("平直曲线任意频率 0dB", () => {
    expect(totalDb(defaultBands(), 1000)).toBeCloseTo(0, 6);
  });

  test("单段中心频率增益近似设定值", () => {
    expect(bandDb({ frequency: 1000, gain: 6, q: 1 }, 1000)).toBeCloseTo(6, 1);
  });

  test("总响应夹取 ±14dB", () => {
    const bands = Array.from({ length: 10 }, () => ({ frequency: 1000, gain: 12, q: 1 }));
    expect(totalDb(bands, 1000)).toBe(MAX_DB);
  });

  test("对数映射往返与越界夹取", () => {
    expect(frequencyToT(20)).toBeCloseTo(0, 9);
    expect(frequencyToT(20000)).toBeCloseTo(1, 9);
    expect(tToFrequency(frequencyToT(440))).toBeCloseTo(440, 6);
    expect(frequencyToT(5)).toBeCloseTo(0, 9);
  });
});
