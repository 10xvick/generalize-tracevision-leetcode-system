/* =====================================================================
   A tiny, SAFE, deterministic expression / statement language
   (a JavaScript-looking subset). No eval, no I/O, no randomness, no clocks.
   ===================================================================== */
/* eslint-disable @typescript-eslint/no-explicit-any */

export class EngineError extends Error {
  constructor(msg: string) {
    super(msg);
    this.name = "EngineError";
  }
}

export type V = any;

export type Node =
  | { k: "num"; v: number }
  | { k: "str"; v: string }
  | { k: "lit"; v: boolean | null }
  | { k: "id"; n: string }
  | { k: "arr"; items: Node[] }
  | { k: "mem"; o: Node; p: string }
  | { k: "idx"; o: Node; i: Node }
  | { k: "call"; f: Node; a: Node[] }
  | { k: "un"; op: string; x: Node }
  | { k: "bin"; op: string; l: Node; r: Node }
  | { k: "cond"; c: Node; a: Node; b: Node };
export type Stmt =
  | { k: "assign"; t: Node; op: string; v: Node }
  | { k: "update"; t: Node; d: 1 | -1 }
  | { k: "expr"; e: Node };

/* ------------------------------ tokenizer ------------------------------ */
interface Tok {
  t: "num" | "str" | "id" | "op" | "eof";
  v: string;
  pos: number;
}
const OPS = [
  "===", "!==", "==", "!=", "<=", ">=", "&&", "||", "??", "++", "--", "+=", "-=", "*=", "/=", "%=", "<<", ">>", "**",
  "(", ")", "[", "]", ",", ".", "?", ":", "+", "-", "*", "/", "%", "<", ">", "!", "&", "|", "^", "=", ";",
];
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(src[i + 1] || ""))) {
      const m = /^(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(src.slice(i));
      out.push({ t: "num", v: m![0], pos: i });
      i += m![0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1,
        s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) {
          const e = src[j + 1];
          s += e === "n" ? "\n" : e === "t" ? "\t" : e;
          j += 2;
        } else s += src[j++];
      }
      if (j >= src.length) throw new EngineError(`Unterminated string in expression: ${src}`);
      out.push({ t: "str", v: s, pos: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i))!;
      out.push({ t: "id", v: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new EngineError(`Unexpected character "${c}" in expression: ${src}`);
    out.push({ t: "op", v: op, pos: i });
    i += op.length;
  }
  out.push({ t: "eof", v: "", pos: src.length });
  return out;
}

/* ------------------------------ parser ------------------------------ */
const BIN: Record<string, [number, boolean]> = {
  "??": [1, false], "||": [2, false], "&&": [3, false], "|": [4, false], "^": [5, false], "&": [6, false],
  "==": [7, false], "!=": [7, false], "===": [7, false], "!==": [7, false],
  "<": [8, false], "<=": [8, false], ">": [8, false], ">=": [8, false],
  "<<": [9, false], ">>": [9, false], "+": [10, false], "-": [10, false],
  "*": [11, false], "/": [11, false], "%": [11, false], "**": [12, true],
};
class Parser {
  p = 0;
  constructor(
    public toks: Tok[],
    public src: string
  ) {}
  get cur() {
    return this.toks[this.p];
  }
  atEnd() {
    return this.toks[this.p].t === "eof";
  }
  isOp(v: string) {
    return this.cur.t === "op" && this.cur.v === v;
  }
  eat(v: string) {
    if (!this.isOp(v)) throw new EngineError(`Expected "${v}" but found "${this.cur.v || "end"}" in: ${this.src}`);
    this.p++;
  }
  expr(): Node {
    return this.ternary();
  }
  ternary(): Node {
    const c = this.bin(0);
    if (this.isOp("?")) {
      this.p++;
      const a = this.ternary();
      this.eat(":");
      const b = this.ternary();
      return { k: "cond", c, a, b };
    }
    return c;
  }
  bin(minPrec: number): Node {
    let l = this.unary();
    for (;;) {
      const t = this.cur;
      if (t.t !== "op" || !(t.v in BIN)) break;
      const [prec, right] = BIN[t.v];
      if (prec < minPrec || prec === 0) break;
      this.p++;
      const r = this.bin(right ? prec : prec + 1);
      l = { k: "bin", op: t.v === "===" ? "==" : t.v === "!==" ? "!=" : t.v, l, r };
    }
    return l;
  }
  unary(): Node {
    if (this.cur.t === "op" && (this.cur.v === "!" || this.cur.v === "-" || this.cur.v === "+")) {
      const op = this.cur.v;
      this.p++;
      return { k: "un", op, x: this.unary() };
    }
    return this.postfix();
  }
  postfix(): Node {
    let n = this.primary();
    for (;;) {
      if (this.isOp(".")) {
        this.p++;
        if (this.cur.t !== "id") throw new EngineError(`Expected a property name after "." in: ${this.src}`);
        n = { k: "mem", o: n, p: this.cur.v };
        this.p++;
      } else if (this.isOp("[")) {
        this.p++;
        const i = this.expr();
        this.eat("]");
        n = { k: "idx", o: n, i };
      } else if (this.isOp("(")) {
        this.p++;
        const a: Node[] = [];
        if (!this.isOp(")")) {
          a.push(this.expr());
          while (this.isOp(",")) {
            this.p++;
            a.push(this.expr());
          }
        }
        this.eat(")");
        n = { k: "call", f: n, a };
      } else break;
    }
    return n;
  }
  primary(): Node {
    const t = this.cur;
    if (t.t === "num") {
      this.p++;
      return { k: "num", v: Number(t.v) };
    }
    if (t.t === "str") {
      this.p++;
      return { k: "str", v: t.v };
    }
    if (t.t === "id") {
      this.p++;
      if (t.v === "true") return { k: "lit", v: true };
      if (t.v === "false") return { k: "lit", v: false };
      if (t.v === "null" || t.v === "undefined") return { k: "lit", v: null };
      return { k: "id", n: t.v };
    }
    if (this.isOp("(")) {
      this.p++;
      const e = this.expr();
      this.eat(")");
      return e;
    }
    if (this.isOp("[")) {
      this.p++;
      const items: Node[] = [];
      if (!this.isOp("]")) {
        items.push(this.expr());
        while (this.isOp(",")) {
          this.p++;
          if (this.isOp("]")) break;
          items.push(this.expr());
        }
      }
      this.eat("]");
      return { k: "arr", items };
    }
    throw new EngineError(`Unexpected "${t.v || "end of expression"}" in: ${this.src}`);
  }
  stmt(): Stmt {
    const e = this.expr();
    if (this.cur.t === "op" && ["=", "+=", "-=", "*=", "/=", "%="].includes(this.cur.v)) {
      if (e.k !== "id" && e.k !== "idx") throw new EngineError(`Cannot assign to this expression in: ${this.src}`);
      const op = this.cur.v;
      this.p++;
      return { k: "assign", t: e, op, v: this.expr() };
    }
    if (this.isOp("++") || this.isOp("--")) {
      if (e.k !== "id" && e.k !== "idx") throw new EngineError(`Cannot ++/-- this expression in: ${this.src}`);
      const d = this.cur.v === "++" ? 1 : -1;
      this.p++;
      return { k: "update", t: e, d };
    }
    return { k: "expr", e };
  }
}
const exprCache = new Map<string, Node>();
const progCache = new Map<string, Stmt[]>();
export function parseExpr(src: string): Node {
  let n = exprCache.get(src);
  if (n) return n;
  const ps = new Parser(tokenize(src), src);
  n = ps.expr();
  if (!ps.atEnd()) throw new EngineError(`Unexpected "${ps.cur.v}" in expression: ${src}`);
  exprCache.set(src, n);
  return n;
}
export function parseProgram(src: string): Stmt[] {
  let p = progCache.get(src);
  if (p) return p;
  const ps = new Parser(tokenize(src), src);
  p = [];
  while (!ps.atEnd()) {
    if (ps.isOp(";")) {
      ps.p++;
      continue;
    }
    p.push(ps.stmt());
    if (!ps.atEnd() && !ps.isOp(";")) throw new EngineError(`Expected ";" between statements in: ${src}`);
  }
  progCache.set(src, p);
  return p;
}

/* ------------------------------ static analysis ------------------------------ */
export function walk(n: Node, f: (n: Node) => void) {
  f(n);
  switch (n.k) {
    case "arr": n.items.forEach((x) => walk(x, f)); break;
    case "mem": walk(n.o, f); break;
    case "idx": walk(n.o, f); walk(n.i, f); break;
    case "call": walk(n.f, f); n.a.forEach((x) => walk(x, f)); break;
    case "un": walk(n.x, f); break;
    case "bin": walk(n.l, f); walk(n.r, f); break;
    case "cond": walk(n.c, f); walk(n.a, f); walk(n.b, f); break;
  }
}
/** identifiers used as variables (callee identifiers are reported separately) */
export function idents(n: Node): { vars: Set<string>; fns: Set<string> } {
  const vars = new Set<string>(),
    fns = new Set<string>();
  const callees = new Set<Node>();
  walk(n, (x) => {
    if (x.k === "call" && x.f.k === "id") callees.add(x.f);
  });
  walk(n, (x) => {
    if (x.k === "id") (callees.has(x) ? fns : vars).add(x.n);
  });
  return { vars, fns };
}
export function stmtNodes(s: Stmt): Node[] {
  return s.k === "assign" ? [s.t, s.v] : s.k === "update" ? [s.t] : [s.e];
}
const MUTATORS = new Set(["push", "pop", "shift", "unshift", "add", "delete", "set", "clear", "fill", "reverse", "sort"]);
export function rootId(n: Node): string | null {
  while (n.k === "idx" || n.k === "mem") n = n.o;
  return n.k === "id" ? n.n : null;
}
/** names a statement writes to (assignment roots + receivers of mutating methods) */
export function writtenNames(s: Stmt): string[] {
  const out: string[] = [];
  if (s.k === "assign" || s.k === "update") {
    const r = rootId(s.t);
    if (r) out.push(r);
  }
  stmtNodes(s).forEach((n) =>
    walk(n, (x) => {
      if (x.k === "call" && x.f.k === "mem" && MUTATORS.has(x.f.p)) {
        const r = rootId(x.f.o);
        if (r) out.push(r);
      }
      if (x.k === "call" && x.f.k === "id" && x.f.n === "swap" && x.a[0]) {
        const r = rootId(x.a[0]);
        if (r) out.push(r);
      }
    })
  );
  return out;
}

/* ------------------------------ values ------------------------------ */
export function cloneV(v: V): V {
  if (Array.isArray(v)) return v.map(cloneV);
  if (v instanceof Set) return new Set([...v].map(cloneV));
  if (v instanceof Map) return new Map([...v].map(([k, x]) => [k, cloneV(x)]));
  return v;
}
export function cloneScope(s: Record<string, V>): Record<string, V> {
  const o: Record<string, V> = {};
  for (const k in s) o[k] = cloneV(s[k]);
  return o;
}
export const truthy = (v: V) => !(v === false || v === null || v === 0 || v === "" || v === undefined || Number.isNaN(v));
function same(a: V, b: V): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return a === b;
}
export function deepEqual(a: V, b: V): boolean {
  if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-5 || a === b;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  return a === b;
}

