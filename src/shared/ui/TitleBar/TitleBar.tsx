import { ActionIcon, Group, Text } from "@mantine/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Icon } from "../Icon";
import { Logo } from "../Logo";

/** 自绘标题栏：拖拽区域、品牌标识与窗口按钮。 */
export function TitleBar() {
  const win = getCurrentWindow();
  return (
    <Group
      className="titlebar"
      h={36}
      pl="sm"
      pr={0}
      gap={0}
      justify="space-between"
      wrap="nowrap"
      bg="dark.9"
      style={{ flex: "0 0 36px", borderBottom: "1px solid var(--mantine-color-dark-6)" }}
      data-tauri-drag-region
    >
      <Group
        gap={10}
        wrap="nowrap"
        h="100%"
        style={{ flex: 1 }}
        data-tauri-drag-region
        onDoubleClick={() => void win.toggleMaximize()}
      >
        <Logo size={20} />
        <Text size="xs" c="dimmed">
          GX03 控制中心
        </Text>
      </Group>
      <Group gap={0} wrap="nowrap" h="100%">
        <ActionIcon
          className="winbtn"
          variant="subtle"
          color="gray"
          onClick={() => void win.minimize()}
          aria-label="最小化"
        >
          <Icon name="minus" size={15} />
        </ActionIcon>
        <ActionIcon
          className="winbtn"
          variant="subtle"
          color="gray"
          onClick={() => void win.toggleMaximize()}
          aria-label="最大化或还原"
        >
          <Icon name="square" size={13} />
        </ActionIcon>
        <ActionIcon
          className="winbtn win-close"
          variant="subtle"
          color="gray"
          onClick={() => void win.close()}
          aria-label="关闭窗口并保留在托盘"
          title="关闭窗口，程序仍在系统托盘运行"
        >
          <Icon name="close" size={15} />
        </ActionIcon>
      </Group>
    </Group>
  );
}