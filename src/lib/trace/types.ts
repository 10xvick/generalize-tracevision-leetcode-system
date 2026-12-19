/* =====================================================================
   TraceVision problem spec ("the JSON the AI writes, once per problem")
   and the Trace ("what the deterministic engine produces from a spec + input").
   ===================================================================== */

export type InputType = "string" | "int" | "int[]" | "string[]" | "int[][]" | "string[][]";
export type Tone = "focus" | "good" | "bad" | "add" | "remove" | "look" | "best";

export interface InputSpec {
  name: string;
  type: InputType;
  label?: string;
}
export interface VarSpec {
  name: string;
  /** expression evaluated once at START (may use inputs and earlier vars) */
  init: string;
  hidden?: boolean;
}
export interface PointerSpec {
  label: string;
  expr: string;
}
export interface RangeSpec {
  from: string;
  to: string;
  tone?: "cyan" | "gold" | "pink" | "green";
  style?: "box" | "tiles";
  /** template shown as a chip under the tiles */
  caption?: string;
}
export interface CursorSpec {
  label: string;
  row: string;
  col: string;
}
export type StructureSpec =
  | { id: string; kind: "array"; title: string; source: string; pointers?: PointerSpec[]; ranges?: RangeSpec[]; chips?: string[] }
  | {
      id: string;
      kind: "grid";
      title: string;
      source: string;
      rowPointers?: PointerSpec[];
      colPointers?: PointerSpec[];
      cursors?: CursorSpec[];
      chips?: string[];
    }
  | { id: string; kind: "set" | "map" | "stack" | "queue"; title: string; source: string; chips?: string[] };

export interface MarkSpec {
  on: string;
  /** index (array / stack / queue) */
  at?: string;
  /** item (set value / map key) */
  item?: string;
  row?: string;
  col?: string;
  tone?: Tone;
  note?: string;
}
export interface FlowNodeSpec {
  id: string;
  type: "start" | "process" | "decision" | "end";
  label: string;
  do?: string[];
  test?: string;
  ret?: string;
  ask: string;
  values: string;
  result?: string;
  say?: { ask?: string; values?: string; verdict?: string; data?: string };
  focus?: MarkSpec[];
  show?: string;
}
export interface FlowEdgeSpec {
  from: string;
  to: string;
  label?: string;
  say?: string;
}
export interface ProblemSpec {
  schema: 1;
  problem: { id: number | string; title: string; difficulty: "Easy" | "Medium" | "Hard"; goal: string };
  inputs: InputSpec[];
  examples: { name?: string; input: Record<string, unknown>; expected: unknown }[];
  vars: VarSpec[];
  structures: StructureSpec[];
  flow: { nodes: FlowNodeSpec[]; edges: FlowEdgeSpec[] };
  table?: { iterationNode: string; recordAt: string; columns: { h: string; expr: string; w?: number }[]; starWhen?: string };
  answer?: { caption?: string; range?: { on: string; from: string; to: string } };
  limits?: { maxSteps?: number };
}

/* ------------------------------ trace ------------------------------ */
export interface ArrayView {
  kind: "array";
  cells: string[];
  pointers: { label: string; v: number | null }[];
  ranges: { from: number; to: number; tone: string; style: string; caption: string }[];
  chips: string[];
}
export interface GridView {
  kind: "grid";
  cells: string[][];
  rowPointers: { label: string; v: number | null }[];
  colPointers: { label: string; v: number | null }[];
  cursors: { label: string; r: number | null; c: number | null }[];
  chips: string[];
}
export interface CollView {
  kind: "set" | "map" | "stack" | "queue";
  items: { id: string; k: string | null; t: string }[];
  chips: string[];
}
export type StructView = ArrayView | GridView | CollView;

export interface TraceMark {
  on: string;
  idx?: number;
  item?: string;
  cell?: [number, number];
  tone: Tone;
  note?: string;
  /** for lookups: was the item present in the collection? */
  found?: boolean;
}
export interface TraceFlowNode {
  id: string;
  type: "start" | "process" | "decision" | "end";
  label: string;
}
export interface TraceFlowEdge {
  from: string;
  to: string;
  label: string;
  back: boolean;
  /** forward edge that skips at least one layer (routed through a side channel) */
  skip?: boolean;
}
export interface TraceStep {
  id: number;
  node: string;
  prev: string | null;
  iteration: number | null;
  title: string;
  destination: string;
  strip: { k: string; t: string }[];
  highlightCells: string[];
  evaluate: { symbolic: string; substituted: string; result: string };
  verdict: "yes" | "no" | null;
  marks: TraceMark[];
  iterationEnd: boolean;
  say: { travel: string; ask: string; values: string; verdict: string; data: string };
  views: Record<string, StructView>;
}
export interface TraceRow {
  i: number;
  cells: string[];
  star: boolean;
}
export interface IntroInput {
  name: string;
  label: string;
  kind: "tiles" | "scalar" | "grid";
  cells?: string[];
  grid?: string[][];
  text?: string;
}
export interface Trace {
  version: 4;
  problem: ProblemSpec["problem"];
  input: Record<string, unknown>;
  output: unknown;
  outputText: string;
  expected?: unknown;
  matchesExpected: boolean | null;
  flow: { nodes: TraceFlowNode[]; edges: TraceFlowEdge[] };
  structures: { id: string; kind: StructureSpec["kind"]; title: string }[];
  intro: IntroInput[];
  initialViews: Record<string, StructView>;
  steps: TraceStep[];
  table: { columns: { h: string; w: number }[]; rows: TraceRow[] } | null;
  answer: { value: string; caption: string; tiles?: { on: string; cells: string[]; from: number; to: number } };
  warnings: string[];
  stats: { steps: number; iterations: number };
}