/* ------------------------------ formatting ------------------------------ */
export type FmtMode = "display" | "say";
export function fmtNum(n: number): string {
  if (n === Infinity) return "∞";
  if (n === -Infinity) return "−∞";
  if (Number.isInteger(n)) return String(n);
  return String(Math.round(n * 10000) / 10000);
}
export function fmt(v: V, mode: FmtMode = "display", max = 14): string {
  if (v === null || v === undefined) return mode === "say" ? "nothing" : "–";
  if (typeof v === "number") return fmtNum(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "string") return v;
  const cut = (a: V[]) => (a.length > max ? [...a.slice(0, max).map((x) => fmt(x, mode, 6)), `…+${a.length - max}`] : a.map((x) => fmt(x, mode, 6)));
  if (v instanceof Set) {
    const a = cut([...v]);
    return mode === "say" ? (a.length ? `the set ${a.join(", ")}` : "the empty set") : a.length ? `{${a.join(", ")}}` : "{ }";
  }
  if (v instanceof Map) {
    const a = cut([...v].map(([k, x]) => [k, x])).map((e) => e);
    const ents = [...v].slice(0, max).map(([k, x]) => (mode === "say" ? `${fmt(k, mode, 6)} to ${fmt(x, mode, 6)}` : `${fmt(k, mode, 6)}: ${fmt(x, mode, 6)}`));
    if (v.size > max) ents.push(`…+${v.size - max}`);
    void a;
    return mode === "say" ? (ents.length ? `the map ${ents.join(", ")}` : "the empty map") : ents.length ? `{${ents.join(", ")}}` : "{ }";
  }
  if (Array.isArray(v)) {
    if (v.length && Array.isArray(v[0]) && v.length * (v[0] as V[]).length > 40) return `grid ${v.length}×${(v[0] as V[]).length}`;
    const a = cut(v);
    return mode === "say" ? (a.length ? `the list ${a.join(", ")}` : "the empty list") : `[${a.join(", ")}]`;
  }
  return String(v);
}
/** short text used inside a tile / pill */
export function cellText(v: V): string {
  if (v === null || v === undefined) return "·";
  if (typeof v === "string") return v === " " ? "␣" : v.length > 5 ? v.slice(0, 4) + "…" : v;
  if (typeof v === "boolean") return v ? "T" : "F";
  if (typeof v === "number") return fmtNum(v);
  if (Array.isArray(v)) return `[${v.map(cellText).join(",")}]`;
  return fmt(v, "display", 4);
}
export const quoteChar = (c: V) => `“${c === " " ? "␣" : fmt(c)}”`;

