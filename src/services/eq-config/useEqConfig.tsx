import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  bandsForVariant,
  CATEGORIES,
  clampGain,
  defaultBands,
  findCategory,
  findPreset,
  flatBands,
  normalizeConfig,
  normalizeFrequency,
  normalizeGlobalGain,
  normalizeQ,
  type Band,
  type Preset,
  type PresetCategory,
  type PresetVariant,
  type SavedConfig,
} from "@/entities/eq";
import { deviceApi, storageApi } from "@/platform";
import { clamp } from "@/shared/lib";

export type EqMessageTone = "info" | "success" | "warning" | "error";

export interface EqConfigController {
  eqEnabled: boolean;
  bands: Band[];
  globalGain: number;
  categoryName: string;
  presetName: string;
  variantIndex: number;
  category: PresetCategory;
  preset: Preset;
  variants: PresetVariant[];
  currentConfig: SavedConfig;
  message: string;
  messageTone: EqMessageTone;
  busy: boolean;
  selectCategory: (name: string) => void;
  selectPreset: (name: string) => void;
  selectVariant: (index: number) => void;
  changeGain: (index: number, gain: number) => void;
  changeFrequency: (index: number, value: number) => void;
  changeQ: (index: number, value: number) => void;
  changeGlobalGain: (value: number) => void;
  toggleEq: (next: boolean) => void;
  apply: () => void;
  reset: () => void;
  loadConfig: (config: SavedConfig, profileName: string) => void;
  notify: (text: string, tone?: EqMessageTone) => void;
}

const EqConfigContext = createContext<EqConfigController | null>(null);

const EDIT_MESSAGE = "参数已修改，点击“应用”下发到耳机。";

