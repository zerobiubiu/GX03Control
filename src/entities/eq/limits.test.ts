import { describe, expect, test } from "bun:test";
import { clampGain, normalizeFrequency, normalizeGlobalGain, normalizeQ } from "./limits";

describe("EQ 限值", () => {
  test("增益夹取 ±12", () => {
    expect(clampGain(15)).toBe(12);
    expect(clampGain(-15)).toBe(-12);
    expect(clampGain(3.5)).toBe(3.5);
  });

  test("频率取整并夹取 20–20000", () => {
    expect(normalizeFrequency(440.6)).toBe(441);
    expect(normalizeFrequency(10)).toBe(20);
    expect(normalizeFrequency(30000)).toBe(20000);
  });

  test("Q 取整到 0.1 并夹取 0.3–10", () => {
    expect(normalizeQ(0.74)).toBe(0.7);
    expect(normalizeQ(0.1)).toBe(0.3);
    expect(normalizeQ(20)).toBe(10);
  });

  test("总增益只取整到 0.1", () => {
    expect(normalizeGlobalGain(1.26)).toBe(1.3);
    expect(normalizeGlobalGain(-1.26)).toBe(-1.3);
  });
});
