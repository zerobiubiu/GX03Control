import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Box, Group, NavLink, Stack, Text } from "@mantine/core";
import { connectionInfo, type ConnectionKey } from "@/entities/device";
import { AboutPage } from "@/pages/about";
import { DevicePage } from "@/pages/device";
import { EqPage } from "@/pages/eq";
import { FirmwarePage } from "@/pages/firmware";
import { SettingsPage } from "@/pages/settings";
import { SoundPage } from "@/pages/sound";
import { useDeviceStatus } from "@/services/device-status";
import { Icon, Logo, StatusPill, TitleBar, type IconName, type StatusTone } from "@/shared/ui";

const VERSION_SHORT = __APP_VERSION__.split(".").slice(0, 2).join(".");

type PageKey = "device" | "sound" | "eq" | "settings" | "firmware" | "about";

interface PageMeta {
  title: string;
  description: string;
  icon: IconName;
}

const PAGE_META: Record<PageKey, PageMeta> = {
  device: { title: "设备状态", description: "连接、电量与设备标识", icon: "device" },
  sound: { title: "音效设置", description: "系统输出与麦克风音量", icon: "volume" },
  eq: { title: "均衡器", description: "预设、频率响应与 10 段参数", icon: "equalizer" },
  settings: { title: "设置", description: "配置文件、耳机行为与程序偏好", icon: "settings" },
  firmware: { title: "固件", description: "官方缓存包与完整性校验", icon: "firmware" },
  about: { title: "关于", description: "版本与实现信息", icon: "info" },
};

const NAV_GROUPS: Array<{ label: string; items: PageKey[] }> = [
  { label: "控制", items: ["device", "sound", "eq"] },
  { label: "系统", items: ["settings", "firmware", "about"] },
];

const CONNECTION_TONE: Record<ConnectionKey, StatusTone> = {
  connected: "ok",
  "earbuds-offline": "warn",
  "no-device": "error",
  pending: "pending",
};

/** 应用壳：窗口框、侧栏导航、页面标题与全局设备状态；不含业务规则。 */
export function App() {
  const [page, setPage] = useState<PageKey>("device");
  const status = useDeviceStatus();
  const connection = connectionInfo(status);
  const meta = PAGE_META[page];

  useEffect(() => {
    document.title = `${meta.title} · GX03 控制中心`;
  }, [meta.title]);

  // Esc 收起主窗口到托盘；弹窗或下拉打开时交给组件自己处理 Esc。
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"], [role="menu"], [role="listbox"]')) return;
      void getCurrentWindow().close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Box h="100vh" display="flex" style={{ flexDirection: "column" }}>
      <a className="skip-link" href="#main">
        跳到主内容
      </a>
      <TitleBar />
      <Box display="flex" style={{ flex: 1, minHeight: 0 }}>
        <Box component="aside" w={232} miw={232} p="md" className="app-sidebar" style={{ display: "flex", flexDirection: "column" }}>
          <Group gap="sm" mb="xl" px={4} wrap="nowrap">
            <Logo size={38} />
            <Box style={{ minWidth: 0 }}>
              <Text fw={600} fz={15} lh={1.3}>
                GX03
              </Text>
              <Text size="xs" c="dimmed">
                控制中心
              </Text>
            </Box>
          </Group>

          <nav aria-label="主导航" style={{ flex: 1 }}>
            {NAV_GROUPS.map((group) => (
              <Box key={group.label} mb="md">
                <Text className="nav-group-label">{group.label}</Text>
                <Stack gap={2}>
                  {group.items.map((key) => {
                    const item = PAGE_META[key];
                    const active = page === key;
                    return (
                      <NavLink
                        key={key}
                        component="button"
                        type="button"
                        className="nav-item"
                        label={item.title}
                        leftSection={<Icon name={item.icon} size={18} />}
                        active={active}
                        variant="light"
                        color="brand"
                        aria-current={active ? "page" : undefined}
                        onClick={() => setPage(key)}
                      />
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </nav>

          <Group justify="space-between" align="center" pt="sm" style={{ borderTop: "1px solid var(--mantine-color-dark-7)" }}>
            <Text size="xs" c="dimmed">
              v{VERSION_SHORT}
            </Text>
            <Text size="10px" c="dimmed">
              本地运行
            </Text>
          </Group>
        </Box>

        <Box
          component="main"
          id="main"
          tabIndex={-1}
          style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column" }}
        >
          <Box component="header" px={28} py={14} style={{ borderBottom: "1px solid var(--mantine-color-dark-6)" }}>
            <Group justify="space-between" align="center" gap="lg" wrap="nowrap" maw={1160} mx="auto">
              <Box style={{ minWidth: 0 }}>
                <Text component="h1" fz={19} fw={600} lh={1.3}>
                  {meta.title}
                </Text>
                <Text size="xs" c="dimmed" mt={2}>
                  {meta.description}
                </Text>
              </Box>
              <StatusPill tone={CONNECTION_TONE[connection.key]} label={connection.badge} title={connection.detail} />
            </Group>
          </Box>

          <Box style={{ flex: 1, minHeight: 0, overflowY: "auto", overflowX: "hidden" }}>
            <Box
              maw={1160}
              mx="auto"
              p={24}
              style={{ boxSizing: "border-box" }}
            >
              {page === "device" && <DevicePage />}
              {page === "sound" && <SoundPage />}
              {page === "eq" && <EqPage />}
              {page === "settings" && <SettingsPage />}
              {page === "firmware" && <FirmwarePage />}
              {page === "about" && <AboutPage />}
            </Box>
          </Box>
        </Box>
      </Box>
    </Box>
  );
}