/** EQ 配置唯一所有者：状态、初始载入、600ms 防抖自动保存、下发与反馈。 */
export function EqConfigProvider({ children }: { children: ReactNode }) {
  const firstPreset = CATEGORIES[0].presets[0];
  const [eqEnabled, setEqEnabled] = useState(false);
  const [categoryName, setCategoryName] = useState(CATEGORIES[0].name);
  const [presetName, setPresetName] = useState(firstPreset.nameZh);
  const [variantIndex, setVariantIndex] = useState(0);
  const [bands, setBands] = useState<Band[]>(defaultBands());
  const [globalGain, setGlobalGain] = useState(firstPreset.variants[0]?.globalGain ?? 0);
  const [message, setMessage] = useState("就绪");
  const [messageTone, setMessageTone] = useState<EqMessageTone>("info");
  const [busy, setBusy] = useState(false);
  const loaded = useRef(false);

  const notify = (text: string, tone: EqMessageTone = "info") => {
    setMessage(text);
    setMessageTone(tone);
  };

  const category = findCategory(categoryName);
  const preset = findPreset(category, presetName);
  const variants = preset.variants;

  useEffect(() => {
    let disposed = false;
    const initialize = async () => {
      try {
        const raw = await storageApi.loadConfig();
        if (raw && !disposed) {
          const parsed: unknown = JSON.parse(raw);
          const saved = normalizeConfig(parsed);
          if (saved) {
            const savedCategory = findCategory(saved.category);
            const savedPreset = findPreset(savedCategory, saved.preset);
            const savedVariant = clamp(Math.trunc(saved.variant), 0, savedPreset.variants.length - 1);
            setCategoryName(savedCategory.name);
            setPresetName(savedPreset.nameZh);
            setVariantIndex(savedVariant);
            setBands(
              saved.bands.length === 10
                ? saved.bands
                : bandsForVariant(defaultBands(), savedPreset.variants[savedVariant]),
            );
            setGlobalGain(saved.globalGain);
            setEqEnabled(saved.eqEnabled);
            notify(`已载入 ${savedPreset.nameZh}，点击“应用”下发到耳机。`);
          }
        }
      } catch {
        // 配置损坏时使用默认预设。
      }
      loaded.current = true;
    };
    void initialize();
    return () => {
      disposed = true;
    };
  }, []);

  useEffect(() => {
    if (!loaded.current) {
      return;
    }
    const timer = window.setTimeout(() => {
      const config: SavedConfig = {
        eqEnabled,
        category: categoryName,
        preset: presetName,
        variant: variantIndex,
        globalGain,
        bands,
      };
      void storageApi.saveConfig(JSON.stringify(config));
    }, 600);
    return () => window.clearTimeout(timer);
  }, [eqEnabled, categoryName, presetName, variantIndex, globalGain, bands]);

  const applyVariant = (targetPreset: Preset, index: number) => {
    const variant = targetPreset.variants[clamp(index, 0, targetPreset.variants.length - 1)];
    if (!variant) {
      return;
    }
    setBands((previous) => bandsForVariant(previous, variant));
    setGlobalGain(variant.globalGain);
  };

  const selectCategory = (name: string) => {
    const nextCategory = findCategory(name);
    const nextPreset = nextCategory.presets[0];
    setCategoryName(nextCategory.name);
    setPresetName(nextPreset.nameZh);
    setVariantIndex(0);
    applyVariant(nextPreset, 0);
    notify(`已载入 ${nextPreset.nameZh}，点击“应用”下发到耳机。`);
  };

  const selectPreset = (name: string) => {
    const nextPreset = findPreset(category, name);
    setPresetName(nextPreset.nameZh);
    setVariantIndex(0);
    applyVariant(nextPreset, 0);
    notify(`已载入 ${nextPreset.nameZh}，点击“应用”下发到耳机。`);
  };

  const selectVariant = (index: number) => {
    setVariantIndex(index);
    applyVariant(preset, index);
    notify(`已载入 ${preset.nameZh}，点击“应用”下发到耳机。`);
  };

  const changeGain = (index: number, gain: number) => {
    setBands((previous) => previous.map((band, i) => (i === index ? { ...band, gain: clampGain(gain) } : band)));
    notify(EDIT_MESSAGE);
  };

  const changeFrequency = (index: number, value: number) => {
    setBands((previous) =>
      previous.map((band, i) => (i === index ? { ...band, frequency: normalizeFrequency(value) } : band)),
    );
    notify(EDIT_MESSAGE);
  };

  const changeQ = (index: number, value: number) => {
    setBands((previous) => previous.map((band, i) => (i === index ? { ...band, q: normalizeQ(value) } : band)));
    notify(EDIT_MESSAGE);
  };

  const changeGlobalGain = (value: number) => {
    setGlobalGain(normalizeGlobalGain(value));
    notify("总增益已修改，点击“应用”下发到耳机。");
  };

  const runApply = async (on: boolean): Promise<boolean> => {
    setBusy(true);
    notify(on ? "正在下发均衡器参数…" : "正在关闭均衡器…");
    try {
      const payload = on ? bands : flatBands(bands);
      await deviceApi.applyEq(payload, on ? globalGain : 0);
      notify(on ? "已应用到耳机。" : "均衡器已关闭（已下发平直曲线）。", "success");
      return true;
    } catch (error) {
      notify(`下发失败：${String(error)}`, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const toggleEq = (next: boolean) => {
    setEqEnabled(next);
    void runApply(next).then((ok) => {
      if (!ok) {
        setEqEnabled(!next);
      }
    });
  };

  const reset = () => {
    applyVariant(preset, variantIndex);
    notify("已恢复为所选预设，点击“应用”下发。");
  };

  const loadConfig = (config: SavedConfig, profileName: string) => {
    const nextCategory = findCategory(config.category);
    const nextPreset = findPreset(nextCategory, config.preset);
    setCategoryName(nextCategory.name);
    setPresetName(nextPreset.nameZh);
    setVariantIndex(clamp(config.variant, 0, nextPreset.variants.length - 1));
    setBands(config.bands);
    setGlobalGain(config.globalGain);
    setEqEnabled(config.eqEnabled);
    notify(`已载入配置「${profileName}」，可在均衡器页点击“应用”下发。`);
  };

  const controller: EqConfigController = {
    eqEnabled,
    bands,
    globalGain,
    categoryName,
    presetName,
    variantIndex,
    category,
    preset,
    variants,
    currentConfig: { eqEnabled, category: categoryName, preset: presetName, variant: variantIndex, globalGain, bands },
    message,
    messageTone,
    busy,
    selectCategory,
    selectPreset,
    selectVariant,
    changeGain,
    changeFrequency,
    changeQ,
    changeGlobalGain,
    toggleEq,
    apply: () => void runApply(true),
    reset,
    loadConfig,
    notify,
  };

  return <EqConfigContext.Provider value={controller}>{children}</EqConfigContext.Provider>;
}

export function useEqConfig(): EqConfigController {
  const controller = useContext(EqConfigContext);
  if (!controller) {
    throw new Error("useEqConfig 必须在 EqConfigProvider 内使用");
  }
  return controller;
}