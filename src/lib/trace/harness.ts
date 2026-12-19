/* The robustness harness: runs a spec through the deterministic engine on many seeded
   inputs, checks it against an independent reference solution, and audits every trace. */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { deepEqual } from "./expr";
import { classifyEdges, runTrace, validateSpec } from "./engine";
import type { ProblemSpec, Trace } from "./types";
import { mulberry32, type Reference } from "@/problems/references";

export interface CaseResult {
  size: number;
  seed: number;
  ok: boolean;
  steps: number;
  ms: number;
  error?: string;
}
export interface ProblemReport {
  id: number | string;
  title: string;
  difficulty: string;
  blocks: number;
  validation: { ok: boolean; errors: string[] };
  cases: number;
  passed: number;
  maxSteps: number;
  totalSteps: number;
  maxMs: number;
  deterministic: boolean;
  failures: CaseResult[];
  ok: boolean;
}

/** Structural audit of a single trace. Returns a list of problems (empty = healthy). */
export function auditTrace(spec: ProblemSpec, t: Trace): string[] {
  const bad: string[] = [];
  const edges = classifyEdges(spec);
  const ntype = new Map(spec.flow.nodes.map((n) => [n.id, n.type]));
  if (!t.steps.length) return ["trace has no steps"];
  if (t.steps[0].node !== spec.flow.nodes.find((n) => n.type === "start")!.id) bad.push("first step is not START");
  if (ntype.get(t.steps[t.steps.length - 1].node) !== "end") bad.push("last step is not an END node");
  t.steps.forEach((st, i) => {
    if (st.id !== i) bad.push(`step ${i}: id mismatch`);
    if (i > 0) {
      const p = t.steps[i - 1];
      if (st.prev !== p.node) bad.push(`step ${i}: prev ≠ previous node`);
      const e = edges.find((x) => x.from === p.node && x.to === st.node);
      if (!e) bad.push(`step ${i}: no flow edge ${p.node}→${st.node}`);
      else if (ntype.get(p.node) === "decision" && e.label !== (p.verdict === "yes" ? "YES" : "NO")) bad.push(`step ${i}: took the wrong branch`);
    }
    for (const k of ["travel", "ask", "values", "verdict", "data"] as const) if (!st.say[k] || /\?\s*$/.test("") ) bad.push(`step ${i}: empty narration "${k}"`);
    if (!st.evaluate.symbolic || !st.evaluate.substituted || !st.evaluate.result) bad.push(`step ${i}: empty evaluation line`);
    if (st.destination !== "table" && st.destination !== "answer" && !t.structures.some((s) => s.id === st.destination)) bad.push(`step ${i}: bad destination ${st.destination}`);
    for (const m of st.marks) if (!t.structures.some((s) => s.id === m.on)) bad.push(`step ${i}: mark on unknown structure`);
  });
  const ends = t.steps.filter((s) => s.iterationEnd).length;
  if (t.table && ends !== t.table.rows.length) bad.push(`table has ${t.table.rows.length} rows but ${ends} iteration-end steps`);
  if (t.warnings.length) bad.push(`warnings: ${t.warnings.slice(0, 3).join(" | ")}`);
  try {
    JSON.stringify(t);
  } catch {
    bad.push("trace is not JSON-serialisable");
  }
  return bad;
}

export function stressProblem(spec: ProblemSpec, ref: Reference | undefined, opts: { casesPerSize?: number; sizes?: number[] } = {}): ProblemReport {
  const v = validateSpec(spec);
  const report: ProblemReport = {
    id: spec.problem.id,
    title: spec.problem.title,
    difficulty: spec.problem.difficulty,
    blocks: spec.flow.nodes.length,
    validation: { ok: v.ok, errors: v.errors },
    cases: 0,
    passed: 0,
    maxSteps: 0,
    totalSteps: 0,
    maxMs: 0,
    deterministic: true,
    failures: [],
    ok: false,
  };
  if (!v.ok || !ref) {
    if (!ref) report.validation.errors.push("no reference solution registered for this problem");
    return report;
  }
  const sizes = opts.sizes ?? [1, 3, 5, 7, 10];
  const per = opts.casesPerSize ?? 6;
  for (const size of sizes)
    for (let k = 0; k < per; k++) {
      const seed = size * 1000 + k + 1;
      const input = ref.gen(mulberry32(seed), size);
      const c: CaseResult = { size, seed, ok: false, steps: 0, ms: 0 };
      report.cases++;
      try {
        const t0 = performance.now();
        const t = runTrace(spec, input);
        c.ms = performance.now() - t0;
        c.steps = t.steps.length;
        const want = ref.solve(input);
        const audit = auditTrace(spec, t);
        if (!deepEqual(t.output, want)) c.error = `input ${JSON.stringify(input)} → got ${JSON.stringify(t.output)}, reference says ${JSON.stringify(want)}`;
        else if (audit.length) c.error = `audit: ${audit[0]}`;
        else {
          const again = runTrace(spec, input);
          if (JSON.stringify(again) !== JSON.stringify(t)) {
            report.deterministic = false;
            c.error = "two runs of the same input produced different traces";
          } else c.ok = true;
        }
      } catch (e) {
        c.error = `input ${JSON.stringify(input)} → ${(e as Error).message}`;
      }
      if (c.ok) report.passed++;
      else report.failures.push(c);
      report.maxSteps = Math.max(report.maxSteps, c.steps);
      report.totalSteps += c.steps;
      report.maxMs = Math.max(report.maxMs, c.ms);
    }
  report.ok = report.validation.ok && report.passed === report.cases && report.deterministic;
  return report;
}
