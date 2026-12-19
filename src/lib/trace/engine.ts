/* =====================================================================
   The deterministic engine:  ProblemSpec (AI-authored JSON)  +  input  →  Trace
   Nothing in here is random, time-dependent or AI-driven.
   ===================================================================== */
/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  EngineError,
  GLOBAL_FNS,
  GLOBAL_NAMES,
  V,
  cellText,
  cloneScope,
  deepEqual,
  evalExpr,
  execStmts,
  findTemplateParts,
  fmt,
  idents,
  parseExpr,
  parseProgram,
  quoteChar,
  renderTemplate,
  stmtNodes,
  truthy,
  writtenNames,
  Env,
} from "./expr";
import type {
  InputSpec,
  IntroInput,
  MarkSpec,
  ProblemSpec,
  StructView,
  StructureSpec,
  Trace,
  TraceFlowEdge,
  TraceMark,
  TraceRow,
  TraceStep,
} from "./types";

export const DEFAULT_MAX_STEPS = 6000;
export const HARD_MAX_STEPS = 20000;
export const MAX_ARRAY_CELLS = 64;
export const MAX_GRID = { rows: 16, cols: 20 };
export const MAX_COLLECTION = 48;

/* ------------------------------ inputs ------------------------------ */
export function coerceInput(inputs: InputSpec[], raw: Record<string, unknown>): Record<string, V> {
  const out: Record<string, V> = {};
  for (const inp of inputs) {
    const v = raw?.[inp.name];
    const bad = (why: string) => {
      throw new EngineError(`Input "${inp.name}" (${inp.type}): ${why}`);
    };
    if (v === undefined || v === null) bad("missing");
    const isInt = (x: unknown) => typeof x === "number" && Number.isFinite(x);
    switch (inp.type) {
      case "string": if (typeof v !== "string") bad("expected a string"); break;
      case "int": if (!isInt(v)) bad("expected a number"); break;
      case "int[]": if (!Array.isArray(v) || !v.every(isInt)) bad("expected a list of numbers"); break;
      case "string[]": if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) bad("expected a list of strings"); break;
      case "int[][]":
        if (!Array.isArray(v) || !v.every((r) => Array.isArray(r) && r.every(isInt))) bad("expected a list of lists of numbers");
        break;
      case "string[][]":
        if (!Array.isArray(v) || !v.every((r) => Array.isArray(r) && r.every((x) => typeof x === "string"))) bad("expected a list of lists of strings");
        break;
    }
    out[inp.name] = JSON.parse(JSON.stringify(v));
  }
  return out;
}
/** Parses the text a human typed in a custom-input box. */
export function parseInputText(type: InputSpec["type"], text: string): unknown {
  const t = text.trim();
  switch (type) {
    case "string": return text;
    case "int": {
      const n = Number(t);
      if (t === "" || !Number.isFinite(n)) throw new EngineError("enter a number");
      return n;
    }
    case "int[]": case "string[]": {
      if (t.startsWith("[")) return JSON.parse(t);
      const parts = t.split(/[\s,]+/).filter(Boolean);
      return type === "int[]" ? parts.map(Number) : parts;
    }
    default: return JSON.parse(t);
  }
}

/* ------------------------------ edge classification ------------------------------ */
export function classifyEdges(spec: ProblemSpec): TraceFlowEdge[] {
  const start = spec.flow.nodes.find((n) => n.type === "start")!;
  const out = new Map<string, number[]>();
  spec.flow.edges.forEach((e, i) => out.set(e.from, [...(out.get(e.from) || []), i]));
  const state = new Map<string, number>();
  const back = new Set<number>();
  const dfs = (id: string) => {
    state.set(id, 1);
    for (const ei of out.get(id) || []) {
      const to = spec.flow.edges[ei].to;
      if (state.get(to) === 1) back.add(ei);
      else if (!state.has(to)) dfs(to);
    }
    state.set(id, 2);
  };
  dfs(start.id);
  return spec.flow.edges.map((e, i) => ({ from: e.from, to: e.to, label: (e.label || "").toUpperCase(), back: back.has(i) }));
}

