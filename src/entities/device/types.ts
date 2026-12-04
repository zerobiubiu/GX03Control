export interface VolumeState {
  volume: number;
  muted: boolean;
}

export type AudioFlow = "render" | "capture";

export interface Status {
  hidPresent: boolean;
  connected: boolean;
  batteryLeft: number;
  batteryRight: number;
  batteryCase: number;
  mac: string;
  rawInfo: string;
  error: string | null;
  render: VolumeState | null;
  capture: VolumeState | null;
}
