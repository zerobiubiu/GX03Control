import { useEffect, useRef, useState } from "react";
import type { AudioFlow, Status } from "@/entities/device";
import { audioApi } from "@/platform";

export interface VolumeController {
  renderVolume: number;
  captureVolume: number;
  renderMuted: boolean;
  captureMuted: boolean;
  hasRender: boolean;
  hasCapture: boolean;
  onVolume: (flow: AudioFlow, value: number) => void;
  onMute: (flow: AudioFlow) => void;
}

/** 音量本地状态：60ms 节流下发，状态事件回同步本地显示。 */
export function useVolumeControl(status: Status | null): VolumeController {
  const [renderVolume, setRenderVolume] = useState(0);
  const [captureVolume, setCaptureVolume] = useState(0);
  const [renderMuted, setRenderMuted] = useState(false);
  const [captureMuted, setCaptureMuted] = useState(false);
  const volumeTimers = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!status) {
      return;
    }
    if (status.render) {
      setRenderVolume(Math.round(status.render.volume));
      setRenderMuted(status.render.muted);
    }
    if (status.capture) {
      setCaptureVolume(Math.round(status.capture.volume));
      setCaptureMuted(status.capture.muted);
    }
  }, [status]);

  const onVolume = (flow: AudioFlow, value: number) => {
    if (flow === "render") {
      setRenderVolume(value);
    } else {
      setCaptureVolume(value);
    }
    window.clearTimeout(volumeTimers.current[flow]);
    volumeTimers.current[flow] = window.setTimeout(() => {
      void audioApi.setVolume(flow, value).catch(() => undefined);
    }, 60);
  };

  const onMute = (flow: AudioFlow) => {
    const next = flow === "render" ? !renderMuted : !captureMuted;
    if (flow === "render") {
      setRenderMuted(next);
    } else {
      setCaptureMuted(next);
    }
    void audioApi.setMute(flow, next).catch(() => undefined);
  };

  return {
    renderVolume,
    captureVolume,
    renderMuted,
    captureMuted,
    hasRender: status?.render != null,
    hasCapture: status?.capture != null,
    onVolume,
    onMute,
  };
}