/* ------------------------------ views ------------------------------ */
const toNum = (v: V): number | null => (typeof v === "number" && Number.isInteger(v) ? v : null);
function evalSafe(src: string, env: Env, warn: (m: string) => void): V {
  try {
    return evalExpr(src, env);
  } catch (e) {
    warn(`"${src}": ${(e as Error).message}`);
    return null;
  }
}
function asCells(v: V, id: string): V[] {
  const a = typeof v === "string" ? [...v] : v;
  if (!Array.isArray(a)) throw new EngineError(`Structure "${id}": source must be a string or list`);
  return a;
}
function buildView(st: StructureSpec, env: Env, warn: (m: string) => void): StructView {
  const src = evalExpr(st.source, env);
  const chips = (st.chips || []).map((c) => renderTemplate(c, env, "display", warn));
  switch (st.kind) {
    case "array": {
      const cells = asCells(src, st.id);
      if (cells.length > MAX_ARRAY_CELLS) throw new EngineError(`Structure "${st.id}" has ${cells.length} cells (max ${MAX_ARRAY_CELLS})`);
      return {
        kind: "array",
        cells: cells.map(cellText),
        pointers: (st.pointers || []).map((p) => ({ label: p.label, v: toNum(evalSafe(p.expr, env, warn)) })),
        ranges: (st.ranges || []).map((r) => ({
          from: toNum(evalSafe(r.from, env, warn)) ?? 0,
          to: toNum(evalSafe(r.to, env, warn)) ?? -1,
          tone: r.tone || "cyan",
          style: r.style || "box",
          caption: r.caption ? renderTemplate(r.caption, env, "display", warn) : "",
        })),
        chips,
      };
    }
    case "grid": {
      if (!Array.isArray(src)) throw new EngineError(`Structure "${st.id}": source must be a list of rows`);
      const rows = src.map((r: V) => asCells(r, st.id).map(cellText));
      const nc = Math.max(0, ...rows.map((r: string[]) => r.length));
      if (rows.length > MAX_GRID.rows || nc > MAX_GRID.cols) throw new EngineError(`Structure "${st.id}" is ${rows.length}×${nc} (max ${MAX_GRID.rows}×${MAX_GRID.cols})`);
      return {
        kind: "grid",
        cells: rows,
        rowPointers: (st.rowPointers || []).map((p) => ({ label: p.label, v: toNum(evalSafe(p.expr, env, warn)) })),
        colPointers: (st.colPointers || []).map((p) => ({ label: p.label, v: toNum(evalSafe(p.expr, env, warn)) })),
        cursors: (st.cursors || []).map((c) => ({ label: c.label, r: toNum(evalSafe(c.row, env, warn)), c: toNum(evalSafe(c.col, env, warn)) })),
        chips,
      };
    }
    default: {
      let items: { id: string; k: string | null; t: string }[];
      if (st.kind === "set") {
        if (!(src instanceof Set)) throw new EngineError(`Structure "${st.id}": source must be a set`);
        items = [...src].map((x) => ({ id: fmt(x), k: null, t: cellText(x) }));
      } else if (st.kind === "map") {
        if (!(src instanceof Map)) throw new EngineError(`Structure "${st.id}": source must be a map`);
        items = [...src].map(([k, x]) => ({ id: fmt(k), k: cellText(k), t: cellText(x) }));
      } else {
        if (!Array.isArray(src)) throw new EngineError(`Structure "${st.id}": source must be a list`);
        items = src.map((x: V, i: number) => ({ id: String(i), k: null, t: cellText(x) }));
      }
      if (items.length > MAX_COLLECTION) {
        chips.push(`+${items.length - MAX_COLLECTION} more not drawn`);
        items = st.kind === "stack" || st.kind === "queue" ? items.slice(-MAX_COLLECTION) : items.slice(0, MAX_COLLECTION);
      }
      return { kind: st.kind, items, chips };
    }
  }
}
function buildViews(spec: ProblemSpec, env: Env, warn: (m: string) => void): Record<string, StructView> {
  const out: Record<string, StructView> = {};
  for (const s of spec.structures) out[s.id] = buildView(s, env, warn);
  return out;
}

