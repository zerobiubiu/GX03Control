import { Badge, Box, Card, Group, Progress, SimpleGrid, Stack, Table, Text, ThemeIcon } from "@mantine/core";
import { connectionInfo, type ConnectionKey } from "@/entities/device";
import { useDeviceStatus } from "@/services/device-status";
import { InlineNotice, Icon, SectionCard, type IconName } from "@/shared/ui";

const HERO_COLOR: Record<ConnectionKey, string> = {
  connected: "brand",
  "earbuds-offline": "yellow",
  "no-device": "red",
  pending: "gray",
};

const HERO_ICON: Record<ConnectionKey, IconName> = {
  connected: "device",
  "earbuds-offline": "battery",
  "no-device": "signal",
  pending: "device",
};

function BatteryTile({ label, value }: { label: string; value: number }) {
  const known = value > 0;
  const low = known && value <= 20;
  return (
    <Box className="stat-tile">
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text size="xs" c="dimmed">
          {label}
        </Text>
        <Icon name="battery" size={16} style={{ color: "var(--mantine-color-dark-2)" }} />
      </Group>
      <Group align="baseline" gap={4} mt="sm">
        {known ? (
          <>
            <Text fz={30} fw={600} lh={1}>
              {value}
            </Text>
            <Text size="sm" c="dimmed">
              %
            </Text>
          </>
        ) : (
          <Text size="sm" c="dimmed">
            未读取
          </Text>
        )}
      </Group>
      {known ? (
        <Progress
          value={value}
          color={low ? "yellow" : "brand"}
          size={6}
          radius="xl"
          mt="md"
          aria-label={`${label}电量`}
        />
      ) : null}
      {known ? (
        <Text size="xs" mt={8} c={low ? "yellow.4" : "dimmed"}>
          {low ? "电量偏低" : "电量正常"}
        </Text>
      ) : null}
    </Box>
  );
}

export function DevicePage() {
  const status = useDeviceStatus();
  const info = connectionInfo(status);
  const hidPresent = status?.hidPresent ?? false;

  const batteries: Array<[string, number]> = [
    ["左耳", status?.batteryLeft ?? 0],
    ["右耳", status?.batteryRight ?? 0],
    ["充电盒", status?.batteryCase ?? 0],
  ];

  return (
    <Stack gap="lg">
      <Card
        style={{
          background:
            "radial-gradient(120% 180% at 100% 0%, rgba(22, 224, 196, 0.1), transparent 56%), var(--mantine-color-dark-6)",
        }}
      >
        <Stack gap="md">
          <Group gap="lg" align="flex-start" wrap="nowrap">
            <ThemeIcon size={52} radius="xl" variant="light" color={HERO_COLOR[info.key]}>
              <Icon name={HERO_ICON[info.key]} size={26} />
            </ThemeIcon>
            <Box>
              <Text component="h2" fz={24} fw={600} lh={1.3}>
                {info.headline}
              </Text>
              <Text size="sm" c="dimmed" mt={6} maw={600} lh={1.6}>
                {info.detail}
              </Text>
            </Box>
          </Group>
          <Group gap="xs">
            <Badge
              variant="light"
              color={hidPresent ? "brand" : "gray"}
              leftSection={<Icon name="signal" size={12} />}
            >
              {hidPresent ? "接收器在线" : "接收器离线"}
            </Badge>
            <Badge variant="light" color="gray" leftSection={<Icon name="device" size={12} />}>
              2.4G
            </Badge>
            {status?.mac ? (
              <Badge variant="light" color="gray">
                MAC {status.mac}
              </Badge>
            ) : null}
          </Group>
        </Stack>
      </Card>

      <SectionCard title="耳机电量" description="电量来自设备状态帧，每 1 秒刷新；未读取表示尚未收到数据。">
        <SimpleGrid cols={3} spacing="md">
          {batteries.map(([label, value]) => (
            <BatteryTile key={label} label={label} value={value} />
          ))}
        </SimpleGrid>
      </SectionCard>

      <SectionCard title="设备信息" description="连接接口与原始状态帧，用于排查连接或协议问题。">
        <Table variant="vertical" withRowBorders={false} horizontalSpacing="md" verticalSpacing="xs">
          <Table.Tbody>
            <Table.Tr>
              <Table.Th w={130}>设备标识</Table.Th>
              <Table.Td>{status?.mac || "—"}</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Th>控制接口</Table.Th>
              <Table.Td>MI_04 Col03 · 64 字节 HID 报告</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Th>音频通道</Table.Th>
              <Table.Td>Windows USB Audio（无需厂商驱动）</Table.Td>
            </Table.Tr>
            <Table.Tr>
              <Table.Th>音量控制</Table.Th>
              <Table.Td>Windows 音频端点音量（非 HID）</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>

        <Box mt="md">
          <Text size="xs" c="dimmed" mb={6}>
            原始状态帧
          </Text>
          {status?.rawInfo ? (
            <Box className="raw-frame">{status.rawInfo}</Box>
          ) : (
            <Text size="xs" c="dimmed">
              尚未收到状态帧。
            </Text>
          )}
        </Box>

        {status?.error ? (
          <Box mt="md">
            <InlineNotice tone="warning">{status.error}</InlineNotice>
          </Box>
        ) : null}
      </SectionCard>
    </Stack>
  );
}