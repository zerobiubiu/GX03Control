import { useEffect, useState, type ReactNode } from "react";
import { Badge, Box, Button, Divider, Group, Loader, Switch, Text } from "@mantine/core";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@/entities/settings";
import { storageApi } from "@/platform";
import { Icon, InlineNotice, SectionCard, type NoticeTone } from "@/shared/ui";

function SettingRow({ title, description, control }: { title: string; description: string; control: ReactNode }) {
  return (
    <Group justify="space-between" align="center" gap="lg" wrap="nowrap">
      <Box style={{ minWidth: 0 }}>
        <Text size="sm" fw={500}>
          {title}
        </Text>
        <Text size="xs" c="dimmed" mt={2} lh={1.5}>
          {description}
        </Text>
      </Box>
      <Box style={{ flex: "0 0 auto" }}>{control}</Box>
    </Group>
  );
}

export function AppSettingsCard() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<NoticeTone>("info");

  useEffect(() => {
    void storageApi
      .loadSettings()
      .then((value) => setSettings({ autoStart: value.autoStart, logging: value.logging }))
      .catch(() => {
        setMessage("读取通用设置失败，当前显示默认值。");
        setMessageTone("warning");
      })
      .finally(() => setLoading(false));
  }, []);

  const persistSettings = async (next: AppSettings, text: string) => {
    setSettings(next);
    await storageApi.saveSettings(next);
    setMessage(text);
    setMessageTone("success");
  };

  const toggleAutoStart = async (enabled: boolean) => {
    setBusy(true);
    try {
      await storageApi.setAutostart(enabled);
      await persistSettings({ ...settings, autoStart: enabled }, enabled ? "已加入开机启动。" : "已移除开机启动。");
    } catch (error) {
      setSettings(settings);
      setMessage(`开机启动设置失败：${String(error)}`);
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  };

  const toggleLogging = async (enabled: boolean) => {
    setBusy(true);
    try {
      await persistSettings({ ...settings, logging: enabled }, enabled ? "已开启日志。" : "已关闭日志。");
    } catch (error) {
      setSettings(settings);
      setMessage(`日志设置失败：${String(error)}`);
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  };

  const openConfigDir = async () => {
    try {
      await storageApi.openConfigDir();
    } catch (error) {
      setMessage(`打开配置目录失败：${String(error)}`);
      setMessageTone("error");
    }
  };

  return (
    <SectionCard
      title="通用设置"
      description="程序自身的启动与本地数据选项，不影响耳机。"
      actions={loading ? <Loader size="xs" aria-label="正在读取通用设置" /> : undefined}
    >
      <SettingRow
        title="开机自启动"
        description="登录 Windows 后在系统托盘静默启动，不弹出主窗口；通过当前用户的 Run 注册表项实现。"
        control={
          <Switch
            checked={settings.autoStart}
            disabled={busy || loading}
            aria-label="开机自启动"
            onChange={(event) => void toggleAutoStart(event.currentTarget.checked)}
          />
        }
      />
      <Divider my="md" />
      <SettingRow
        title="日志开关"
        description="记录本地运行日志，便于排查连接问题。"
        control={
          <Switch
            checked={settings.logging}
            disabled={busy || loading}
            aria-label="日志开关"
            onChange={(event) => void toggleLogging(event.currentTarget.checked)}
          />
        }
      />
      <Divider my="md" />
      <SettingRow
        title="后台运行"
        description="关闭主窗口后程序继续在系统托盘运行；开机自启时也静默进入托盘。右键托盘图标可显示主界面或退出。"
        control={
          <Badge variant="light" color="brand">
            已启用
          </Badge>
        }
      />
      <Divider my="md" />
      <SettingRow
        title="配置文件目录"
        description={"%AppData%\\GX03Control"}
        control={
          <Button variant="default" leftSection={<Icon name="folder" size={16} />} onClick={() => void openConfigDir()}>
            打开目录
          </Button>
        }
      />
      {message ? (
        <Box mt="md">
          <InlineNotice tone={messageTone}>{message}</InlineNotice>
        </Box>
      ) : null}
    </SectionCard>
  );
}