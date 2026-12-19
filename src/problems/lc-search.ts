import type { ProblemSpec } from "@/lib/trace/types";

/** LC 52 — N-Queens II (backtracking written as an explicit-state flowchart: 15 blocks, 5 back-edges into one hub) */
export const lc052: ProblemSpec = {
  schema: 1,
  problem: { id: 52, title: "N-Queens II", difficulty: "Hard", goal: "Count the ways to place n queens on an n×n board so that none attack each other." },
  inputs: [{ name: "n", type: "int" }],
  examples: [
    { input: { n: 4 }, expected: 2 },
    { input: { n: 1 }, expected: 1 },
    { input: { n: 2 }, expected: 0 },
    { input: { n: 5 }, expected: 10 },
  ],
  vars: [
    { name: "row", init: "0" },
    { name: "c", init: "0" },
    { name: "count", init: "0" },
    { name: "queens", init: "newArray(n, -1)" },
    { name: "board", init: "newGrid(n, n, '.')", hidden: true },
    { name: "cols", init: "newSet()", hidden: true },
    { name: "d1", init: "newSet()", hidden: true },
    { name: "d2", init: "newSet()", hidden: true },
  ],
  structures: [
    { id: "board", kind: "grid", title: "BOARD", source: "board", cursors: [{ label: "try", row: "row", col: "c" }], chips: ["solutions so far = ${count}"] },
    { id: "cols", kind: "set", title: "SET  cols  (columns taken)", source: "cols" },
    { id: "d1", kind: "set", title: "SET  d1  (row − col taken)", source: "d1" },
    { id: "d2", kind: "set", title: "SET  d2  (row + col taken)", source: "d2" },
  ],
  limits: { maxSteps: 20000 },
  flow: {
    nodes: [
      { id: "start", type: "start", label: "START", ask: "empty board, row 0, column 0", values: "row = 0 ,  c = 0 ,  count = 0", result: "ready" },
      { id: "more", type: "decision", label: "ROW >= 0 ?", test: "row >= 0", ask: "is row >= 0 ?", values: "is ${row} >= 0 ?", result: "${ans}" },
      { id: "exhaust", type: "decision", label: "ROW FULL?", test: "c >= n", ask: "have we tried every column ?", values: "is ${c} >= ${n} ?", result: "${ans}" },
      {
        id: "safe", type: "decision", label: "SAFE SQUARE?", test: "!cols.has(c) && !d1.has(row - c) && !d2.has(row + c)",
        ask: "column, diagonal and anti-diagonal all free ?", values: "col ${c} , row-col ${row - c} , row+col ${row + c}", result: "${ans}",
        focus: [{ on: "cols", item: "c", tone: "look" }, { on: "d1", item: "row - c", tone: "look" }, { on: "d2", item: "row + c", tone: "look" }, { on: "board", row: "row", col: "c", tone: "focus" }],
      },
      {
        id: "place", type: "process", label: "PLACE QUEEN",
        do: ["queens[row] = c", "board[row][c] = 'Q'", "cols.add(c)", "d1.add(row - c)", "d2.add(row + c)"],
        ask: "put a queen on (row, c) and mark its lines", values: "queen at (${row}, ${c})", result: "queens = ${queens}",
        focus: [{ on: "board", row: "row", col: "c", tone: "add" }, { on: "cols", item: "c", tone: "add" }, { on: "d1", item: "row - c", tone: "add" }, { on: "d2", item: "row + c", tone: "add" }],
      },
      { id: "last", type: "decision", label: "LAST ROW?", test: "row == n - 1", ask: "is row = n - 1 ?", values: "is ${row} = ${n - 1} ?", result: "${ans}" },
      { id: "found", type: "process", label: "COUNT SOLUTION", do: ["count++"], ask: "count = count + 1", values: "count = ${old.count} + 1", result: "count = ${count} ★", focus: [{ on: "board", row: "row", col: "c", tone: "best" }] },
      {
        id: "lift", type: "process", label: "LIFT QUEEN",
        do: ["board[row][c] = '.'", "cols.delete(c)", "d1.delete(row - c)", "d2.delete(row + c)", "queens[row] = -1", "c++"],
        ask: "take the queen back ,  try the next column", values: "remove (${row}, ${old.c}) ,  c = ${c}", result: "c = ${c}",
        focus: [{ on: "board", row: "row", col: "old.c", tone: "remove" }],
      },
      { id: "down", type: "process", label: "NEXT ROW", do: ["row++", "c = 0"], ask: "row = row + 1 ,  c = 0", values: "row = ${row} ,  c = 0", result: "row = ${row}" },
      { id: "skip", type: "process", label: "NEXT COLUMN", do: ["c++"], ask: "c = c + 1", values: "c = ${old.c} + 1", result: "c = ${c}" },
      { id: "top", type: "decision", label: "AT ROW 0?", test: "row == 0", ask: "is this the first row ?", values: "row = ${row}", result: "${ans}" },
      { id: "finish", type: "process", label: "SEARCH DONE", do: ["row = -1"], ask: "nothing left to back up to", values: "row = -1", result: "row = -1" },
      {
        id: "pop", type: "process", label: "BACKTRACK",
        do: ["row--", "c = queens[row]", "board[row][c] = '.'", "cols.delete(c)", "d1.delete(row - c)", "d2.delete(row + c)", "queens[row] = -1", "c++"],
        ask: "go up one row ,  lift its queen ,  try the next column", values: "row = ${row} ,  c = ${c}", result: "row = ${row} ,  c = ${c}",
        focus: [{ on: "board", row: "row", col: "c - 1", tone: "remove" }],
      },
      { id: "end", type: "end", label: "RETURN", ret: "count", ask: "return count", values: "return ${count}", result: "answer = ${count}" },
    ],
    edges: [
      { from: "start", to: "more" },
      { from: "more", to: "exhaust", label: "YES" },
      { from: "more", to: "end", label: "NO" },
      { from: "exhaust", to: "top", label: "YES" },
      { from: "exhaust", to: "safe", label: "NO" },
      { from: "safe", to: "place", label: "YES" },
      { from: "safe", to: "skip", label: "NO" },
      { from: "place", to: "last" },
      { from: "last", to: "found", label: "YES" },
      { from: "last", to: "down", label: "NO" },
      { from: "found", to: "lift" },
      { from: "lift", to: "more" },
      { from: "down", to: "more" },
      { from: "skip", to: "more" },
      { from: "top", to: "finish", label: "YES" },
      { from: "top", to: "pop", label: "NO" },
      { from: "finish", to: "more" },
      { from: "pop", to: "more" },
    ],
  },
  table: {
    iterationNode: "found", recordAt: "found",
    columns: [{ h: "#", expr: "count", w: 110 }, { h: "queens (column per row)", expr: "queens", w: 700 }],
  },
  answer: { caption: "distinct solutions for ${n} queens" },
};

