/**
 * 架构边界与依赖单向门禁脚本（移植自参照项目 D:\deal\frontend\scripts\check-arch.mjs）：
 * 1. 全仓 0 循环依赖；
 * 2. 严格 7 层单向依赖：shared ← entities ← platform ← services ← features ← pages ← app
 *    （shared 内 styles ← types ← lib ← hooks ← ui；platform 为单切片）；
 * 3. 同层隔离：features/* 与 pages/* 严禁互引；entities/services 仅允许各自白名单声明的有向边；
 * 4. 公开出口封装：跨模块导入必须命中目标 slice 的 index.ts，禁止渗透内部实现文件；
 * 5. 目录扁平化：禁止 `../../../` 跨级回溯导入，最大深度 ≤ 5。
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve("src");
const LAYER_RANK = { shared: 0, entities: 1, platform: 2, services: 3, features: 4, pages: 5, app: 6 };
const SHARED_RANK = { styles: 0, types: 1, lib: 2, hooks: 3, ui: 4 };
const MAX_DEPTH = 5;

// 同层依赖白名单：新增边必须显式登记，禁止整体放行。
const ENTITY_EDGE_ALLOWLIST = new Set([]);
const SERVICE_EDGE_ALLOWLIST = new Set([]);

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function toPosixRel(absPath) {
  return path.relative(ROOT, absPath).replace(/\\/g, "/");
}

function parseSlice(rel) {
  const parts = rel.split("/");
  if (parts.length === 1) return { layer: "app", slice: "main", sub: null };
  const layer = parts[0];
  if (layer === "shared") return { layer: "shared", slice: parts[1] ?? "", sub: parts[1] ?? null };
  if (layer === "platform") return { layer: "platform", slice: "platform", sub: null };
  if (layer === "entities" || layer === "services" || layer === "features" || layer === "pages") {
    return { layer, slice: parts[1] ?? "", sub: null };
  }
  if (layer === "app") return { layer: "app", slice: "app", sub: null };
  return { layer: "unknown", slice: "", sub: null };
}

function resolveImport(fromFile, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(ROOT, spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(fromFile), spec);
  else return null;

  if (spec.endsWith(".css")) return null;
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

const files = walk(ROOT);
const graph = new Map();
const errors = [];
let maxObservedDepth = 0;

for (const file of files) {
  const rel = toPosixRel(file);
  const depth = rel.split("/").length;
  if (depth > maxObservedDepth) maxObservedDepth = depth;
  if (depth > MAX_DEPTH) {
    errors.push(`[深度超限] ${rel} 深度为 ${depth}（上限 ${MAX_DEPTH}）`);
  }

  const fromInfo = parseSlice(rel);
  if (fromInfo.layer === "unknown") {
    errors.push(`[非法顶层目录] ${rel} 不属于 shared/entities/platform/services/features/pages/app`);
    continue;
  }

  const text = fs.readFileSync(file, "utf8");
  const deps = [];
  const importRegex = /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']/g;

  for (const match of text.matchAll(importRegex)) {
    const spec = match[1];
    if (spec.startsWith("../../../")) {
      errors.push(`[深层相对回溯] ${rel} 使用了 "${spec}"，请改用 @/ 公开出口`);
    }

    const target = resolveImport(file, spec);
    if (target === null) continue;
    deps.push(target);

    const targetRel = toPosixRel(target);
    const toInfo = parseSlice(targetRel);

    // 1. 严格 7 层单向依赖
    const fromRank = LAYER_RANK[fromInfo.layer];
    const toRank = LAYER_RANK[toInfo.layer];
    if (toRank > fromRank) {
      errors.push(`[逆向跨层] ${rel} (${fromInfo.layer}) 禁止依赖 ${targetRel} (${toInfo.layer})`);
      continue;
    }

    // 2. shared 内部单向依赖
    if (fromInfo.layer === "shared" && toInfo.layer === "shared") {
      const srFrom = SHARED_RANK[fromInfo.sub] ?? 0;
      const srTo = SHARED_RANK[toInfo.sub] ?? 0;
      if (srTo > srFrom) {
        errors.push(`[shared 逆向依赖] ${rel} 禁止依赖 ${targetRel}`);
      }
    }

    const sameSlice = fromInfo.layer === toInfo.layer && fromInfo.slice === toInfo.slice;
    if (!sameSlice) {
      // 3. features / pages 同层零互引
      if (fromInfo.layer === "features" && toInfo.layer === "features") {
        errors.push(`[同层 feature 互引] ${rel} 禁止直接依赖 ${targetRel}，请在 pages 层编排`);
      }
      if (fromInfo.layer === "pages" && toInfo.layer === "pages") {
        errors.push(`[同层 page 互引] ${rel} 禁止依赖 ${targetRel}`);
      }

      // 3b. entities 同层依赖白名单：未声明边即违规
      if (fromInfo.layer === "entities" && toInfo.layer === "entities") {
        const edge = `${fromInfo.slice}->${toInfo.slice}`;
        if (!ENTITY_EDGE_ALLOWLIST.has(edge)) {
          errors.push(`[同层 entity 未声明] ${rel} -> ${targetRel}（请在 ENTITY_EDGE_ALLOWLIST 声明）`);
        }
      }

      // 3c. services 同层依赖白名单：未声明边即违规
      if (fromInfo.layer === "services" && toInfo.layer === "services") {
        const edge = `${fromInfo.slice}->${toInfo.slice}`;
        if (!SERVICE_EDGE_ALLOWLIST.has(edge)) {
          errors.push(`[同层 service 未声明] ${rel} -> ${targetRel}（请在 SERVICE_EDGE_ALLOWLIST 声明）`);
        }
      }

      // 4. 跨 slice 公开出口封装（app 除外；platform 为单切片）
      if (toInfo.layer !== "app" && toInfo.sub !== "styles") {
        const publicEntry =
          toInfo.layer === "platform" ? "platform/index.ts" : `${toInfo.layer}/${toInfo.slice}/index.ts`;
        if (targetRel !== publicEntry) {
          errors.push(`[内部文件渗透] ${rel} 必须经公开出口 "${publicEntry}" 导入，禁止直连 ${targetRel}`);
        }
      }
    }
  }

  graph.set(file, deps);
}

// 5. 全仓 DAG 环检测
const state = new Map();
const cycles = [];
function dfs(node, trail) {
  state.set(node, 1);
  for (const next of graph.get(node) ?? []) {
    const nextState = state.get(next) ?? 0;
    if (nextState === 1) {
      const idx = trail.indexOf(next);
      const cyclePath = [...trail.slice(idx), next].map(toPosixRel).join(" -> ");
      cycles.push(cyclePath);
    } else if (nextState === 0) {
      dfs(next, [...trail, next]);
    }
  }
  state.set(node, 2);
}

for (const file of files) {
  if ((state.get(file) ?? 0) === 0) dfs(file, [file]);
}
for (const cycle of cycles) {
  errors.push(`[循环依赖] ${cycle}`);
}

if (errors.length > 0) {
  console.error(`架构门禁检查失败（${errors.length} 项违规）：\n` + errors.map((e) => `  - ${e}`).join("\n"));
  process.exit(1);
}

console.log(
  `架构门禁检查通过：TS/TSX 文件 ${files.length} 个，最大深度 ${maxObservedDepth} 层，0 循环依赖，0 越层/跨 feature/内部渗透违规。`,
);
