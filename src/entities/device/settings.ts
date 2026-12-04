/** 已确认的 GX03 HID 设置目录（MI_04 Col03，协议见 docs/PROTOCOL.md）；未确认的选项不登记。 */
export interface DeviceModeOption {
  value: string;
  label: string;
}

export interface DeviceModeSetting {
  key: string;
  cmd: number;
  label: string;
  options: DeviceModeOption[];
  defaultValue: string | null;
  placeholder?: string;
  /** radio = 选项全部可见，select = 下拉选择。 */
  control: "radio" | "select";
  /** half = 两列并排，full = 独占一行。 */
  span: "half" | "full";
  successText: string;
  failurePrefix: string;
}

export const DEVICE_MODE_SETTINGS: DeviceModeSetting[] = [
  {
    key: "anc",
    cmd: 0x0f,
    label: "降噪模式",
    options: [
      { value: "1", label: "深度降噪" },
      { value: "2", label: "舒适降噪" },
      { value: "19", label: "环境声" },
      { value: "0", label: "降噪关" },
    ],
    defaultValue: null,
    control: "radio",
    span: "half",
    successText: "降噪模式已下发。",
    failurePrefix: "降噪设置失败：",
  },
  {
    key: "ear",
    cmd: 0x11,
    label: "入耳检测",
    options: [
      { value: "2", label: "摘下暂停音乐，戴上无动作" },
      { value: "1", label: "摘下暂停音乐，戴上播放音乐" },
      { value: "0", label: "关闭音乐自动播放/暂停功能" },
      { value: "3", label: "关闭入耳检测与ANC联动" },
      { value: "4", label: "开启入耳检测与ANC联动" },
    ],
    defaultValue: null,
    control: "radio",
    span: "half",
    successText: "入耳检测已下发。",
    failurePrefix: "入耳检测设置失败：",
  },
  {
    key: "sound",
    cmd: 0x06,
    label: "声音模式",
    options: [
      { value: "3", label: "游戏模式" },
      { value: "2", label: "音乐模式" },
    ],
    defaultValue: null,
    placeholder: "选择模式",
    control: "select",
    span: "full",
    successText: "声音模式已下发。",
    failurePrefix: "声音模式设置失败：",
  },
  {
    key: "timer",
    cmd: 0x04,
    label: "定时关机",
    options: [
      { value: "0", label: "不关机" },
      { value: "10", label: "10 分钟后" },
      { value: "20", label: "20 分钟后" },
      { value: "30", label: "30 分钟后" },
      { value: "60", label: "60 分钟后" },
      { value: "90", label: "90 分钟后" },
    ],
    defaultValue: null,
    placeholder: "选择时间",
    control: "select",
    span: "full",
    successText: "定时关机已下发。",
    failurePrefix: "定时关机设置失败：",
  },
  {
    key: "prompt",
    cmd: 0x07,
    label: "提示音量",
    options: [
      { value: "0", label: "静音" },
      ...Array.from({ length: 10 }, (_, index) => ({
        value: String(index + 1),
        label: String(index + 1),
      })),
    ],
    defaultValue: null,
    placeholder: "选择音量",
    control: "select",
    span: "full",
    successText: "提示音量已下发。",
    failurePrefix: "提示音量设置失败：",
  },
];

/** 无 ACK 的危险操作（02 08）：必须经二次确认后发送。 */
export interface DeviceAction {
  cmd: number;
  value: number;
  label: string;
  confirmTitle: string;
  confirmText: string;
}

export const DEVICE_ACTIONS: DeviceAction[] = [
  {
    cmd: 0x08,
    value: 0,
    label: "清除蓝牙配对",
    confirmTitle: "清除蓝牙配对",
    confirmText: "将清除耳机保存的蓝牙配对记录，当前 2.4G 连接不受影响。",
  },
  {
    cmd: 0x08,
    value: 1,
    label: "恢复出厂设置",
    confirmTitle: "恢复出厂设置",
    confirmText: "将恢复耳机出厂设置，当前配置会被重置。",
  },
];