/** LC 312 — Burst Balloons (interval DP: three nested loops, 11 blocks) */
export const lc312: ProblemSpec = {
  schema: 1,
  problem: { id: 312, title: "Burst Balloons", difficulty: "Hard", goal: "Burst all balloons in the best order to collect the maximum coins." },
  inputs: [{ name: "nums", type: "int[]" }],
  examples: [
    { input: { nums: [3, 1, 5, 8] }, expected: 167 },
    { input: { nums: [1, 5] }, expected: 10 },
    { input: { nums: [7] }, expected: 7 },
  ],
  vars: [
    { name: "a", init: "[1].concat(nums, [1])" },
    { name: "n2", init: "len(nums) + 2" },
    { name: "span", init: "2" }, { name: "left", init: "0" }, { name: "right", init: "0" }, { name: "k", init: "0" },
    { name: "dp", init: "newGrid(len(nums) + 2, len(nums) + 2, 0)" },
  ],
  structures: [
    { id: "A", kind: "array", title: "BALLOONS  (padded with 1s)", source: "a", pointers: [{ label: "left", expr: "left" }, { label: "k", expr: "k" }, { label: "right", expr: "right" }], ranges: [{ from: "left + 1", to: "right - 1", tone: "cyan", style: "tiles", caption: "span ${span}" }] },
    { id: "dp", kind: "grid", title: "TABLE  dp[left][right]  (best coins strictly between)", source: "dp", cursors: [{ label: "here", row: "left", col: "right" }] },
  ],
  flow: {
    nodes: [
      {
        id: "start", type: "start", label: "START", ask: "pad the array with a 1 at each end", values: "a = ${a}", result: "ready",
        say: {
          values: "We pad both ends with a 1 so every balloon always has valid left and right neighbors, even when it is the last one standing.",
        },
      },
      { id: "sloop", type: "decision", label: "SPAN < N ?", test: "span < n2", ask: "is span < n ?", values: "is ${span} < ${n2} ?", result: "${ans}" },
      { id: "linit", type: "process", label: "LEFT = 0", do: ["left = 0"], ask: "left = 0", values: "span = ${span}", result: "left = 0" },
      { id: "lloop", type: "decision", label: "WINDOW FITS?", test: "left + span < n2", ask: "is left + span < n ?", values: "is ${left + span} < ${n2} ?", result: "${ans}" },
      {
        id: "rinit", type: "process", label: "SET RIGHT", do: ["right = left + span", "k = left + 1"], ask: "right = left + span ,  k = left + 1", values: "right = ${right} ,  k = ${k}", result: "interval (${left}, ${right})",
        say: {
          values: "Next, we find the best coins strictly between boundary ${left} and boundary ${right}.",
        },
      },
      { id: "kloop", type: "decision", label: "K < RIGHT ?", test: "k < right", ask: "is k < right ?", values: "is ${k} < ${right} ?", result: "${ans}" },
      {
        id: "relax", type: "process", label: "BURST K LAST",
        do: ["dp[left][right] = max(dp[left][right], dp[left][k] + a[left] * a[k] * a[right] + dp[k][right])"],
        ask: "dp[l][r] = max(dp[l][r], dp[l][k] + a[l]·a[k]·a[r] + dp[k][r])",
        values: "${dp[left][k]} + ${a[left]}·${a[k]}·${a[right]} + ${dp[k][right]}", result: "dp[${left}][${right}] = ${dp[left][right]}",
        focus: [{ on: "A", at: "[left, k, right]", tone: "focus" }, { on: "dp", row: "left", col: "k", tone: "look" }, { on: "dp", row: "k", col: "right", tone: "look" }, { on: "dp", row: "left", col: "right", tone: "add" }],
        say: {
          values: "If balloon ${k} bursts last, its left side scores ${dp[left][k]} and its right side scores ${dp[k][right]}.",
          verdict: "Bursting ${k} against boundaries ${a[left]} and ${a[right]} gives ${dp[left][k] + a[left] * a[k] * a[right] + dp[k][right]}, so the best for (${left}, ${right}) is ${dp[left][right]}.",
        },
      },
      { id: "knext", type: "process", label: "K + 1", do: ["k++"], ask: "k = k + 1", values: "k = ${old.k} + 1", result: "k = ${k}" },
      { id: "lnext", type: "process", label: "LEFT + 1", do: ["left++"], ask: "left = left + 1", values: "left = ${old.left} + 1", result: "left = ${left}" },
      { id: "snext", type: "process", label: "SPAN + 1", do: ["span++"], ask: "span = span + 1", values: "span = ${old.span} + 1", result: "span = ${span}" },
      {
        id: "end", type: "end", label: "RETURN", ret: "dp[0][n2 - 1]", ask: "return dp[0][n-1]", values: "dp[0][${n2 - 1}] = ${dp[0][n2 - 1]}", result: "answer = ${dp[0][n2 - 1]}", focus: [{ on: "dp", row: "0", col: "n2 - 1", tone: "best" }],
        say: {
          values: "With the entire range from 0 to ${n2 - 1} solved, the maximum coins we can collect is ${dp[0][n2 - 1]}.",
        },
      },
    ],
    edges: [
      { from: "start", to: "sloop" },
      { from: "sloop", to: "linit", label: "YES" },
      { from: "sloop", to: "end", label: "NO" },
      { from: "linit", to: "lloop" },
      { from: "lloop", to: "rinit", label: "YES" },
      { from: "lloop", to: "snext", label: "NO" },
      { from: "rinit", to: "kloop" },
      { from: "kloop", to: "relax", label: "YES" },
      { from: "kloop", to: "lnext", label: "NO" },
      { from: "relax", to: "knext" },
      { from: "knext", to: "kloop" },
      { from: "lnext", to: "lloop" },
      { from: "snext", to: "sloop" },
    ],
  },
  table: {
    iterationNode: "relax", recordAt: "relax",
    columns: [{ h: "left", expr: "left", w: 120 }, { h: "k", expr: "k", w: 100 }, { h: "right", expr: "right", w: 130 }, { h: "dp[left][right]", expr: "dp[left][right]", w: 300 }],
  },
  answer: { caption: "maximum coins" },
};
