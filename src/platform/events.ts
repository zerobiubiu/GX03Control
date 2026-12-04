import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { Status } from "@/entities/device";

/** 后端 1s 轮询推送的设备状态事件。 */
export function onStatus(handler: (status: Status) => void): Promise<UnlistenFn> {
  return listen<Status>("status", (event) => handler(event.payload));
}
