import { Badge, Box, Card, Group, SimpleGrid, Stack, Text } from "@mantine/core";
import { InlineNotice, Logo, SectionCard } from "@/shared/ui";

function InfoTile({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <Box className="stat-tile">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm" mt={4} fw={500} lh={1.5} ff={mono ? "monospace" : undefined} style={{ wordBreak: "break-all" }}>
        {value}
      </Text>
    </Box>
  );
}

export function AboutPage() {
  return (
    <Stack gap="lg">
      <Card>
        <Group gap="lg" align="flex-start" wrap="nowrap">
          <Logo size={64} />
          <Box>
            <Group gap="sm" align="center">
              <Text component="h2" fz={20} fw={600} lh={1.3}>
                GX03 控制中心
              </Text>
              <Badge variant="light" color="brand">
                v{__APP_VERSION__}
              </Badge>
            </Group>
            <Text size="sm" c="dimmed" mt={6} lh={1.6} maw={620}>
              独立实现的 HECATE GX03 Ultra 桌面控制程序，不依赖官方 HECATE 软件。设备控制走厂商 HID
              接口，音量与静音走 Windows 音频端点。
            </Text>
          </Box>
        </Group>
      </Card>

      <SectionCard title="技术信息" description="用于确认连接方式、协议与配置位置。">
        <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
          <InfoTile label="设备标识" value="VID 35BB · PID A217" mono />
          <InfoTile label="控制接口" value="MI_04 Col03 · 64 字节 HID 报告" />
          <InfoTile label="音频通道" value="Windows USB Audio（CoreAudio）" />
          <InfoTile label="协议帧" value="D0 35 BB 固定头 · 状态 00 成功 / 01 被拒" mono />
          <InfoTile label="技术栈" value="Tauri 2 · React 19 · Mantine 9 · 纯 Win32 HID" />
          <InfoTile label="配置目录" value={"%AppData%\\GX03Control\\config.json"} mono />
        </SimpleGrid>
      </SectionCard>

      <InlineNotice tone="info">
        同时运行官方 HECATE 软件时，两边都可以读写设备；若出现状态不同步，关闭其中一个即可。
      </InlineNotice>
    </Stack>
  );
}