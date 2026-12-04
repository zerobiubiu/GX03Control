import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Status } from "@/entities/device";
import { deviceApi, onStatus } from "@/platform";

const DeviceStatusContext = createContext<Status | null>(null);

/** 设备状态唯一订阅点：初始快照 + 后端 1s 轮询事件，供全应用消费。 */
export function DeviceStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    let disposed = false;
    let unlisten: (() => void) | undefined;

    void deviceApi
      .getStatus()
      .then((snapshot) => {
        if (!disposed) {
          setStatus(snapshot);
        }
      })
      .catch(() => {
        // 后端尚未就绪时由事件继续更新。
      });

    void onStatus((snapshot) => {
      if (!disposed) {
        setStatus(snapshot);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);

  return <DeviceStatusContext.Provider value={status}>{children}</DeviceStatusContext.Provider>;
}

export function useDeviceStatus(): Status | null {
  return useContext(DeviceStatusContext);
}
