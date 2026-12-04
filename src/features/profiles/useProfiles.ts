import { useEffect, useState } from "react";
import { normalizeConfig } from "@/entities/eq";
import type { ProfileRecord } from "@/entities/profile";
import { storageApi } from "@/platform";
import { useEqConfig } from "@/services/eq-config";
import type { NoticeTone } from "@/shared/ui";

/** 配置档案 CRUD 与导入导出；载入经 eq-config 服务落到当前 EQ 配置。 */
export function useProfiles() {
  const cfg = useEqConfig();
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("配置文件保存在 %AppData%\\GX03Control\\profiles.json");
  const [messageTone, setMessageTone] = useState<NoticeTone>("info");
  const [busy, setBusy] = useState(false);

  const notify = (text: string, tone: NoticeTone = "info") => {
    setMessage(text);
    setMessageTone(tone);
  };

  const refreshProfiles = async () => {
    try {
      setProfiles(await storageApi.listProfiles());
    } catch (error) {
      notify(`读取配置文件失败：${String(error)}`, "error");
    }
  };

  useEffect(() => {
    void refreshProfiles().finally(() => setLoading(false));
  }, []);

  const saveCurrent = async () => {
    if (!name.trim()) {
      notify("先填写配置名称。", "warning");
      return;
    }
    setBusy(true);
    try {
      await storageApi.saveProfile(name.trim(), JSON.stringify(cfg.currentConfig));
      setName("");
      notify("当前均衡器配置已保存为配置文件。", "success");
      await refreshProfiles();
    } catch (error) {
      notify(`保存失败：${String(error)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const overwrite = async (profile: ProfileRecord) => {
    setBusy(true);
    try {
      await storageApi.updateProfile(profile.id, profile.name, JSON.stringify(cfg.currentConfig));
      notify(`已用当前参数覆盖「${profile.name}」。`, "success");
      await refreshProfiles();
    } catch (error) {
      notify(`覆盖失败：${String(error)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (profile: ProfileRecord) => {
    setBusy(true);
    try {
      await storageApi.deleteProfile(profile.id);
      notify(`已删除「${profile.name}」。`, "success");
      await refreshProfiles();
    } catch (error) {
      notify(`删除失败：${String(error)}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const load = (profile: ProfileRecord) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(profile.data);
    } catch {
      notify(`「${profile.name}」内容不是有效 JSON。`, "error");
      return;
    }
    const config = normalizeConfig(parsed);
    if (!config) {
      notify(`「${profile.name}」缺少均衡器字段。`, "error");
      return;
    }
    cfg.loadConfig(config, profile.name);
    notify(`已载入「${profile.name}」，可在均衡器页点击“应用”下发。`, "success");
  };

  const importFile = async (file: File | null) => {
    if (!file) {
      return;
    }
    try {
      const text = await file.text();
      const config = normalizeConfig(JSON.parse(text));
      if (!config) {
        notify("导入文件不是有效的均衡器配置。", "error");
        return;
      }
      const importedName = file.name.replace(/\.json$/i, "") || "导入配置";
      await storageApi.saveProfile(importedName, JSON.stringify(config));
      notify(`已导入「${importedName}」。`, "success");
      await refreshProfiles();
    } catch (error) {
      notify(`导入失败：${String(error)}`, "error");
    }
  };

  const exportProfile = (profile: ProfileRecord) => {
    const blob = new Blob([profile.data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${profile.name}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return {
    profiles,
    loading,
    name,
    setName,
    message,
    messageTone,
    busy,
    saveCurrent,
    overwrite,
    remove,
    load,
    importFile,
    exportProfile,
  };
}