/* ------------------------------ evaluator ------------------------------ */
export interface Env {
  vars: Record<string, V>;
  old?: Record<string, V>;
  extra?: Record<string, V>;
}
const num = (x: V, what: string): number => {
  if (typeof x !== "number") throw new EngineError(`${what} expects a number, got ${typeof x}`);
  return x;
};
const flat = (a: V[]): V[] => (a.length === 1 && Array.isArray(a[0]) ? a[0] : a);
const lenOf = (x: V): number => {
  if (typeof x === "string" || Array.isArray(x)) return x.length;
  if (x instanceof Set || x instanceof Map) return x.size;
  throw new EngineError("len() expects a string, list, set or map");
};
export const GLOBAL_FNS: Record<string, (...a: V[]) => V> = {
  floor: (x) => Math.floor(num(x, "floor")),
  ceil: (x) => Math.ceil(num(x, "ceil")),
  round: (x) => Math.round(num(x, "round")),
  abs: (x) => Math.abs(num(x, "abs")),
  sqrt: (x) => Math.sqrt(num(x, "sqrt")),
  min: (...a) => {
    const f = flat(a);
    if (!f.length) throw new EngineError("min() of nothing");
    return f.reduce((m, x) => (x < m ? x : m));
  },
  max: (...a) => {
    const f = flat(a);
    if (!f.length) throw new EngineError("max() of nothing");
    return f.reduce((m, x) => (x > m ? x : m));
  },
  sum: (a) => (a as number[]).reduce((s, x) => s + x, 0),
  len: lenOf,
  str: (x) => fmt(x),
  int: (x) => Math.trunc(Number(x)),
  ord: (c) => String(c).charCodeAt(0),
  chr: (n) => String.fromCharCode(num(n, "chr")),
  isDigit: (c) => /^[0-9]$/.test(String(c)),
  isAlpha: (c) => /^[A-Za-z]$/.test(String(c)),
  newArray: (n, f = 0) => {
    if (typeof n !== "number" || n < 0 || n > 5000) throw new EngineError("newArray(n, fill): n must be 0..5000");
    return Array.from({ length: n }, () => cloneV(f));
  },
  newGrid: (r, c, f = 0) => {
    if (typeof r !== "number" || typeof c !== "number" || r < 0 || c < 0 || r * c > 20000) throw new EngineError("newGrid(rows, cols, fill): too large");
    return Array.from({ length: r }, () => Array.from({ length: c }, () => cloneV(f)));
  },
  newSet: (a) => new Set(Array.isArray(a) ? a : []),
  newMap: () => new Map(),
  swap: (a, i, j) => {
    if (!Array.isArray(a)) throw new EngineError("swap() expects a list");
    checkIdx(a, i);
    checkIdx(a, j);
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
    return null;
  },
  copy: (x) => cloneV(x),
  slice: (x, a, b) => {
    if (typeof x !== "string" && !Array.isArray(x)) throw new EngineError("slice() expects a string or list");
    return x.slice(a, b);
  },
  sorted: (a) => [...(a as V[])].sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)),
  join: (a, sep = "") => (a as V[]).map((x) => fmt(x)).join(sep),
  range: (a, b) => {
    const lo = b === undefined ? 0 : a,
      hi = b === undefined ? a : b;
    return Array.from({ length: Math.max(0, hi - lo) }, (_, i) => lo + i);
  },
  q: quoteChar,
};
const GLOBAL_CONST: Record<string, V> = { INF: Infinity, NaN: NaN };
export const GLOBAL_NAMES = new Set([...Object.keys(GLOBAL_FNS), ...Object.keys(GLOBAL_CONST), "Math", "old", "ans", "yes"]);

