import { clamp } from "@/shared/lib";
import { FREQ_MAX, FREQ_MIN } from "./limits";
import type { Band } from "./types";

const FS = 48000;
export const MAX_DB = 14;
/** 20Hz → 20kHz 的对数映射跨度（三个十倍频程）。 */
const LOG_SPAN = 1000;

/** RBJ peaking EQ 的单段幅度响应（dB）。 */
export function bandDb(band: Band, frequency: number): number {
  const f0 = Math.max(band.frequency, 10);
  const q = Math.max(band.q, 0.1);
  const w0 = (2 * Math.PI * f0) / FS;
  const alpha = Math.sin(w0) / (2 * q);
  const a = Math.pow(10, band.gain / 40);
  const b0 = 1 + alpha * a;
  const b1 = -2 * Math.cos(w0);
  const b2 = 1 - alpha * a;
  const a0 = 1 + alpha / a;
  const a1 = -2 * Math.cos(w0);
  const a2 = 1 - alpha / a;

  const w = (2 * Math.PI * frequency) / FS;
  const c1 = Math.cos(w);
  const s1 = -Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = -Math.sin(2 * w);

  const numRe = b0 + b1 * c1 + b2 * c2;
  const numIm = b1 * s1 + b2 * s2;
  const denRe = a0 + a1 * c1 + a2 * c2;
  const denIm = a1 * s1 + a2 * s2;
  const num = numRe * numRe + numIm * numIm;
  const den = denRe * denRe + denIm * denIm;
  return 10 * Math.log10(Math.max(num, 1e-12) / Math.max(den, 1e-12));
}

export function totalDb(bands: Band[], frequency: number): number {
  let total = 0;
  for (const band of bands) {
    total += bandDb(band, frequency);
  }
  return Math.max(-MAX_DB, Math.min(MAX_DB, total));
}

/** 频率 → 对数轴位置 t ∈ [0,1]（越界先夹取）。 */
export function frequencyToT(frequency: number): number {
  return Math.log(clamp(frequency, FREQ_MIN, FREQ_MAX) / FREQ_MIN) / Math.log(LOG_SPAN);
}

/** 对数轴位置 t → 频率（Hz）。 */
export function tToFrequency(t: number): number {
  return FREQ_MIN * Math.pow(LOG_SPAN, t);
}