function resolveMarks(spec: ProblemSpec, marks: MarkSpec[], env: Env, before: Record<string, StructView>, warn: (m: string) => void): TraceMark[] {
  const out: TraceMark[] = [];
  for (const m of marks) {
    const st = spec.structures.find((s) => s.id === m.on)!;
    const tone = m.tone || "focus";
    const note = m.note ? renderTemplate(m.note, env, "display", warn) : undefined;
    try {
      if (st.kind === "array" || st.kind === "stack" || st.kind === "queue") {
        const at = m.at ? evalExpr(m.at, env) : null;
        for (const i of Array.isArray(at) ? at : [at]) if (typeof i === "number" && Number.isInteger(i) && i >= 0) out.push({ on: m.on, idx: i, tone, note });
      } else if (st.kind === "set" || st.kind === "map") {
        const id = fmt(evalExpr(m.item || "null", env));
        const bv = before[m.on];
        out.push({ on: m.on, item: id, tone, note, found: !!bv && bv.kind !== "array" && bv.kind !== "grid" && bv.items.some((x) => x.id === id) });
      } else {
        const r = evalExpr(m.row || "-1", env),
          c = evalExpr(m.col || "-1", env);
        if (typeof r === "number" && typeof c === "number" && r >= 0 && c >= 0) out.push({ on: m.on, cell: [r, c], tone, note });
      }
    } catch (e) {
      warn(`focus mark on "${m.on}": ${(e as Error).message}`);
    }
  }
  return out;
}

