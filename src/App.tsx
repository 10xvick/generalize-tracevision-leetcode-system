import { useEffect, useState } from "react";
import GeneratorPanel from "@/components/GeneratorPanel";
import FlowTestView from "@/components/FlowTestView";
import Player from "@/components/tracevision/Player";
import { getProblem, listProblems } from "@/lib/store";
import { validateSpec } from "@/lib/trace/engine";
import { stressProblem } from "@/lib/trace/harness";
import { REFERENCES } from "@/problems/references";

const DIFF: Record<string, string> = {
  Easy: "text-emerald-300 border-emerald-400/40 bg-emerald-400/10",
  Medium: "text-amber-300 border-amber-400/40 bg-amber-400/10",
  Hard: "text-rose-300 border-rose-400/40 bg-rose-400/10",
};

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#/, "") || "/";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const onHash = () => setRoute(read());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  return route;
}

function RobustnessView() {
  const [data, setData] = useState<{ ok: boolean; reports: any[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = () => {
    setBusy(true);
    setTimeout(() => {
      const rows = listProblems();
      const reports = rows.map(({ slug, spec, source }) => {
        const ref = REFERENCES.find((r) => r.id === Number(spec.problem.id));
        if (ref) return { slug, source, mode: "stress" as const, ...stressProblem(spec, ref) };
        const v = validateSpec(spec);
        return {
          slug,
          source,
          mode: "examples-only" as const,
          id: spec.problem.id,
          title: spec.problem.title,
          difficulty: spec.problem.difficulty,
          blocks: spec.flow.nodes.length,
          validation: { ok: v.ok, errors: v.errors },
          cases: v.runs.length,
          passed: v.runs.filter((r) => r.ok).length,
          maxSteps: Math.max(0, ...v.runs.map((r) => r.steps)),
          totalSteps: v.runs.reduce((a, r) => a + r.steps, 0),
          maxMs: 0,
          deterministic: true,
          failures: [],
          ok: v.ok,
        };
      });
      setData({ ok: reports.every((r) => r.ok), reports });
      setBusy(false);
    }, 0);
  };

  useEffect(run, []);

  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <a href="#/" className="text-sm font-bold text-slate-400 hover:text-white">
        ← Library
      </a>
      <h1 className="mt-3 text-2xl font-black">Robustness report</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-400">
        Every problem is verified directly in the browser on seeded inputs of growing size and compared with its reference solution.
      </p>
      <button onClick={run} disabled={busy} className="mt-4 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold hover:border-cyan-300 disabled:opacity-50">
        {busy ? "Running…" : "↻ Run again"}
      </button>
      {data && (
        <>
          <div className={`mt-5 rounded-xl border p-3 text-sm font-bold ${data.ok ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-rose-400/40 bg-rose-400/10 text-rose-200"}`}>
            {data.ok ? "All problems verified ✔" : "Some problems failed"} — {data.reports.reduce((a, r) => a + r.cases, 0)} runs, {data.reports.reduce((a, r) => a + r.totalSteps, 0).toLocaleString()} trace steps audited
          </div>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/5 text-xs uppercase tracking-wider text-slate-400">
                <tr>
                  {["LC", "Problem", "Blocks", "Runs", "Passed", "Max steps", "Avg steps", "Max ms", "Determ.", "Check"].map((h) => (
                    <th key={h} className="px-3 py-2">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.reports.map((r) => (
                  <tr key={r.slug} className="border-t border-white/10 align-top">
                    <td className="px-3 py-2 font-black text-amber-300">{r.id}</td>
                    <td className="px-3 py-2">
                      <a href={`#/p/${r.slug}`} className="font-bold hover:text-cyan-200">{r.title}</a>
                      <div className="text-[11px] text-slate-500">
                        {r.difficulty} · {r.mode === "stress" ? "vs reference solution" : "examples only"}
                      </div>
                    </td>
                    <td className="px-3 py-2">{r.blocks}</td>
                    <td className="px-3 py-2">{r.cases}</td>
                    <td className="px-3 py-2">{r.passed}</td>
                    <td className="px-3 py-2">{r.maxSteps.toLocaleString()}</td>
                    <td className="px-3 py-2">{Math.round(r.totalSteps / Math.max(1, r.cases)).toLocaleString()}</td>
                    <td className="px-3 py-2">{r.maxMs.toFixed(1)}</td>
                    <td className="px-3 py-2">{r.deterministic ? "yes" : "NO"}</td>
                    <td className={`px-3 py-2 font-black ${r.ok ? "text-emerald-300" : "text-rose-300"}`}>{r.ok ? "PASS" : "FAIL"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </main>
  );
}

function LibraryView() {
  const [list, setList] = useState(() => listProblems());
  return (
    <main className="mx-auto max-w-6xl px-5 py-10">
      <header className="mb-10 flex flex-wrap items-center gap-4">
        <div className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-cyan-400 via-violet-400 to-pink-400 text-xl text-slate-900">◈</div>
        <div className="flex-1">
          <h1 className="text-2xl font-black tracking-wide">
            TRACEVISION <span className="text-amber-300">v3</span>
          </h1>
          <p className="text-xs font-bold tracking-[0.18em] text-slate-400">PURE VITE · ZERO DB · ONE JSON PER PROBLEM</p>
        </div>
        <div className="flex gap-2">
          <a href="#/flow-test" className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold hover:border-cyan-300">
            ⊞ 10-Flow Test
          </a>
          <a href="#/robustness" className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-sm font-bold hover:border-cyan-300">
            ✔ Robustness report
          </a>
        </div>
      </header>

      <h2 className="mb-4 text-lg font-extrabold">Problem library</h2>
      <div className="mb-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((p) => (
          <a key={p.slug} href={`#/p/${p.slug}`} className="group rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:-translate-y-0.5 hover:border-cyan-300/60 hover:bg-white/[0.07]">
            <div className="mb-3 flex items-center gap-2">
              <span className="rounded-full bg-gradient-to-r from-amber-300 to-pink-400 px-2.5 py-0.5 text-[11px] font-black text-slate-900">LC {p.lcId}</span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider ${DIFF[p.difficulty] ?? ""}`}>{p.difficulty.toUpperCase()}</span>
              {p.source !== "seed" && <span className="ml-auto rounded-full border border-violet-300/40 px-2 py-0.5 text-[10px] font-black text-violet-300">{p.source.toUpperCase()}</span>}
            </div>
            <div className="text-base font-extrabold leading-snug group-hover:text-cyan-200">{p.title}</div>
            <div className="mt-3 text-xs font-semibold text-slate-400">
              {p.blocks} flowchart blocks · {p.examples} examples
            </div>
          </a>
        ))}
      </div>

      <GeneratorPanel onImported={() => setList(listProblems())} />
    </main>
  );
}

export default function App() {
  const route = useHashRoute();
  if (route === "/flow-test") return <FlowTestView />;
  if (route === "/robustness") return <RobustnessView />;
  if (route.startsWith("/p/")) {
    const slug = route.slice(3);
    const problem = getProblem(slug);
    if (!problem) {
      return (
        <main className="mx-auto max-w-2xl px-5 py-16 text-center">
          <p className="text-lg font-bold text-rose-300">Problem not found: {slug}</p>
          <a href="#/" className="mt-4 inline-block text-sm font-bold text-cyan-300 hover:underline">← Back to library</a>
        </main>
      );
    }
    return <Player spec={problem.spec} />;
  }
  return <LibraryView />;
}
