import fs from "fs";
import path from "path";
import { execFileSync } from "child_process";
import { compileJsToSpec } from "./js-to-spec.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const AGNES_URL = "https://apihub.agnes-ai.com/v1/chat/completions";
const MODEL = process.env.AGNES_MODEL || "agnes-3.0-flash";
const KEY_PATH = process.env.AGNES_KEY_PATH || "/home/vishal/dev/youtube/content-generation/ai-video-test-1/.secrets/agnes-api-key";
const API_KEY = (process.env.AGNES_API_KEY || fs.readFileSync(KEY_PATH, "utf8")).trim();

function loadEngine() {
  const out = "/tmp/tv-engine-cli.mjs";
  execFileSync(path.join(ROOT, "node_modules/.bin/esbuild"), [
    path.join(ROOT, "src/lib/trace/engine.ts"),
    "--bundle", "--platform=node", "--format=esm", `--outfile=${out}`,
  ]);
  return import(out);
}

async function callAgnesRaw(messages) {
  const res = await fetch(AGNES_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, temperature: 0.1, messages }),
  });
  if (!res.ok) throw new Error(`Agnes HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || "").trim();
}

async function callAgnes(messages) {
  let raw = await callAgnesRaw(messages);
  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first >= 0 && last > first) raw = raw.slice(first, last + 1);
  return JSON.parse(raw.replace(/\\\$/g, "$"));
}

function testJsInNode(code, inputs, examples) {
  const argNames = inputs.map((i) => i.name);
  const fn = new Function(...argNames, `${code}\nreturn solve(${argNames.join(", ")});`);
  for (const ex of examples) {
    const args = argNames.map((k) => structuredClone(ex.input[k]));
    const got = fn(...args);
    if (JSON.stringify(got) !== JSON.stringify(ex.expected)) {
      return `Example ${JSON.stringify(ex.input)}: got ${JSON.stringify(got)}, expected ${JSON.stringify(ex.expected)}`;
    }
  }
  return null;
}

export async function generateSpecStaged(problemPrompt, outFile) {
  const { validateSpec } = await loadEngine();
  const sys = "You output ONLY strict valid JSON. No markdown fences, no prose.";

  // STAGE 1: AI writes metadata JSON + plain JS `solve(...)` and we verify it directly in Node
  console.log("[Stage 1/3] Generating & testing standard JS solution...");
  const meta = await callAgnes([
    { role: "system", content: sys },
    {
      role: "user",
      content: `Extract problem metadata and >= 3 examples for: ${problemPrompt}\nMake Example 1 a non-trivial case that exercises loops, branches, and edge cases (avoid trivial immediate-return cases as Example 1).\nReturn ONLY JSON:\n{\n  "problem": { "id": <number>, "title": "<str>", "difficulty": "Easy"|"Medium"|"Hard", "goal": "<1 sentence>" },\n  "inputs": [{ "name": "<arg>", "type": "int[]"|"string"|... }],\n  "examples": [{ "name": "Example 1", "input": {...}, "expected": ... }, ...]\n}`,
    },
  ]);

  const codeMsgs = [
    { role: "system", content: "You write clean, minimal JavaScript. Output ONLY a single ```js code block containing `function solve(...)`." },
    {
      role: "user",
      content: `Write \`function solve(${meta.inputs.map((i) => i.name).join(", ")})\` for ${meta.problem.title}: ${meta.problem.goal}\nUse simple for/while loops, no helper functions, no recursion.`,
    },
  ];

  let code = null;
  for (let a = 1; a <= 6; a++) {
    const raw = await callAgnesRaw(codeMsgs);
    const m = raw.match(/```(?:js|javascript)?\s*([\s\S]*?)```/i);
    const candCode = (m ? m[1] : raw).trim();
    try {
      const err = testJsInNode(candCode, meta.inputs, meta.examples);
      if (!err) {
        code = candCode;
        console.log(`  Stage 1 PASSED on attempt ${a} (${meta.examples.length} examples verified in Node)`);
        break;
      }
      console.log(`  Attempt ${a} failed: ${err}`);
      codeMsgs.push({ role: "assistant", content: raw });
      codeMsgs.push({ role: "user", content: `Your solve() failed: ${err}. Fix it and output ONLY \`\`\`js ... \`\`\`.` });
    } catch (e) {
      console.log(`  Attempt ${a} runtime error: ${e.message}`);
      codeMsgs.push({ role: "assistant", content: raw });
      codeMsgs.push({ role: "user", content: `Runtime error: ${e.message}. Fix it and output ONLY \`\`\`js ... \`\`\`.` });
    }
  }
  if (!code) throw new Error("Stage 1 failed to produce a working JS solution.");
  const s1 = { ...meta, code };

  // STAGE 2: 100% deterministic AST -> ProblemSpec compiler (zero AI!)
  console.log("[Stage 2/3] Compiling JS AST -> ProblemSpec deterministically...");
  const { runTrace } = await loadEngine();
  const spec = compileJsToSpec(s1);
  // Put the example that covers the most unique nodes + edges first as examples[0]
  if (spec.examples.length > 1) {
    const scored = spec.examples.map((ex, idx) => {
      try {
        const tr = runTrace(spec, ex.input);
        const cov = new Set();
        tr.steps.forEach((st) => {
          cov.add(st.node);
          if (st.prev) cov.add(`${st.prev}>${st.node}`);
        });
        return { ex, idx, cov: cov.size, steps: tr.steps.length };
      } catch {
        return { ex, idx, cov: -1, steps: 0 };
      }
    });
    scored.sort((a, b) => b.cov - a.cov || a.steps - b.steps);
    spec.examples = scored.map((s) => s.ex);
    console.log(`  Best coverage example: #${scored[0].idx + 1} (${scored[0].cov} unique nodes+edges, ${scored[0].steps} steps)`);
  }
  const v = validateSpec(spec);
  if (!v.ok) {
    console.error("Compiler validation errors:", v.errors, v.runs);
    throw new Error("Compiled spec failed validateSpec: " + v.errors.join("; "));
  }
  console.log(`  Stage 2 PASSED! (${spec.flow.nodes.length} nodes, ${spec.flow.edges.length} edges, ${v.runs.map((r) => `${r.got}==${r.expected}`).join(", ")})`);

  // STAGE 3: AI writes ONLY human intuition narration (say.values / say.verdict)
  console.log("[Stage 3/3] Generating intuition narration...");
  const sayMap = await callAgnes([
    { role: "system", content: sys },
    {
      role: "user",
      content: `Write short, clear, human narration for the key blocks of this verified flowchart.\nProblem: ${spec.problem.title} — ${spec.problem.goal}\nNodes: ${JSON.stringify(spec.flow.nodes.map((n) => ({ id: n.id, type: n.type, label: n.label, do: n.do, test: n.test, ret: n.ret })), null, 2)}\n\nReturn ONLY a JSON object mapping meaningful node IDs (start, main algorithm step, return) to { "values": "...", "verdict"?: "..." }.\nOmit loop counter increments (inc_*) and loop condition checks (loop_*) so they stay silent.\nExplain WHY (the intuition), not raw variable math. Never escape "$".`,
    },
  ]);

  for (const n of spec.flow.nodes) {
    if (sayMap[n.id] && typeof sayMap[n.id] === "object") {
      n.say = {};
      if (typeof sayMap[n.id].values === "string") n.say.values = sayMap[n.id].values;
      if (typeof sayMap[n.id].verdict === "string") n.say.verdict = sayMap[n.id].verdict;
    }
  }
  const finalV = validateSpec(spec);
  if (!finalV.ok) throw new Error("Stage 3 broke validateSpec: " + finalV.errors.join("; "));

  fs.writeFileSync(outFile, JSON.stringify(spec, null, 2));
  console.log(`Saved 100% verified spec to ${outFile}`);
  return spec;
}

if (process.argv[2]) {
  const out = process.argv[3] || path.join(ROOT, "src/problems/generated.json");
  await generateSpecStaged(process.argv[2], out);
}
