import { expect, test } from "bun:test";
import { batteryText, sizeText } from "./format";

test("电量 0 视为未知", () => {
  expect(batteryText(0)).toBe("—");
  expect(batteryText(85)).toBe("85%");
});

test("大小按 MiB 展示", () => {
  expect(sizeText(0)).toBe("—");
  expect(sizeText(1024 * 1024)).toBe("1.00 MiB");
});
