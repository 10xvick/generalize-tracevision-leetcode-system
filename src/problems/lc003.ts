import type { ProblemSpec } from "@/lib/trace/types";

/** LC 3 — a 1:1 port of the original hardcoded TraceVision demo, expressed as pure JSON. */
export const lc003: ProblemSpec = {
  schema: 1,
  problem: {
    id: 3,
    title: "Longest Substring Without Repeating Characters",
    difficulty: "Medium",
    goal: "Find the longest run of letters in which no letter repeats.",
  },
  inputs: [{ name: "s", type: "string", label: "s" }],
  examples: [
    { input: { s: "abcabcbb" }, expected: 3 },
    { input: { s: "bbbbb" }, expected: 1 },
    { input: { s: "pwwkew" }, expected: 3 },
    { input: { s: "dvdf" }, expected: 3 },
  ],
  vars: [
    { name: "R", init: "-1" },
    { name: "ch", init: "null" },
    { name: "L", init: "0" },
    { name: "best", init: "0" },
    { name: "window", init: "''" },
    { name: "seen", init: "newSet()" },
    { name: "bL", init: "0", hidden: true },
    { name: "bR", init: "-1", hidden: true },
  ],
  structures: [
    {
      id: "str",
      kind: "array",
      title: "STRING  s",
      source: "s",
      pointers: [
        { label: "L", expr: "L" },
        { label: "R", expr: "R" },
      ],
      ranges: [
        { from: "L", to: "R", tone: "cyan", style: "box", caption: "window ${q(window)}  ·  length ${len(window)}" },
        { from: "bL", to: "bR", tone: "gold", style: "tiles" },
      ],
      chips: ["best = ${best}${bR >= bL ? '  ' + q(slice(s, bL, bR + 1)) : ''}"],
    },
    { id: "set", kind: "set", title: "SET  seen", source: "seen" },
  ],
  flow: {
    nodes: [
      {
        id: "start", type: "start", label: "START",
        ask: "set up the variables", values: "L = 0 ,  best = 0 ,  seen = { }", result: "ready",
        say: {
          ask: "Inside START, we set up our variables.",
          values: "L is 0, best is 0, and the set is empty.",
          verdict: "Ready to go.",
          data: "Here is our string: ${len(s)} letters, and the window is still empty.",
        },
      },
      {
        id: "expand", type: "process", label: "EXPAND R",
        do: ["R++", "ch = s[R]", "window = slice(s, L, R + 1)"],
        ask: "R moves right ,  ch = s[R]", values: "R = ${R} ,  s[${R}] = ${q(ch)}", result: "ch = ${q(ch)}",
        say: {
          ask: "Inside EXPAND R, the right pointer R moves to the next letter.",
          values: "R becomes ${R}, and s at index ${R} is ${q(ch)}.",
          verdict: "So the new letter is ${q(ch)}.",
          data: "${R == 0 ? 'On the string, R lands on index 0, the letter ' + q(ch) + '.' : 'On the string, R steps to index ' + R + ', and the window reaches ' + q(window) + '.'}",
        },
        focus: [{ on: "str", at: "R", tone: "focus" }],
      },
      {
        id: "dup", type: "decision", label: "DUPLICATE?", test: "seen.has(ch)",
        ask: "is  ch  in  seen ?", values: "is ${q(ch)} in ${seen} ?", result: "${ans}",
        say: {
          ask: "Inside DUPLICATE?, we ask: is the new letter already in the set?",
          values: "With our values: is ${q(ch)} in ${seen}?",
          verdict: "${yes ? 'Yes, it is. That is a repeat.' : 'No, it is not.'}",
          data: "${yes ? 'In the set, there it is: ' + q(ch) + ' is already inside.' : 'In the set, there is no ' + q(ch) + ', so the window stays unique.'}",
        },
        focus: [
          { on: "set", item: "ch", tone: "look", note: "looking for ${q(ch)}" },
          { on: "str", at: "R", tone: "focus" },
        ],
      },
      {
        id: "shrink", type: "process", label: "SHRINK L",
        do: ["seen.delete(s[L])", "L++", "window = slice(s, L, R + 1)"],
        ask: "remove s[L] ,  L = L + 1",
        values: "remove s[${old.L}] = ${q(s[old.L])} ,  L = ${old.L} + 1",
        result: "L = ${L}",
        say: {
          ask: "Inside SHRINK L, we drop the leftmost letter of the window.",
          values: "L is ${old.L}, and s at ${old.L} is ${q(s[old.L])}, so it leaves the set.",
          verdict: "L moves to ${L}.",
          data: "On the string, the left edge slides past ${q(s[old.L])}. The window is now ${q(window)}.",
        },
        focus: [
          { on: "str", at: "R", tone: "bad" },
          { on: "str", at: "old.L", tone: "remove" },
        ],
      },
      {
        id: "add", type: "process", label: "ADD TO SET", do: ["seen.add(ch)"],
        ask: "seen = seen + ch", values: "${old.seen} + ${q(ch)}", result: "seen = ${seen}",
        say: {
          ask: "Inside ADD TO SET, the new letter joins the set.",
          values: "We add ${q(ch)} to ${old.seen}.",
          verdict: "Now the set holds ${join(seen.toArray(), ', ')}.",
          data: "In the set, ${q(ch)} pops in.",
        },
        focus: [{ on: "set", item: "ch", tone: "add" }],
      },
      {
        id: "update", type: "process", label: "UPDATE MAX",
        do: ["bL = R - L + 1 > best ? L : bL", "bR = R - L + 1 > best ? R : bR", "best = max(best, R - L + 1)"],
        ask: "best = max(best, window length)",
        values: "window length ${R - L + 1} ,  best so far ${old.best}",
        result: "${R - L + 1 > old.best ? 'best = ' + best + ' ★' : 'best stays ' + best}",
        say: {
          ask: "Inside UPDATE MAX, we compare the window length with best.",
          values: "The window length is ${R - L + 1}, and best so far is ${old.best}.",
          verdict: "${R - L + 1 > old.best ? (R - L + 1) + ' beats ' + old.best + ', so best becomes ' + (R - L + 1) + '.' : (R - L + 1) + ' does not beat ' + old.best + ', so best stays ' + old.best + '.'}",
          data: "${R - L + 1 > old.best ? 'On the string, the window ' + q(window) + ' turns gold: our new best.' : 'On the string, the gold window ' + q(slice(s, bL, bR + 1)) + ' is still the best.'}",
        },
        focus: [{ on: "str", at: "[bL, bR]", tone: "best" }],
      },
      {
        id: "more", type: "decision", label: "MORE?", test: "R < len(s) - 1",
        ask: "is  R  <  last index ?", values: "is ${R} < ${len(s) - 1} ?", result: "${ans}",
        say: {
          ask: "Inside MORE?, we ask: are there letters left after R?",
          values: "R is ${R}, and the last index is ${len(s) - 1}.",
          verdict: "${yes ? 'Yes, so we keep looping.' : 'No, we have read every letter.'}",
          data: "Iteration ${R + 1} is done, so we write it into the table.",
        },
      },
      {
        id: "end", type: "end", label: "RETURN", ret: "best",
        ask: "return best", values: "return ${best}", result: "answer = ${best}",
        say: {
          ask: "Inside RETURN, we hand back best.",
          values: "best is ${best}.",
          verdict: "The answer is ${best}.",
          data: "The longest substring without repeats is ${q(slice(s, bL, bR + 1))}, with length ${best}.",
        },
      },
    ],
    edges: [
      { from: "start", to: "expand", say: "Follow the arrow down to EXPAND R." },
      { from: "expand", to: "dup" },
      { from: "dup", to: "shrink", label: "YES" },
      { from: "dup", to: "add", label: "NO" },
      { from: "shrink", to: "dup", say: "Then back up to DUPLICATE? to check again." },
      { from: "add", to: "update" },
      { from: "update", to: "more" },
      { from: "more", to: "expand", label: "YES", say: "Letters remain, so the YES arrow loops back up to EXPAND R." },
      { from: "more", to: "end", label: "NO", say: "No letters remain, so the NO arrow leads to RETURN." },
    ],
  },
  table: {
    iterationNode: "expand",
    recordAt: "more",
    columns: [
      { h: "#", expr: "R + 1", w: 96 },
      { h: "R", expr: "R", w: 96 },
      { h: "ch", expr: "q(ch)", w: 110 },
      { h: "L", expr: "L", w: 96 },
      { h: "window", expr: "q(window)", w: 330 },
      { h: "seen", expr: "seen", w: 430 },
      { h: "best", expr: "best", w: 150 },
    ],
    starWhen: "bR == R && bL == L",
  },
  answer: { caption: "length of ${q(slice(s, bL, bR + 1))}", range: { on: "str", from: "bL", to: "bR" } },
};
