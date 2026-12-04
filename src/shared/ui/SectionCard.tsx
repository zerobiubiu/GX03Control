import type { CSSProperties, ReactNode } from "react";
import { Card, Group, Stack, Text } from "@mantine/core";

export interface SectionCardProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

/** 统一的区块卡片：标题、说明、操作与内容使用同一节奏。 */
export function SectionCard({ title, description, actions, children, className, style }: SectionCardProps) {
  return (
    <Card className={className} style={style}>
      <Group justify="space-between" align="flex-start" gap="md" wrap="nowrap" mb="md">
        <Stack gap={2} style={{ minWidth: 0 }}>
          <Text component="h2" fz={15} fw={600} lh={1.4}>
            {title}
          </Text>
          {description ? (
            <Text size="xs" c="dimmed" lh={1.5}>
              {description}
            </Text>
          ) : null}
        </Stack>
        {actions ? (
          <Group gap="xs" wrap="nowrap" style={{ flex: "0 0 auto" }}>
            {actions}
          </Group>
        ) : null}
      </Group>
      {children}
    </Card>
  );
}