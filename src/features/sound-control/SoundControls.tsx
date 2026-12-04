import { Badge, Box, Button, Card, Group, SimpleGrid, Slider, Stack, Text, ThemeIcon } from "@mantine/core";
import { useDeviceStatus } from "@/services/device-status";
import { Icon, InlineNotice, type IconName } from "@/shared/ui";
import { useVolumeControl } from "./useVolumeControl";

interface ChannelCardProps {
  title: string;
  subtitle: string;
  icon: IconName;
  value: number;
  muted: boolean;
  available: boolean;
  pending: boolean;
  onVolume: (value: number) => void;
  onMute: () => void;
}

function ChannelCard({
  title,
  subtitle,
  icon,
  value,
  muted,
  available,
  pending,
  onVolume,
  onMute,
}: ChannelCardProps) {
  return (
    <Card>
      <Group justify="space-between" align="flex-start" gap="sm" wrap="nowrap">
        <Group gap="sm" wrap="nowrap">
          <ThemeIcon size={38} radius="xl" variant="light" color="brand">
            <Icon name={icon} size={19} />
          </ThemeIcon>
          <Box>
            <Text fw={600} fz={14}>
              {title}
            </Text>
            <Text size="xs" c="dimmed">
              {subtitle}
            </Text>
          </Box>
        </Group>
        {!available ? (
          <Badge variant="light" color="gray">
            不可用
          </Badge>
        ) : muted ? (
          <Badge variant="light" color="yellow" leftSection={<Icon name="volume-off" size={12} />}>
            已静音
          </Badge>
        ) : null}
      </Group>

      <Group align="baseline" gap={4} mt="lg">
        <Text fz={36} fw={600} lh={1}>
          {available ? Math.round(value) : "—"}
        </Text>
        {available ? (
          <Text size="sm" c="dimmed">
            %
          </Text>
        ) : null}
      </Group>

      <Slider
        mt="md"
        min={0}
        max={100}
        step={1}
        size="md"
        value={available ? value : 0}
        disabled={!available}
        label={(next) => `${next}%`}
        onChange={onVolume}
        thumbLabel={`${title}音量`}
        thumbValueText={(next) => `${next}%`}
      />

      <Group justify="space-between" align="center" mt="md" gap="sm">
        <Button
          variant={muted ? "light" : "default"}
          color={muted ? "yellow" : undefined}
          disabled={!available}
          leftSection={<Icon name={muted ? "volume" : "volume-off"} size={16} />}
          onClick={onMute}
        >
          {muted ? "取消静音" : "静音"}
        </Button>
        <Text size="xs" c="dimmed">
          {pending ? "正在读取音频端点…" : available ? "由 Windows 控制" : "未检测到此通道"}
        </Text>
      </Group>
    </Card>
  );
}

export function SoundControls() {
  const status = useDeviceStatus();
  const {
    renderVolume,
    captureVolume,
    renderMuted,
    captureMuted,
    hasRender,
    hasCapture,
    onVolume,
    onMute,
  } = useVolumeControl(status);

  const pending = status === null;
  const anyAvailable = hasRender || hasCapture;

  return (
    <Stack gap="lg">
      {!pending && !anyAvailable ? (
        <InlineNotice tone="warning">
          未检测到可控制的音频端点。请确认耳机已连接，并在 Windows 中启用对应的 USB Audio 设备。
        </InlineNotice>
      ) : null}

      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
        <ChannelCard
          title="扬声器音量"
          subtitle="Windows 音频输出端点"
          icon="volume"
          value={renderVolume}
          muted={renderMuted}
          available={hasRender}
          pending={pending}
          onVolume={(next) => onVolume("render", next)}
          onMute={() => onMute("render")}
        />
        <ChannelCard
          title="麦克风音量"
          subtitle="Windows 音频输入端点"
          icon="microphone"
          value={captureVolume}
          muted={captureMuted}
          available={hasCapture}
          pending={pending}
          onVolume={(next) => onVolume("capture", next)}
          onMute={() => onMute("capture")}
        />
      </SimpleGrid>

      <Group gap={8} wrap="nowrap" align="flex-start">
        <Icon name="info" size={15} style={{ flex: "0 0 auto", marginTop: 2, color: "var(--mantine-color-dark-2)" }} />
        <Text size="xs" c="dimmed" lh={1.6}>
          音量与静音由 Windows 音频端点控制，不经过 HID；耳机未连接时也可以调整。
        </Text>
      </Group>
    </Stack>
  );
}