function checkIdx(o: V, i: V) {
  if (typeof i !== "number" || !Number.isInteger(i)) throw new EngineError(`index must be an integer, got ${fmt(i)}`);
  if (i < 0 || i >= o.length) throw new EngineError(`index ${i} is out of range for length ${o.length}`);
}
function callMethod(r: V, name: string, a: V[]): V {
  if (typeof r === "string") {
    switch (name) {
      case "slice": return r.slice(a[0], a[1]);
      case "substring": return r.substring(a[0], a[1]);
      case "indexOf": return r.indexOf(a[0], a[1]);
      case "includes": return r.includes(a[0]);
      case "charAt": return r.charAt(a[0]);
      case "charCodeAt": return r.charCodeAt(a[0]);
      case "startsWith": return r.startsWith(a[0]);
      case "toLowerCase": return r.toLowerCase();
      case "toUpperCase": return r.toUpperCase();
      case "split": return r.split(a[0] ?? "");
    }
  } else if (Array.isArray(r)) {
    switch (name) {
      case "push": r.push(...a); return r.length;
      case "pop":
        if (!r.length) throw new EngineError("pop() on an empty list");
        return r.pop();
      case "shift":
        if (!r.length) throw new EngineError("shift() on an empty list");
        return r.shift();
      case "unshift": r.unshift(...a); return r.length;
      case "includes": return r.some((x) => same(x, a[0]));
      case "indexOf": return r.findIndex((x) => same(x, a[0]));
      case "slice": return r.slice(a[0], a[1]);
      case "at": {
        const i = a[0] < 0 ? r.length + a[0] : a[0];
        checkIdx(r, i);
        return r[i];
      }
      case "join": return r.map((x) => fmt(x)).join(a[0] ?? ",");
      case "fill": r.fill(a[0]); return r;
      case "reverse": r.reverse(); return r;
      case "sort": r.sort((x, y) => (x < y ? -1 : x > y ? 1 : 0)); return r;
      case "concat": return r.concat(...a);
    }
  } else if (r instanceof Set) {
    switch (name) {
      case "add": r.add(a[0]); return r;
      case "has": return r.has(a[0]);
      case "delete": return r.delete(a[0]);
      case "clear": r.clear(); return null;
      case "toArray": return [...r];
    }
  } else if (r instanceof Map) {
    switch (name) {
      case "get": return r.has(a[0]) ? r.get(a[0]) : null;
      case "getOr": return r.has(a[0]) ? r.get(a[0]) : a[1];
      case "set": r.set(a[0], a[1]); return r;
      case "has": return r.has(a[0]);
      case "delete": return r.delete(a[0]);
      case "clear": r.clear(); return null;
      case "keys": return [...r.keys()];
      case "values": return [...r.values()];
    }
  }
  throw new EngineError(`Unknown method ".${name}()" on ${r instanceof Set ? "a set" : r instanceof Map ? "a map" : Array.isArray(r) ? "a list" : typeof r}`);
}
const MATH_FNS = new Set(["floor", "ceil", "round", "abs", "sqrt", "min", "max"]);

