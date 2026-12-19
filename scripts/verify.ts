import { SEED_PROBLEMS } from "../src/problems";
import { REFERENCES } from "../src/problems/references";
import { stressProblem } from "../src/lib/trace/harness";

let bad = 0;
console.log("id    title                                   blk  cases  pass  maxSteps  avgSteps  maxMs  det  result");
for (const spec of SEED_PROBLEMS) {
  const ref = REFERENCES.find((r) => r.id === Number(spec.problem.id));
  const r = stressProblem(spec, ref);
  console.log(
    `${String(r.id).padEnd(5)} ${r.title.slice(0, 38).padEnd(39)} ${String(r.blocks).padStart(3)}  ${String(r.cases).padStart(5)}  ${String(r.passed).padStart(4)}  ${String(r.maxSteps).padStart(8)}  ${String(Math.round(r.totalSteps / Math.max(1, r.cases))).padStart(8)}  ${r.maxMs.toFixed(1).padStart(5)}  ${r.deterministic ? "yes" : "NO "}  ${r.ok ? "OK" : "FAIL"}`
  );
  if (!r.ok) {
    bad++;
    r.validation.errors.slice(0, 8).forEach((e) => console.log("   validation:", e));
    r.failures.slice(0, 3).forEach((f) => console.log(`   size ${f.size} seed ${f.seed}: ${f.error}`));
  }
}

/* ---- negative tests: the engine must REJECT broken specs (this is what makes AI output safe) ---- */
import { validateSpec, runTrace } from "../src/lib/trace/engine";
import { lc003 } from "../src/problems/lc003";
const clone = () => JSON.parse(JSON.stringify(lc003));
const neg: [string, (s: any) => void, RegExp][] = [
  ["wrong logic (best = min)", (s) => { s.flow.nodes.find((n: any) => n.id === "update").do[2] = "best = min(best, R - L + 1)"; }, /logic is wrong|expected/],
  ["unknown variable", (s) => { s.flow.nodes.find((n: any) => n.id === "expand").do[1] = "ch = s[Q]"; }, /unknown name/],
  ["assign to undeclared var", (s) => { s.flow.nodes.find((n: any) => n.id === "expand").do.push("zzz = 1"); }, /undeclared/],
  ["decision missing NO edge", (s) => { s.flow.edges = s.flow.edges.filter((e: any) => !(e.from === "dup" && e.label === "NO")); }, /YES" and "NO"/],
  ["unreachable node", (s) => { s.flow.nodes.push({ id: "orphan", type: "process", label: "ORPHAN", do: [], ask: "x", values: "x" }); s.flow.edges.push({ from: "orphan", to: "end" }); }, /unreachable/],
  ["syntax error", (s) => { s.flow.nodes.find((n: any) => n.id === "dup").test = "seen.has(ch"; }, /Expected/],
  ["forbidden function", (s) => { s.flow.nodes.find((n: any) => n.id === "dup").test = "eval('1')"; }, /unknown function/],
  ["index out of range", (s) => { s.flow.nodes.find((n: any) => n.id === "expand").do[1] = "ch = s[R + 100]"; }, /out of range/],
];
let nbad = 0;
for (const [name, mutate, re] of neg) {
  const s = clone();
  mutate(s);
  const v = validateSpec(s);
  const hit = !v.ok && v.errors.some((e) => re.test(e));
  if (!hit) nbad++;
  console.log(`  negative: ${name.padEnd(28)} ${hit ? "rejected ✔" : "NOT REJECTED ✘ " + JSON.stringify(v.errors.slice(0, 2))}`);
}
{
  const s = clone();
  s.flow.edges.find((e: any) => e.from === "more" && e.label === "YES").to = "update";
  const v = validateSpec(s, { runExamples: false });
  let msg = "";
  try { runTrace(v.spec ?? s, { s: "abc" }, { maxSteps: 500 }); } catch (e) { msg = (e as Error).message; }
  const hit = /limit/.test(msg);
  if (!hit) nbad++;
  console.log(`  negative: ${"infinite loop".padEnd(28)} ${hit ? "stopped by step limit ✔" : "NOT STOPPED ✘ " + msg}`);
}
const bigS = "ab".repeat(40);
try { runTrace(lc003, { s: bigS }); console.log("  negative: oversized input           ran (80 chars)"); } catch (e) { console.log("  negative: oversized input           rejected ✔ —", (e as Error).message.slice(0, 80)); }
bad += nbad;
console.log(bad ? `\n${bad} check(s) FAILED` : "\nAll problems verified, all broken specs rejected ✔");
process.exit(bad ? 1 : 0);
