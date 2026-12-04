import { useState } from "react";
import {
  Badge,
  Box,
  Button,
  Card,
  Divider,
  Flex,
  Group,
  NavLink,
  ScrollArea,
  SegmentedControl,
  SimpleGrid,
  Slider,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { CATEGORIES, frequencyToT, GAIN_MAX, GAIN_MIN, Q_MAX, Q_MIN, tToFrequency } from "@/entities/eq";
import { useDeviceStatus } from "@/services/device-status";
import { useEqConfig } from "@/services/eq-config";
import { EmptyState, Icon, InlineNotice } from "@/shared/ui";
import { EqChart } from "./EqChart";

function frequencyLabel(value: number): string {
  return value >= 1000 ? `${Math.round(value / 1000)}k` : String(Math.round(value));
}

export function EqEditor() {
  const status = useDeviceStatus();
  const connected = status?.connected ?? false;
  const cfg = useEqConfig();
  const [selectedBand, setSelectedBand] = useState(0);
  const [query, setQuery] = useState("");

  const band = cfg.bands[selectedBand] ?? cfg.bands[0];
  const variant = cfg.variants[cfg.variantIndex];
  const selectionTitle =
    variant && variant.name !== cfg.presetName && cfg.variants.length > 1
      ? `${cfg.presetName} · ${variant.name}`
      : cfg.presetName;
  const frequencySlider = frequencyToT(band.frequency) * 1000;

  const keyword = query.trim().toLowerCase();
  const visiblePresets = keyword
    ? cfg.category.presets.filter(
        (preset) => preset.nameZh.toLowerCase().includes(keyword) || preset.nameEn.toLowerCase().includes(keyword),
      )
    : cfg.category.presets;

  const fallbackHint = !connected
    ? "耳机未连接：参数会保存在本地，连接后可下发。"
    : !cfg.eqEnabled
      ? "EQ 已关闭：打开开关会自动下发当前参数。"
      : null;
  const showOutcome = cfg.messageTone === "success" || cfg.messageTone === "error";
  const showMessage = showOutcome || cfg.busy;
  const notice = showMessage ? cfg.message : (fallbackHint ?? (cfg.message === "就绪" ? "" : cfg.message));
  const noticeTone = showMessage ? cfg.messageTone : fallbackHint ? "warning" : cfg.messageTone;

  return (
    <Flex gap="lg" align="stretch">
      <Card
        w={{ base: 260, md: 300 }}
        miw={{ base: 260, md: 300 }}
        style={{ display: "flex", flexDirection: "column" }}
        p="md"
      >
        <Stack gap="sm" style={{ flex: 1, minHeight: 0 }}>
          <Group justify="space-between" align="center" wrap="nowrap">
            <Box>
              <Text component="h2" fz={15} fw={600} lh={1.4}>
                预设
              </Text>
              <Text size="xs" c="dimmed">
                选择分类与预设
              </Text>
            </Box>
            <Group gap={8} wrap="nowrap">
              <Text size="xs" c="dimmed">
                EQ
              </Text>
              <Switch
                checked={cfg.eqEnabled}
                disabled={!connected || cfg.busy}
                aria-label="均衡器开关"
                onChange={(event) => cfg.toggleEq(event.currentTarget.checked)}
              />
            </Group>
          </Group>

          <SegmentedControl
            fullWidth
            aria-label="预设分类"
            value={cfg.categoryName}
            data={CATEGORIES.map((item) => item.name)}
            onChange={(name) => {
              setQuery("");
              cfg.selectCategory(name);
            }}
          />

          <TextInput
            placeholder="搜索预设"
            aria-label="搜索预设"
            value={query}
            leftSection={<Icon name="search" size={15} />}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />

          <ScrollArea style={{ flex: 1, minHeight: 120 }} mah={320} type="auto" offsetScrollbars>
            {visiblePresets.length === 0 ? (
              <EmptyState
                icon="search"
                title="没有匹配的预设"
                description={`没有名称包含“${query.trim()}”的预设。`}
                action={
                  <Button variant="subtle" size="compact-xs" onClick={() => setQuery("")}>
                    清除搜索
                  </Button>
                }
              />
            ) : (
              <Stack gap={2}>
                {visiblePresets.map((preset) => (
                  <NavLink
                    key={preset.nameZh}
                    component="button"
                    type="button"
                    label={preset.nameZh}
                    description={preset.nameEn}
                    active={preset.nameZh === cfg.presetName}
                    aria-pressed={preset.nameZh === cfg.presetName}
                    color="brand"
                    variant="light"
                    onClick={() => cfg.selectPreset(preset.nameZh)}
                  />
                ))}
              </Stack>
            )}
          </ScrollArea>

          <Divider />
          <Box>
            <Text size="xs" c="dimmed" mb={6}>
              预设变体
            </Text>
            <SegmentedControl
              fullWidth
              aria-label="预设变体"
              value={String(cfg.variantIndex)}
              data={cfg.variants.map((item, index) => ({ label: item.name, value: String(index) }))}
              onChange={(value) => cfg.selectVariant(Number(value))}
            />
          </Box>

          <Text size="11px" c="dimmed" lh={1.5}>
            参数自动保存到本地；点击应用后写入耳机。
          </Text>
        </Stack>
      </Card>

      <Card style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <Stack gap="md" style={{ flex: 1, minHeight: 0 }}>
          <Group justify="space-between" align="flex-start" gap="md" wrap="nowrap">
            <Box>
              <Text component="h2" fz={15} fw={600} lh={1.4}>
                频率响应
              </Text>
              <Text size="xs" c="dimmed">
                {selectionTitle}
              </Text>
            </Box>
            <Badge variant="light" color={cfg.eqEnabled ? "brand" : "gray"}>
              {cfg.eqEnabled ? "EQ 已启用" : "EQ 已关闭"}
            </Badge>
          </Group>

          <EqChart bands={cfg.bands} selected={selectedBand} onSelect={setSelectedBand} onGainChange={cfg.changeGain} />

          <Box>
            <Group justify="space-between" align="center" mb={6}>
              <Text size="xs" c="dimmed">
                频点
              </Text>
              <Text size="11px" c="dimmed">
                点击选择频点；拖动曲线节点可调整增益
              </Text>
            </Group>
            <SegmentedControl
              fullWidth
              aria-label="频点选择"
              value={String(selectedBand)}
              data={cfg.bands.map((item, index) => ({
                label: frequencyLabel(item.frequency),
                value: String(index),
              }))}
              onChange={(value) => setSelectedBand(Number(value))}
            />
          </Box>

          <SimpleGrid cols={3} spacing="lg">
            <Box>
              <Group justify="space-between" align="baseline" mb={6}>
                <Text size="xs" c="dimmed">
                  频率
                </Text>
                <Text size="sm" fw={600} ff="monospace">
                  {Math.round(band.frequency)} Hz
                </Text>
              </Group>
              <Slider
                min={0}
                max={1000}
                step={1}
                value={frequencySlider}
                label={(value) => `${Math.round(tToFrequency(value / 1000))} Hz`}
                onChange={(value) => cfg.changeFrequency(selectedBand, tToFrequency(value / 1000))}
                thumbLabel="频点频率"
                thumbValueText={(value) => `${Math.round(tToFrequency(value / 1000))} Hz`}
              />
            </Box>
            <Box>
              <Group justify="space-between" align="baseline" mb={6}>
                <Text size="xs" c="dimmed">
                  增益
                </Text>
                <Text size="sm" fw={600} ff="monospace">
                  {band.gain.toFixed(1)} dB
                </Text>
              </Group>
              <Slider
                min={GAIN_MIN}
                max={GAIN_MAX}
                step={0.5}
                value={band.gain}
                label={(value) => `${value.toFixed(1)} dB`}
                onChange={(value) => cfg.changeGain(selectedBand, value)}
                thumbLabel="频点增益"
                thumbValueText={(value) => `${value.toFixed(1)} dB`}
              />
            </Box>
            <Box>
              <Group justify="space-between" align="baseline" mb={6}>
                <Text size="xs" c="dimmed">
                  Q 值
                </Text>
                <Text size="sm" fw={600} ff="monospace">
                  {band.q.toFixed(1)}
                </Text>
              </Group>
              <Slider
                min={Q_MIN}
                max={Q_MAX}
                step={0.1}
                value={band.q}
                label={(value) => value.toFixed(1)}
                onChange={(value) => cfg.changeQ(selectedBand, value)}
                thumbLabel="频点 Q 值"
                thumbValueText={(value) => value.toFixed(1)}
              />
            </Box>
          </SimpleGrid>

          <Box>
            <InlineNotice tone={noticeTone}>{notice}</InlineNotice>
            <Divider my="md" />
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md" verticalSpacing="sm">
              <Box>
                <Group justify="space-between" align="baseline" mb={6}>
                  <Text size="xs" c="dimmed">
                    总增益
                  </Text>
                  <Text size="sm" fw={600} ff="monospace">
                    {cfg.globalGain.toFixed(1)} dB
                  </Text>
                </Group>
                <Slider
                  min={GAIN_MIN}
                  max={GAIN_MAX}
                  step={0.1}
                  value={cfg.globalGain}
                  label={(value) => `${value.toFixed(1)} dB`}
                  onChange={cfg.changeGlobalGain}
                  thumbLabel="总增益"
                  thumbValueText={(value) => `${value.toFixed(1)} dB`}
                />
              </Box>
              <Group gap="sm" wrap="nowrap" justify="flex-end" align="flex-end">
                <Button variant="default" leftSection={<Icon name="reset" size={16} />} onClick={cfg.reset}>
                  重置
                </Button>
                <Button
                  className="apply-btn"
                  leftSection={<Icon name="upload" size={16} />}
                  onClick={cfg.apply}
                  disabled={!connected || !cfg.eqEnabled || cfg.busy}
                  loading={cfg.busy}
                >
                  应用到耳机
                </Button>
              </Group>
            </SimpleGrid>
          </Box>
        </Stack>
      </Card>
    </Flex>
  );
}