export function evalNode(n: Node, env: Env): V {
  switch (n.k) {
    case "num": case "str": case "lit": return n.v;
    case "id": {
      if (Object.prototype.hasOwnProperty.call(env.vars, n.n)) return env.vars[n.n];
      if (env.extra && n.n in env.extra) return env.extra[n.n];
      if (n.n === "old" && env.old) return env.old;
      if (n.n in GLOBAL_CONST) return GLOBAL_CONST[n.n];
      throw new EngineError(`Unknown name "${n.n}"`);
    }
    case "arr": return n.items.map((x) => evalNode(x, env));
    case "mem": {
      const o = evalNode(n.o, env);
      if (n.p === "length" && (typeof o === "string" || Array.isArray(o))) return o.length;
      if (n.p === "size" && (o instanceof Set || o instanceof Map)) return o.size;
      if (o && typeof o === "object" && !Array.isArray(o) && !(o instanceof Set) && !(o instanceof Map) && n.p in o) return o[n.p];
      throw new EngineError(`Unknown property ".${n.p}"`);
    }
    case "idx": {
      const o = evalNode(n.o, env),
        i = evalNode(n.i, env);
      if (typeof o === "string" || Array.isArray(o)) {
        checkIdx(o, i);
        return o[i];
      }
      throw new EngineError("Only strings and lists can be indexed with [ ]");
    }
    case "call": {
      const a = n.a.map((x) => evalNode(x, env));
      if (n.f.k === "id") {
        const fn = GLOBAL_FNS[n.f.n];
        if (!fn) throw new EngineError(`Unknown function "${n.f.n}()"`);
        return fn(...a);
      }
      if (n.f.k === "mem") {
        if (n.f.o.k === "id" && n.f.o.n === "Math" && !(Object.prototype.hasOwnProperty.call(env.vars, "Math"))) {
          if (!MATH_FNS.has(n.f.p)) throw new EngineError(`Unknown function "Math.${n.f.p}()"`);
          return GLOBAL_FNS[n.f.p](...a);
        }
        return callMethod(evalNode(n.f.o, env), n.f.p, a);
      }
      throw new EngineError("Only named functions and methods can be called");
    }
    case "un": {
      if (n.op === "!") return !truthy(evalNode(n.x, env));
      const x = num(evalNode(n.x, env), `unary ${n.op}`);
      return n.op === "-" ? -x : x;
    }
    case "cond": return truthy(evalNode(n.c, env)) ? evalNode(n.a, env) : evalNode(n.b, env);
    case "bin": {
      if (n.op === "&&") {
        const l = evalNode(n.l, env);
        return truthy(l) ? evalNode(n.r, env) : l;
      }
      if (n.op === "||") {
        const l = evalNode(n.l, env);
        return truthy(l) ? l : evalNode(n.r, env);
      }
      if (n.op === "??") {
        const l = evalNode(n.l, env);
        return l === null || l === undefined ? evalNode(n.r, env) : l;
      }
      const l = evalNode(n.l, env),
        r = evalNode(n.r, env);
      switch (n.op) {
        case "==": return same(l, r);
        case "!=": return !same(l, r);
        case "<": return l < r;
        case "<=": return l <= r;
        case ">": return l > r;
        case ">=": return l >= r;
        case "+":
          if (typeof l === "string" || typeof r === "string") return fmt(l) + fmt(r);
          return num(l, "+") + num(r, "+");
      }
      const a = num(l, n.op),
        b = num(r, n.op);
      switch (n.op) {
        case "-": return a - b;
        case "*": return a * b;
        case "/": if (b === 0) throw new EngineError("division by zero"); return a / b;
        case "%": if (b === 0) throw new EngineError("modulo by zero"); return a % b;
        case "**": return a ** b;
        case "&": return a & b;
        case "|": return a | b;
        case "^": return a ^ b;
        case "<<": return a << b;
        case ">>": return a >> b;
      }
      throw new EngineError(`Unknown operator ${n.op}`);
    }
  }
}
export function evalExpr(src: string, env: Env): V {
  return evalNode(parseExpr(src), env);
}

