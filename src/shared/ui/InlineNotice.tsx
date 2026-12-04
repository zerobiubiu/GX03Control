import type { ReactNode } from "react";
import { Group, Text } from "@mantine/core";
import { Icon, type IconName } from "./Icon";

export type NoticeTone = "info" | "success" | "warning" | "error";

const TONE_ICON: Record<NoticeTone, IconName> = {
  info: "info",
  success: "check",
  warning: "alert",
  error: "alert",
};

export interface InlineNoticeProps {
  tone?: NoticeTone;
  children?: ReactNode;
}

/** 行内状态提示：默认作为 live region，读屏可获知操作结果。 */
export function InlineNotice({ tone = "info", children }: InlineNoticeProps) {
  if (!children) {
    return null;
  }
  return (
    <Group
      className="inline-notice"
      data-tone={tone}
      gap={8}
      wrap="nowrap"
      align="flex-start"
      role={tone === "error" ? "alert" : "status"}
      aria-live={tone === "error" ? "assertive" : "polite"}
    >
      <Icon name={TONE_ICON[tone]} size={16} />
      <Text size="sm" lh={1.5}>
        {children}
      </Text>
    </Group>
  );
}