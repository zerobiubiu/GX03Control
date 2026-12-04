import type { ReactNode } from "react";
import { MantineProvider } from "@mantine/core";
import "@mantine/core/styles.css";
import { DeviceStatusProvider } from "@/services/device-status";
import { EqConfigProvider } from "@/services/eq-config";
import "@/shared/styles/styles.css";
import { theme } from "./theme";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MantineProvider theme={theme} defaultColorScheme="dark" forceColorScheme="dark">
      <DeviceStatusProvider>
        <EqConfigProvider>{children}</EqConfigProvider>
      </DeviceStatusProvider>
    </MantineProvider>
  );
}