function assignTo(t: Node, value: V, env: Env) {
  if (t.k === "id") {
    if (!Object.prototype.hasOwnProperty.call(env.vars, t.n)) throw new EngineError(`Cannot assign to unknown variable "${t.n}"`);
    env.vars[t.n] = value;
    return;
  }
  if (t.k === "idx") {
    const o = evalNode(t.o, env),
      i = evalNode(t.i, env);
    if (!Array.isArray(o)) throw new EngineError("Can only assign into a list element");
    checkIdx(o, i);
    o[i] = value;
    return;
  }
  throw new EngineError("Bad assignment target");
}
export function execStmts(src: string, env: Env) {
  for (const s of parseProgram(src)) {
    if (s.k === "expr") evalNode(s.e, env);
    else if (s.k === "update") assignTo(s.t, num(evalNode(s.t, env), "++/--") + s.d, env);
    else {
      let v = evalNode(s.v, env);
      if (s.op !== "=") {
        const cur = evalNode(s.t, env);
        const op = s.op[0];
        if (op === "+" && (typeof cur === "string" || typeof v === "string")) v = fmt(cur) + fmt(v);
        else {
          const a = num(cur, s.op),
            b = num(v, s.op);
          if ((op === "/" || op === "%") && b === 0) throw new EngineError("division by zero");
          v = op === "+" ? a + b : op === "-" ? a - b : op === "*" ? a * b : op === "/" ? a / b : a % b;
        }
      }
      assignTo(s.t, v, env);
    }
  }
}

