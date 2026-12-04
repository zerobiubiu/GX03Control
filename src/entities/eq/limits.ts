import { clamp } from "@/shared/lib";

export const GAIN_MIN = -12;
export const GAIN_MAX = 12;
export const FREQ_MIN = 20;
export const FREQ_MAX = 20000;
export const Q_MIN = 0.3;
export const Q_MAX = 10;

export function clampGain(value: number): number {
  return clamp(value, GAIN_MIN, GAIN_MAX);
}

export function normalizeFrequency(value: number): number {
  return Math.round(clamp(value, FREQ_MIN, FREQ_MAX));
}

export function normalizeQ(value: number): number {
  return clamp(Math.round(value * 10) / 10, Q_MIN, Q_MAX);
}

/** 总增益只取整到 0.1，范围由滑块 min/max（GAIN_MIN/MAX）约束。 */
export function normalizeGlobalGain(value: number): number {
  return Math.round(value * 10) / 10;
}
