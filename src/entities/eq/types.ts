export interface Band {
  frequency: number;
  gain: number;
  q: number;
}

export interface PresetVariant {
  name: string;
  gains: number[];
  frequencies?: number[];
  qs?: number[];
  globalGain: number;
}

export interface Preset {
  nameZh: string;
  nameEn: string;
  variants: PresetVariant[];
}

export interface PresetCategory {
  name: string;
  presets: Preset[];
}

/** EQ 配置的持久化契约（config.json / 配置文件 data 字段）。 */
export interface SavedConfig {
  eqEnabled: boolean;
  category: string;
  preset: string;
  variant: number;
  globalGain: number;
  bands: Band[];
}