/* ------------------------------ templates:  text with ${expr} ------------------------------ */
export function findTemplateParts(src: string): { text?: string; expr?: string }[] {
  const parts: { text?: string; expr?: string }[] = [];
  let i = 0,
    lit = "";
  while (i < src.length) {
    if (src[i] === "$" && src[i + 1] === "{") {
      let j = i + 2,
        depth = 1,
        quote = "";
      while (j < src.length && depth > 0) {
        const c = src[j];
        if (quote) {
          if (c === "\\") j++;
          else if (c === quote) quote = "";
        } else if (c === '"' || c === "'") quote = c;
        else if (c === "{") depth++;
        else if (c === "}") depth--;
        j++;
      }
      if (depth !== 0) throw new EngineError(`Unclosed "\${" in template: ${src}`);
      if (lit) parts.push({ text: lit });
      lit = "";
      parts.push({ expr: src.slice(i + 2, j - 1) });
      i = j;
    } else lit += src[i++];
  }
  if (lit) parts.push({ text: lit });
  return parts;
}
export function renderTemplate(src: string, env: Env, mode: FmtMode, warn?: (m: string) => void): string {
  let out = "";
  for (const p of findTemplateParts(src)) {
    if (p.text !== undefined) out += p.text;
    else {
      try {
        out += fmt(evalExpr(p.expr!, env), mode);
      } catch (e) {
        warn?.(`template "\${${p.expr}}": ${(e as Error).message}`);
        out += "?";
      }
    }
  }
  return out;
}
