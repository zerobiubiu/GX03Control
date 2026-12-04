import { useState } from "react";
import { Box, Button, Divider, Group, Modal, Radio, Select, SimpleGrid, Stack, Text } from "@mantine/core";
import {
  DEVICE_ACTIONS,
  DEVICE_MODE_SETTINGS,
  type DeviceAction,
  type DeviceModeSetting,
} from "@/entities/device";
import { deviceApi } from "@/platform";
import { Icon, InlineNotice, SectionCard, type NoticeTone } from "@/shared/ui";

/** 按 entities/device 设置目录渲染；新增已确认设置只需登记目录项。 */
export function DeviceSettingsCard() {
  const [values, setValues] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(DEVICE_MODE_SETTINGS.map((setting) => [setting.key, setting.defaultValue])),
  );
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<NoticeTone>("info");
  const [sending, setSending] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<DeviceAction | null>(null);

  const send = (setting: DeviceModeSetting, value: string) => {
    setValues((previous) => ({ ...previous, [setting.key]: value }));
    setSending(setting.key);
    setMessage(`正在下发${setting.label}…`);
    setMessageTone("info");
    void deviceApi
      .setDeviceMode(setting.cmd, Number(value))
      .then(() => {
        setMessage(setting.successText);
        setMessageTone("success");
      })
      .catch((error) => {
        const detail = String(error);
        setMessage(
          setting.key === "anc" && detail.includes("status=1")
            ? "请检查双耳是否佩戴成功后再切换降噪模式。"
            : `${setting.failurePrefix}${detail}`,
        );
        setMessageTone("error");
      })
      .finally(() => setSending(null));
  };

  const confirmDeviceAction = () => {
    if (!confirmAction) {
      return;
    }
    const action = confirmAction;
    setConfirmAction(null);
    void deviceApi
      .setDeviceAction(action.cmd, action.value)
      .then(() => {
        setMessage(`${action.confirmTitle}已下发。`);
        setMessageTone("success");
      })
      .catch((error) => {
        setMessage(`${action.confirmTitle}失败：${String(error)}`);
        setMessageTone("error");
      });
  };

  return (
    <SectionCard title="设备设置" description="这些选项直接写入耳机，更改后立即生效。">
      <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
        {DEVICE_MODE_SETTINGS.map((setting) => (
          <Box key={setting.key} style={{ gridColumn: setting.span === "full" ? "1 / -1" : undefined }}>
            {setting.control === "radio" ? (
              <Radio.Group
                label={setting.label}
                value={values[setting.key]}
                onChange={(value) => {
                  if (!value) return;
                  send(setting, value);
                }}
              >
                <Stack gap={2} mt={8}>
                  {setting.options.map((option) => (
                    <Radio
                      key={option.value}
                      value={option.value}
                      label={option.label}
                      disabled={sending === setting.key}
                      styles={{ label: { lineHeight: 1.5 } }}
                    />
                  ))}
                </Stack>
              </Radio.Group>
            ) : (
              <Select
                label={setting.label}
                data={setting.options}
                value={values[setting.key]}
                placeholder={setting.placeholder}
                allowDeselect={false}
                disabled={sending === setting.key}
                onChange={(value) => {
                  if (!value) return;
                  send(setting, value);
                }}
              />
            )}
          </Box>
        ))}
      </SimpleGrid>

      <Divider my="lg" />

      <Group justify="space-between" align="flex-start" gap="lg" wrap="nowrap">
        <Box style={{ minWidth: 0 }}>
          <Text size="sm" fw={600} c="red.4">
            危险操作
          </Text>
          <Text size="xs" c="dimmed" mt={2} lh={1.5}>
            以下操作会清除耳机数据，执行前需要确认，且无法撤销。
          </Text>
        </Box>
        <Group gap="sm" wrap="nowrap">
          {DEVICE_ACTIONS.map((action) => (
            <Button
              key={action.label}
              variant="light"
              color="red"
              leftSection={<Icon name="alert" size={15} />}
              onClick={() => setConfirmAction(action)}
            >
              {action.label}
            </Button>
          ))}
        </Group>
      </Group>

      {message ? (
        <Box mt="md">
          <InlineNotice tone={messageTone}>{message}</InlineNotice>
        </Box>
      ) : null}

      <Modal
        opened={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.confirmTitle}
        size="sm"
      >
        <Text size="sm" lh={1.6}>
          {confirmAction?.confirmText}
        </Text>
        <Box mt="md">
          <InlineNotice tone="warning">此操作不可撤销。</InlineNotice>
        </Box>
        <Group justify="flex-end" mt="lg" gap="sm">
          <Button variant="default" data-autofocus onClick={() => setConfirmAction(null)}>
            取消
          </Button>
          <Button color="red.9" leftSection={<Icon name="alert" size={15} />} onClick={confirmDeviceAction}>
            确认执行
          </Button>
        </Group>
      </Modal>
    </SectionCard>
  );
}