/* ------------------------------ static helpers ------------------------------ */
function exprIdents(src: string): Set<string> {
  return idents(parseExpr(src)).vars;
}
function structDeps(s: StructureSpec): Set<string> {
  const srcs: string[] = [s.source, ...(s.chips || [])];
  if (s.kind === "array") {
    (s.pointers || []).forEach((p) => srcs.push(p.expr));
    (s.ranges || []).forEach((r) => srcs.push(r.from, r.to, ...(r.caption ? [r.caption] : [])));
  } else if (s.kind === "grid") {
    [...(s.rowPointers || []), ...(s.colPointers || [])].forEach((p) => srcs.push(p.expr));
    (s.cursors || []).forEach((c) => srcs.push(c.row, c.col));
  }
  const out = new Set<string>();
  for (const x of srcs) {
    try {
      for (const f of findTemplateParts(`\${${x}}`)) if (f.expr) exprIdents(f.expr).forEach((i) => out.add(i));
    } catch {
      /* validation reports it */
    }
  }
  return out;
}
const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/* ------------------------------ the run ------------------------------ */
export function runTrace(spec: ProblemSpec, rawInput: Record<string, unknown>, opts: { maxSteps?: number } = {}): Trace {
  const input = coerceInput(spec.inputs, rawInput);
  const maxSteps = Math.max(1, Math.min(opts.maxSteps ?? spec.limits?.maxSteps ?? DEFAULT_MAX_STEPS, HARD_MAX_STEPS));
  const warnings: string[] = [];
  let ctx = "";
  const warn = (m: string) => {
    const w = `${ctx ? ctx + ": " : ""}${m}`;
    if (warnings.length < 40 && !warnings.includes(w)) warnings.push(w);
  };
  const scope: Record<string, V> = cloneScope(input);
  const envOf = (extra?: Record<string, V>, old?: Record<string, V>): Env => ({ vars: scope, old, extra });
  for (const v of spec.vars) {
    ctx = `var ${v.name}`;
    scope[v.name] = evalExpr(v.init, envOf());
  }
  const visible = [...new Set([...spec.inputs.map((i) => i.name), ...spec.vars.filter((v) => !v.hidden).map((v) => v.name)])];
  const nodes = new Map(spec.flow.nodes.map((n) => [n.id, n]));
  const edgeInfo = classifyEdges(spec);
  const outEdges = (id: string) => spec.flow.edges.map((e, i) => ({ e, info: edgeInfo[i] })).filter((x) => x.e.from === id);
  const deps = new Map(spec.structures.map((s) => [s.id, structDeps(s)]));
  const table = spec.table;

  const chipText = (name: string, val: V) => {
    let t: string;
    if (typeof val === "string") t = quoteChar(val.length > 24 ? val.slice(0, 23) + "…" : val);
    else if (Array.isArray(val) && val.length && Array.isArray(val[0])) t = `grid ${val.length}×${val[0].length}`;
    else t = fmt(val);
    return `${name} = ${t.length > 40 ? t.slice(0, 39) + "…" : t}`;
  };
  const stripOf = (sc: Record<string, V>) => visible.map((k) => ({ k, t: chipText(k, sc[k]) }));

  ctx = "initial views";
  const initialViews = buildViews(spec, envOf(), warn);
  let prevViews = initialViews;
  const steps: TraceStep[] = [];
  const rows: TraceRow[] = [];
  let prev: string | null = null;
  let iter = 0;
  let pc = spec.flow.nodes.find((n) => n.type === "start")!.id;
  let output: V = null;

  for (;;) {
    if (steps.length >= maxSteps) throw new EngineError(`Exceeded the ${maxSteps}-step limit (infinite loop, or input too large for a walkthrough)`);
    const node = nodes.get(pc)!;
    ctx = `node ${node.id}`;
    if (table && node.id === table.iterationNode) iter++;
    const old = cloneScope(scope);
    const strip = stripOf(old);
    let yes = false;
    try {
      if (node.type === "process" || node.type === "start") for (const s of node.do || []) execStmts(s, envOf(undefined, old));
      else if (node.type === "decision") yes = truthy(evalExpr(node.test!, envOf(undefined, old)));
      else if (node.type === "end") output = evalExpr(node.ret!, envOf(undefined, old));
    } catch (e) {
      throw new EngineError(`In node "${node.id}" (${node.label}), step ${steps.length + 1}: ${(e as Error).message}`);
    }
    const ans = node.type === "decision" ? (yes ? "YES" : "NO") : "";
    const env = envOf({ ans, yes }, old);
    const evaluate = {
      symbolic: squash(renderTemplate(node.ask, env, "display", warn)),
      substituted: squash(renderTemplate(node.values, env, "display", warn)),
      result: squash(renderTemplate(node.result ?? (node.type === "decision" ? "${ans}" : node.type === "end" ? "answer = ${str(" + (node.ret || "null") + ")}" : "done"), env, "display", warn)),
    };
    const views = buildViews(spec, env, warn);
    const marks = resolveMarks(spec, node.focus || [], env, prevViews, warn);

    /* where the camera goes to look at the data */
    const touched = new Set<string>();
    const readIds = new Set<string>();
    for (const s of node.do || []) {
      const prog = parseProgram(s);
      prog.forEach((p) => {
        writtenNames(p).forEach((w) => touched.add(w));
        stmtNodes(p).forEach((n) => idents(n).vars.forEach((i) => readIds.add(i)));
      });
    }
    if (node.test) exprIdents(node.test).forEach((i) => (touched.add(i), readIds.add(i)));
    if (node.ret) exprIdents(node.ret).forEach((i) => readIds.add(i));
    let destination = node.show || "";
    if (!destination) {
      if (node.type === "end") destination = "answer";
      else if (table && node.id === table.recordAt) destination = "table";
      else if (marks.length) destination = marks[0].on;
      else {
        let bestScore = 0;
        destination = spec.structures[0]?.id || "answer";
        for (const s of spec.structures) {
          const d = deps.get(s.id)!;
          const score = [...touched].filter((t) => d.has(t)).length * 3 + [...readIds].filter((t) => d.has(t)).length;
          if (score > bestScore) {
            bestScore = score;
            destination = s.id;
          }
        }
      }
    }
    const highlightCells = visible.filter((v) => readIds.has(v) || touched.has(v));

    /* narration — defaults are derived deterministically from the node + edge */
    const inEdge = prev ? outEdges(prev).find((x) => x.e.to === node.id) : null;
    const sayR = (t: string) => squash(renderTemplate(t, env, "say", warn));
    const say = {
      travel: inEdge?.e.say ? sayR(inEdge.e.say) : "",
      ask: node.say?.ask ? sayR(node.say.ask) : "",
      values: node.say?.values ? sayR(node.say.values) : "",
      verdict: node.say?.verdict ? sayR(node.say.verdict) : "",
      data: node.say?.data ? sayR(node.say.data) : "",
    };

    let iterationEnd = false;
    if (table && node.id === table.recordAt) {
      iterationEnd = true;
      const cells = table.columns.map((c) => {
        try {
          return fmt(evalExpr(c.expr, env));
        } catch (e) {
          warn(`table column "${c.h}": ${(e as Error).message}`);
          return "?";
        }
      });
      let star = false;
      try {
        star = !!table.starWhen && truthy(evalExpr(table.starWhen, env));
      } catch (e) {
        warn(`table starWhen: ${(e as Error).message}`);
      }
      rows.push({ i: iter, cells, star });
    }

    steps.push({
      id: steps.length,
      node: node.id,
      prev,
      iteration: node.type === "start" || node.type === "end" || iter === 0 ? null : iter - 1,
      title: node.label,
      destination,
      strip,
      highlightCells,
      evaluate,
      verdict: node.type === "decision" ? (yes ? "yes" : "no") : null,
      marks,
      iterationEnd,
      say,
      views,
    });
    prevViews = views;
    prev = node.id;
    if (node.type === "end") break;
    const outs = outEdges(node.id);
    const next = node.type === "decision" ? outs.find((x) => x.info.label === (yes ? "YES" : "NO")) : outs[0];
    if (!next) throw new EngineError(`Node "${node.id}" has no outgoing edge for ${yes ? "YES" : "NO"}`);
    pc = next.e.to;
  }

  /* intro / answer cards */
  const intro: IntroInput[] = spec.inputs.map((inp) => {
    const v = input[inp.name];
    const label = inp.label || inp.name;
    if (typeof v === "string") return { name: inp.name, label, kind: "tiles", cells: [...v].map(cellText) };
    if (Array.isArray(v) && v.length && Array.isArray(v[0])) return { name: inp.name, label, kind: "grid", grid: v.map((r: V[]) => r.map(cellText)) };
    if (Array.isArray(v)) return { name: inp.name, label, kind: "tiles", cells: v.map(cellText) };
    return { name: inp.name, label, kind: "scalar", text: fmt(v) };
  });
  const finalEnv = envOf({ ans: "", yes: false }, undefined);
  ctx = "answer";
  const outputText = output === "" ? "“”" : fmt(output);
  let tiles: Trace["answer"]["tiles"];
  if (spec.answer?.range) {
    const r = spec.answer.range;
    const v = steps[steps.length - 1].views[r.on];
    if (v && v.kind === "array") tiles = { on: r.on, cells: v.cells, from: toNum(evalSafe(r.from, finalEnv, warn)) ?? 0, to: toNum(evalSafe(r.to, finalEnv, warn)) ?? -1 };
  }
  const answer = { value: outputText, caption: spec.answer?.caption ? squash(renderTemplate(spec.answer.caption, finalEnv, "display", warn)) : "", tiles };
  const exp = spec.examples.find((e) => JSON.stringify(e.input) === JSON.stringify(rawInput));

  return {
    version: 4,
    problem: spec.problem,
    input,
    output,
    outputText,
    expected: exp?.expected,
    matchesExpected: exp ? deepEqual(output, exp.expected) : null,
    flow: {
      nodes: spec.flow.nodes.map((n) => ({ id: n.id, type: n.type, label: n.label })),
      edges: edgeInfo,
    },
    structures: spec.structures.map((s) => ({ id: s.id, kind: s.kind, title: s.title })),
    intro,
    initialViews,
    steps,
    table: table ? { columns: table.columns.map((c) => ({ h: c.h, w: c.w || 0 })), rows } : null,
    answer,
    warnings,
    stats: { steps: steps.length, iterations: iter },
  };
}

