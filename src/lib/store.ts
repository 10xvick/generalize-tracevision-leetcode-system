import { SEED_PROBLEMS, slugFor } from "@/problems";
import type { ProblemSpec } from "@/lib/trace/types";

export interface StoredProblem {
  slug: string;
  lcId: string;
  title: string;
  difficulty: string;
  blocks: number;
  examples: number;
  source: "seed" | "import";
  spec: ProblemSpec;
}

const KEY = "tracevision_custom_specs_v1";

function toStored(spec: ProblemSpec, source: "seed" | "import"): StoredProblem {
  return {
    slug: slugFor(spec),
    lcId: String(spec.problem.id),
    title: spec.problem.title,
    difficulty: spec.problem.difficulty,
    blocks: spec.flow.nodes.length,
    examples: spec.examples.length,
    source,
    spec,
  };
}

function readCustom(): ProblemSpec[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function listProblems(): StoredProblem[] {
  const seeds = SEED_PROBLEMS.map((s) => toStored(s, "seed"));
  const seedSlugs = new Set(seeds.map((s) => s.slug));
  const custom = readCustom()
    .map((s) => toStored(s, "import"))
    .filter((s) => !seedSlugs.has(s.slug));
  return [...seeds, ...custom];
}

export function getProblem(slug: string): StoredProblem | null {
  return listProblems().find((p) => p.slug === slug) ?? null;
}

export function saveImportedProblem(spec: ProblemSpec): string {
  const slug = slugFor(spec);
  const existing = readCustom().filter((s) => slugFor(s) !== slug);
  localStorage.setItem(KEY, JSON.stringify([...existing, spec]));
  return slug;
}
