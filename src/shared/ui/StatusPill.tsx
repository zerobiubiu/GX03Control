export type StatusTone = "ok" | "warn" | "error" | "neutral" | "pending";

export interface StatusPillProps {
  tone: StatusTone;
  label: string;
  title?: string;
}

/** 全局状态胶囊：圆点 + 文字共同表达状态，不单独依赖颜色。 */
export function StatusPill({ tone, label, title }: StatusPillProps) {
  return (
    <span className="status-pill" data-tone={tone} title={title}>
      <span className="status-pill__dot" aria-hidden="true" />
      <span className="status-pill__label">{label}</span>
    </span>
  );
}