/* ------------------------------ validation ------------------------------ */
const ID_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TYPES = ["string", "int", "int[]", "string[]", "int[][]", "string[][]"];
export interface ValidationResult {
  ok: boolean;
  errors: string[];
  spec: ProblemSpec | null;
  runs: { name: string; ok: boolean; steps: number; error?: string }[];
}
/** Structural + semantic validation. Pure: it never trusts the JSON it is given. */
export function validateSpec(raw: unknown, opts: { runExamples?: boolean } = {}): ValidationResult {
  const errors: string[] = [];
  const err = (m: string) => errors.length < 60 && errors.push(m);
  const runs: ValidationResult["runs"] = [];
  const s = raw as ProblemSpec;
  if (!s || typeof s !== "object") return { ok: false, errors: ["Spec must be a JSON object"], spec: null, runs };
  if (s.schema !== 1) err('"schema" must be 1');
  const p = s.problem;
  if (!p || typeof p.title !== "string" || !p.title) err("problem.title is required");
  if (!p || !["Easy", "Medium", "Hard"].includes(p.difficulty)) err('problem.difficulty must be "Easy" | "Medium" | "Hard"');
  if (!p || typeof p.goal !== "string") err("problem.goal (one or two sentences) is required");
  if (p && (typeof p.id !== "number" && typeof p.id !== "string")) err("problem.id (LeetCode number) is required");
  if (!Array.isArray(s.inputs) || !s.inputs.length) err("inputs must be a non-empty list");
  if (!Array.isArray(s.vars)) err("vars must be a list");
  if (!Array.isArray(s.structures) || !s.structures.length) err("structures must be a non-empty list");
  if (!s.flow || !Array.isArray(s.flow.nodes) || !Array.isArray(s.flow.edges)) err("flow.nodes and flow.edges are required");
  if (!Array.isArray(s.examples) || !s.examples.length) err("examples must contain at least one case");
  if (errors.length) return { ok: false, errors, spec: null, runs };

  const names = new Set<string>();
  for (const i of s.inputs) {
    if (!ID_RE.test(i.name || "")) err(`input name "${i.name}" is not a valid identifier`);
    if (!TYPES.includes(i.type)) err(`input "${i.name}": type must be one of ${TYPES.join(", ")}`);
    if (names.has(i.name) || GLOBAL_NAMES.has(i.name)) err(`input name "${i.name}" is duplicated or reserved`);
    names.add(i.name);
  }
  for (const v of s.vars) {
    if (!ID_RE.test(v.name || "")) err(`var name "${v.name}" is not a valid identifier`);
    if (names.has(v.name) || GLOBAL_NAMES.has(v.name)) err(`var name "${v.name}" is duplicated or reserved`);
    names.add(v.name);
  }
  const known = new Set([...names, ...GLOBAL_NAMES]);
  const checkExpr = (src: unknown, where: string, allowAssign = false) => {
    if (typeof src !== "string" || !src.trim()) return err(`${where}: expression is missing`);
    try {
      if (allowAssign) {
        for (const st of parseProgram(src)) {
          for (const n of stmtNodes(st)) {
            const { vars, fns } = idents(n);
            vars.forEach((x) => !known.has(x) && err(`${where}: unknown name "${x}" in \`${src}\``));
            fns.forEach((x) => !GLOBAL_FNS[x] && err(`${where}: unknown function "${x}()" in \`${src}\``));
          }
          writtenNames(st).forEach((w) => !names.has(w) && err(`${where}: assigns to undeclared variable "${w}"`));
        }
      } else {
        const { vars, fns } = idents(parseExpr(src));
        vars.forEach((x) => !known.has(x) && err(`${where}: unknown name "${x}" in \`${src}\``));
        fns.forEach((x) => !GLOBAL_FNS[x] && err(`${where}: unknown function "${x}()" in \`${src}\``));
      }
    } catch (e) {
      err(`${where}: ${(e as Error).message}`);
    }
  };
  const checkTpl = (src: unknown, where: string) => {
    if (typeof src !== "string") return err(`${where}: text is missing`);
    try {
      for (const part of findTemplateParts(src)) if (part.expr !== undefined) checkExpr(part.expr, `${where} \${…}`);
    } catch (e) {
      err(`${where}: ${(e as Error).message}`);
    }
  };
  s.vars.forEach((v) => checkExpr(v.init, `var ${v.name}.init`));

  const sids = new Set<string>();
  const sKind = new Map<string, string>();
  for (const st of s.structures) {
    if (!ID_RE.test(st.id || "") || sids.has(st.id) || st.id === "table" || st.id === "answer") err(`structure id "${st.id}" is invalid or duplicated`);
    sids.add(st.id);
    sKind.set(st.id, st.kind);
    if (!["array", "grid", "set", "map", "stack", "queue"].includes(st.kind)) err(`structure "${st.id}": unknown kind "${st.kind}"`);
    if (typeof st.title !== "string") err(`structure "${st.id}": title is required`);
    checkExpr(st.source, `structure ${st.id}.source`);
    (st.chips || []).forEach((c, i) => checkTpl(c, `structure ${st.id}.chips[${i}]`));
    if (st.kind === "array") {
      (st.pointers || []).forEach((q, i) => (checkExpr(q.expr, `structure ${st.id}.pointers[${i}]`), typeof q.label !== "string" && err(`structure ${st.id}.pointers[${i}].label missing`)));
      (st.ranges || []).forEach((r, i) => (checkExpr(r.from, `structure ${st.id}.ranges[${i}].from`), checkExpr(r.to, `structure ${st.id}.ranges[${i}].to`), r.caption && checkTpl(r.caption, `structure ${st.id}.ranges[${i}].caption`)));
    }
    if (st.kind === "grid") {
      [...(st.rowPointers || []), ...(st.colPointers || [])].forEach((q, i) => checkExpr(q.expr, `structure ${st.id}.pointer[${i}]`));
      (st.cursors || []).forEach((c, i) => (checkExpr(c.row, `structure ${st.id}.cursors[${i}].row`), checkExpr(c.col, `structure ${st.id}.cursors[${i}].col`)));
    }
  }

  const nid = new Set<string>();
  let starts = 0,
    ends = 0;
  if (s.flow.nodes.length > 24) err("flow has more than 24 nodes — simplify the flowchart");
  for (const n of s.flow.nodes) {
    const w = `node "${n.id}"`;
    if (!ID_RE.test(n.id || "") || nid.has(n.id)) err(`${w}: id is invalid or duplicated`);
    nid.add(n.id);
    if (!["start", "process", "decision", "end"].includes(n.type)) err(`${w}: type must be start|process|decision|end`);
    if (typeof n.label !== "string" || !n.label || n.label.length > 18) err(`${w}: label is required (max 18 chars, e.g. "SHRINK L")`);
    if (n.type === "start") starts++;
    if (n.type === "end") ends++;
    checkTpl(n.ask, `${w}.ask`);
    checkTpl(n.values, `${w}.values`);
    if (n.result !== undefined) checkTpl(n.result, `${w}.result`);
    Object.entries(n.say || {}).forEach(([k, v]) => checkTpl(v, `${w}.say.${k}`));
    if (n.type === "decision") checkExpr(n.test, `${w}.test`);
    else if (n.test !== undefined) err(`${w}: only decision nodes have "test"`);
    if (n.type === "end") checkExpr(n.ret, `${w}.ret`);
    if (n.type === "process" || n.type === "start") (n.do || []).forEach((d, i) => checkExpr(d, `${w}.do[${i}]`, true));
    if (n.type === "decision" && n.do?.length) err(`${w}: decision nodes cannot have "do" (put statements in a process node)`);
    if (n.show && n.show !== "table" && n.show !== "answer" && !sids.has(n.show)) err(`${w}: show "${n.show}" is not a structure id`);
    (n.focus || []).forEach((m, i) => {
      const k = sKind.get(m.on);
      if (!k) return err(`${w}.focus[${i}]: unknown structure "${m.on}"`);
      if ((k === "array" || k === "stack" || k === "queue") && !m.at) err(`${w}.focus[${i}]: "${m.on}" is a ${k}, so the mark needs "at"`);
      if ((k === "set" || k === "map") && !m.item) err(`${w}.focus[${i}]: "${m.on}" is a ${k}, so the mark needs "item"`);
      if (k === "grid" && (!m.row || !m.col)) err(`${w}.focus[${i}]: grid marks need "row" and "col"`);
      [m.at, m.item, m.row, m.col].forEach((x) => x && checkExpr(x, `${w}.focus[${i}]`));
      if (m.note) checkTpl(m.note, `${w}.focus[${i}].note`);
    });
  }
  if (starts !== 1) err(`flow needs exactly one "start" node (found ${starts})`);
  if (ends < 1) err('flow needs at least one "end" node');
  const pairs = new Set<string>();
  for (const e of s.flow.edges) {
    if (!nid.has(e.from) || !nid.has(e.to)) err(`edge ${e.from}→${e.to}: unknown node`);
    if (pairs.has(e.from + ">" + e.to)) err(`edge ${e.from}→${e.to} is duplicated`);
    pairs.add(e.from + ">" + e.to);
    if (e.say) checkTpl(e.say, `edge ${e.from}→${e.to}.say`);
  }
  for (const n of s.flow.nodes) {
    const outs = s.flow.edges.filter((e) => e.from === n.id);
    if (n.type === "end" && outs.length) err(`node "${n.id}": end nodes have no outgoing edges`);
    if ((n.type === "start" || n.type === "process") && outs.length !== 1) err(`node "${n.id}": needs exactly 1 outgoing edge (has ${outs.length})`);
    if (n.type === "decision") {
      const l = outs.map((e) => (e.label || "").toUpperCase()).sort().join("/");
      if (l !== "NO/YES") err(`node "${n.id}": a decision needs exactly two outgoing edges labelled "YES" and "NO" (has ${l || "none"})`);
    }
  }
  if (!errors.length) {
    const seen = new Set<string>();
    const stack = [s.flow.nodes.find((n) => n.type === "start")!.id];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      s.flow.edges.filter((e) => e.from === id).forEach((e) => stack.push(e.to));
    }
    s.flow.nodes.forEach((n) => !seen.has(n.id) && err(`node "${n.id}" is unreachable from START`));
  }
  if (s.table) {
    const t = s.table;
    if (!nid.has(t.iterationNode)) err(`table.iterationNode "${t.iterationNode}" is not a node`);
    if (!nid.has(t.recordAt)) err(`table.recordAt "${t.recordAt}" is not a node`);
    if (!Array.isArray(t.columns) || !t.columns.length || t.columns.length > 8) err("table.columns needs 1–8 columns");
    else t.columns.forEach((c) => (typeof c.h !== "string" && err("table column needs an h (header)"), checkExpr(c.expr, `table column "${c.h}"`)));
    if (t.starWhen) checkExpr(t.starWhen, "table.starWhen");
  }
  if (s.answer?.caption) checkTpl(s.answer.caption, "answer.caption");
  if (s.answer?.range) {
    const r = s.answer.range;
    if (sKind.get(r.on) !== "array") err('answer.range.on must be the id of an "array" structure');
    checkExpr(r.from, "answer.range.from");
    checkExpr(r.to, "answer.range.to");
  }
  if (errors.length) return { ok: false, errors, spec: null, runs };

  const spec = s;
  if (opts.runExamples !== false) {
    spec.examples.forEach((ex, i) => {
      const name = ex.name || `example ${i + 1}`;
      try {
        const t = runTrace(spec, ex.input);
        if (!deepEqual(t.output, ex.expected)) {
          runs.push({ name, ok: false, steps: t.steps.length, error: `returned ${fmt(t.output)} but expected ${fmt(ex.expected)}` });
          err(`example "${name}": the flowchart returned ${fmt(t.output)} but expected ${fmt(ex.expected)} — the logic is wrong`);
        } else if (t.warnings.length) {
          runs.push({ name, ok: false, steps: t.steps.length, error: t.warnings[0] });
          err(`example "${name}": ${t.warnings.length} template/expression warning(s), first: ${t.warnings[0]}`);
        } else runs.push({ name, ok: true, steps: t.steps.length });
      } catch (e) {
        runs.push({ name, ok: false, steps: 0, error: (e as Error).message });
        err(`example "${name}": ${(e as Error).message}`);
      }
    });
  }
  return { ok: errors.length === 0, errors, spec: errors.length ? null : spec, runs };
}
