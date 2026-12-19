import { useState } from "react";
import { validateSpec } from "@/lib/trace/engine";
import { saveImportedProblem } from "@/lib/store";
import type { ProblemSpec } from "@/lib/trace/types";

export default function GeneratorPanel({ onImported }: { onImported: (slug: string) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const importJson = () => {
    setError(null);
    setOkMsg(null);
    try {
      const spec = JSON.parse(text) as ProblemSpec;
      const v = validateSpec(spec);
      if (!v.ok) {
        setError(v.errors.slice(0, 5).join(" · "));
        return;
      }
      const slug = saveImportedProblem(spec);
      setOkMsg(`Saved "${spec.problem.title}" (${v.runs.length} examples verified)`);
      onImported(slug);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
      <h2 className="text-lg font-extrabold">Import problem spec (JSON)</h2>
      <p className="mt-1 text-sm text-slate-400">
        Paste any TraceVision <code className="text-cyan-300">ProblemSpec</code> JSON. It is validated locally in the browser and saved to <code className="text-cyan-300">localStorage</code> — no backend or database required.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder='{"schema": 1, "problem": { ... }}'
        rows={6}
        className="mt-3 w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-xs text-slate-200 outline-none focus:border-cyan-300"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          onClick={importJson}
          disabled={!text.trim()}
          className="rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-4 py-2 text-sm font-black text-slate-950 disabled:opacity-40"
        >
          Validate &amp; Save
        </button>
        {okMsg && <span className="text-xs font-bold text-emerald-300">{okMsg}</span>}
        {error && <span className="text-xs font-bold text-rose-300">{error}</span>}
      </div>
    </section>
  );
}
