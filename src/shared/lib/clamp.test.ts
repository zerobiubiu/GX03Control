import { expect, test } from "bun:test";
import { clamp } from "./clamp";

test("clamp 夹取", () => {
  expect(clamp(5, 0, 10)).toBe(5);
  expect(clamp(-1, 0, 10)).toBe(0);
  expect(clamp(11, 0, 10)).toBe(10);
});
