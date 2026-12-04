import type { Status } from "./types";

export type ConnectionKey = "connected" | "earbuds-offline" | "no-device" | "pending";

export interface ConnectionInfo {
  key: ConnectionKey;
  badge: string;
  headline: string;
  detail: string;
}

/** 连接状态推导的唯一权威：顶栏徽标与设备页共用。 */
export function connectionInfo(status: Status | null): ConnectionInfo {
  if (!status) {
    return { key: "pending", badge: "检测中…", headline: "检测中…", detail: "正在读取设备状态。" };
  }
  if (status.connected) {
    return {
      key: "connected",
      badge: "已连接",
      headline: "已连接",
      detail: "2.4G 无线连接正常，可调节音效与均衡器。",
    };
  }
  if (status.hidPresent) {
    return {
      key: "earbuds-offline",
      badge: "耳机未连接",
      headline: "耳机未连接",
      detail: "接收器已就绪，但耳机未连接。请将耳机从充电盒取出后稍候。",
    };
  }
  return {
    key: "no-device",
    badge: "未检测到设备",
    headline: "未检测到设备",
    detail: "未找到 HECATE GX03 Ultra 的 HID 控制接口，请检查接收器是否插入。",
  };
}
