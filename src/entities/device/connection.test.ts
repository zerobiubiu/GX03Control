import { describe, expect, test } from "bun:test";
import { connectionInfo } from "./connection";
import type { Status } from "./types";

const base: Status = {
  hidPresent: true,
  connected: true,
  batteryLeft: 80,
  batteryRight: 80,
  batteryCase: 50,
  mac: "AA",
  rawInfo: "",
  error: null,
  render: null,
  capture: null,
};

describe("连接状态推导", () => {
  test("null 状态 → 检测中", () => {
    expect(connectionInfo(null).key).toBe("pending");
  });

  test("已连接", () => {
    expect(connectionInfo(base).badge).toBe("已连接");
  });

  test("接收器在线但耳机未连接", () => {
    expect(connectionInfo({ ...base, connected: false }).key).toBe("earbuds-offline");
  });

  test("未检测到设备", () => {
    expect(connectionInfo({ ...base, connected: false, hidPresent: false }).key).toBe("no-device");
  });
});
