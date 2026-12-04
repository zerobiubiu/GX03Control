import { invoke } from "@tauri-apps/api/core";
import type { AudioFlow, Status } from "@/entities/device";
import type { Band } from "@/entities/eq";
import type { FirmwareInfo } from "@/entities/firmware";
import type { ProfileRecord } from "@/entities/profile";
import type { AppSettings } from "@/entities/settings";

/** Tauri 命令契约的唯一权威：命令名与参数只在此处维护。 */
export const deviceApi = {
  getStatus: () => invoke<Status>("get_status"),
  applyEq: (bands: Band[], globalGain: number) => invoke<void>("apply_eq", { bands, globalGain }),
  setDeviceMode: (cmd: number, value: number) => invoke<void>("set_device_mode", { cmd, value }),
  setDeviceAction: (cmd: number, value: number) => invoke<void>("set_device_action", { cmd, value }),
};

export const audioApi = {
  setVolume: (flow: AudioFlow, value: number) => invoke<void>("set_volume", { flow, value }),
  setMute: (flow: AudioFlow, muted: boolean) => invoke<void>("set_mute", { flow, muted }),
  switchDefault: () => invoke<string>("switch_default_audio"),
  restoreDefault: () => invoke<string>("restore_default_audio"),
};

export const storageApi = {
  loadConfig: () => invoke<string | null>("load_config"),
  saveConfig: (json: string) => invoke<void>("save_config", { json }),
  listProfiles: () => invoke<ProfileRecord[]>("list_profiles"),
  saveProfile: (name: string, data: string) => invoke<ProfileRecord>("save_profile", { name, data }),
  updateProfile: (id: string, name: string, data: string) =>
    invoke<ProfileRecord>("update_profile", { id, name, data }),
  deleteProfile: (id: string) => invoke<void>("delete_profile", { id }),
  loadSettings: () => invoke<AppSettings>("load_settings"),
  saveSettings: (settings: AppSettings) => invoke<void>("save_settings", { settings }),
  setAutostart: (enabled: boolean) => invoke<void>("set_autostart", { enabled }),
  openConfigDir: () => invoke<void>("open_config_dir"),
};

export const firmwareApi = {
  info: () => invoke<FirmwareInfo>("firmware_info"),
  openDir: () => invoke<void>("open_firmware_dir"),
};
