import { Stack } from "@mantine/core";
import { AppSettingsCard } from "@/features/app-settings";
import { DeviceSettingsCard } from "@/features/device-settings";
import { ProfilesCard } from "@/features/profiles";

/** 薄编排：三个独立 feature 组合，互不引用。 */
export function SettingsPage() {
  return (
    <Stack gap="lg">
      <ProfilesCard />
      <DeviceSettingsCard />
      <AppSettingsCard />
    </Stack>
  );
}