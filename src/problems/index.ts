import type { ProblemSpec } from "@/lib/trace/types";
import { lc003 } from "./lc003";
import { lc042, lc084, lc239 } from "./lc-stack-window";
import { lc004, lc010, lc072, lc076 } from "./lc-hard";
import { lc052, lc312 } from "./lc-search";
import lc001Agnes from "./lc001-agnes.json";
import lc312Agnes from "./lc312-agnes.json";

/** The built-in library: every one of these is just JSON data the engine plays. */
export const SEED_PROBLEMS: ProblemSpec[] = [
  lc001Agnes as ProblemSpec,
  lc003,
  lc004,
  lc010,
  lc042,
  lc052,
  lc072,
  lc076,
  lc084,
  lc239,
  lc312,
  lc312Agnes as ProblemSpec,
];

export function slugFor(spec: ProblemSpec): string {
  const base = spec.problem.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `lc${String(spec.problem.id).padStart(3, "0")}-${base}`.slice(0, 80);
}
