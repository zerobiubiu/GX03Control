/** 时间戳 → 本地时间文本，非法值返回占位符。 */
export function formatTime(value: number): string {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return "—";
  }
}

/** 字节数 → MiB 文本。 */
export function sizeText(bytes: number): string {
  return bytes > 0 ? `${(bytes / 1024 / 1024).toFixed(2)} MiB` : "—";
}

/** 电量 → 百分比文本，0 视为未知。 */
export function batteryText(value: number): string {
  return value > 0 ? `${value}%` : "—";
}
