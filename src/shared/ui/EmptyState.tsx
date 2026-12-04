import type { ReactNode } from "react";
import { Box, Stack, Text, ThemeIcon } from "@mantine/core";
import { Icon, type IconName } from "./Icon";

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}

/** 空状态：说明这里是什么、为什么为空、下一步能做什么。 */
export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <Stack align="center" gap={6} py={32} px="md">
      <ThemeIcon size={44} radius="xl" variant="light" color="gray">
        <Icon name={icon} size={22} />
      </ThemeIcon>
      <Text fw={600} size="sm" mt={4}>
        {title}
      </Text>
      {description ? (
        <Text size="xs" c="dimmed" ta="center" maw={380} lh={1.6}>
          {description}
        </Text>
      ) : null}
      {action ? <Box mt={6}>{action}</Box> : null}
    </Stack>
  );
}