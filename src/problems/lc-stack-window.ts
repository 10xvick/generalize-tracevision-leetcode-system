import type { ProblemSpec } from "@/lib/trace/types";

/** LC 42 — Trapping Rain Water (two pointers, 12-block flowchart with two parallel branches) */
export const lc042: ProblemSpec = {
  schema: 1,
  problem: { id: 42, title: "Trapping Rain Water", difficulty: "Hard", goal: "Given bar heights, compute how much rain water is trapped between the bars." },
  inputs: [{ name: "height", type: "int[]" }],
  examples: [
    { input: { height: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] }, expected: 6 },
    { input: { height: [4, 2, 0, 3, 2, 5] }, expected: 9 },
    { input: { height: [] }, expected: 0 },
  ],
  vars: [
    { name: "l", init: "0" },
    { name: "r", init: "len(height) - 1" },
    { name: "leftMax", init: "0" },
    { name: "rightMax", init: "0" },
    { name: "water", init: "0" },
  ],
  structures: [
    {
      id: "bars", kind: "array", title: "BARS  height", source: "height",
      pointers: [{ label: "l", expr: "l" }, { label: "r", expr: "r" }],
      ranges: [{ from: "l", to: "r", tone: "cyan", style: "box" }],
      chips: ["leftMax = ${leftMax}", "rightMax = ${rightMax}", "water = ${water}"],
    },
  ],
  flow: {
    nodes: [
      { id: "start", type: "start", label: "START", ask: "put one pointer at each end", values: "l = 0 ,  r = ${len(height) - 1} ,  water = 0", result: "ready" },
      { id: "more", type: "decision", label: "L < R ?", test: "l < r", ask: "are the pointers still apart ?", values: "is ${l} < ${r} ?", result: "${ans}" },
      {
        id: "cmp", type: "decision", label: "LEFT SHORTER?", test: "height[l] < height[r]",
        ask: "is the left wall shorter ?", values: "is ${height[l]} < ${height[r]} ?", result: "${ans}",
        say: { verdict: "${yes ? 'Yes, the left wall is the limit, so we work on the left.' : 'No, the right wall is the limit, so we work on the right.'}" },
        focus: [{ on: "bars", at: "[l, r]", tone: "look" }],
      },
      { id: "lhigh", type: "decision", label: "NEW LEFT MAX?", test: "height[l] >= leftMax", ask: "is height[l] >= leftMax ?", values: "is ${height[l]} >= ${leftMax} ?", result: "${ans}", focus: [{ on: "bars", at: "l", tone: "look" }] },
      { id: "lmax", type: "process", label: "RAISE LEFT MAX", do: ["leftMax = height[l]"], ask: "leftMax = height[l]", values: "leftMax = ${height[l]}", result: "leftMax = ${leftMax}", focus: [{ on: "bars", at: "l", tone: "best" }] },
      { id: "ltrap", type: "process", label: "TRAP LEFT", do: ["water += leftMax - height[l]"], ask: "water += leftMax - height[l]", values: "${old.water} + ${leftMax} - ${height[l]}", result: "water = ${water}", focus: [{ on: "bars", at: "l", tone: "add" }] },
      { id: "lmove", type: "process", label: "MOVE L", do: ["l++"], ask: "l = l + 1", values: "l = ${old.l} + 1", result: "l = ${l}" },
      { id: "rhigh", type: "decision", label: "NEW RIGHT MAX?", test: "height[r] >= rightMax", ask: "is height[r] >= rightMax ?", values: "is ${height[r]} >= ${rightMax} ?", result: "${ans}", focus: [{ on: "bars", at: "r", tone: "look" }] },
      { id: "rmax", type: "process", label: "RAISE RIGHT MAX", do: ["rightMax = height[r]"], ask: "rightMax = height[r]", values: "rightMax = ${height[r]}", result: "rightMax = ${rightMax}", focus: [{ on: "bars", at: "r", tone: "best" }] },
      { id: "rtrap", type: "process", label: "TRAP RIGHT", do: ["water += rightMax - height[r]"], ask: "water += rightMax - height[r]", values: "${old.water} + ${rightMax} - ${height[r]}", result: "water = ${water}", focus: [{ on: "bars", at: "r", tone: "add" }] },
      { id: "rmove", type: "process", label: "MOVE R", do: ["r--"], ask: "r = r - 1", values: "r = ${old.r} - 1", result: "r = ${r}" },
      { id: "end", type: "end", label: "RETURN", ret: "water", ask: "return water", values: "return ${water}", result: "answer = ${water}" },
    ],
    edges: [
      { from: "start", to: "more" },
      { from: "more", to: "cmp", label: "YES" },
      { from: "more", to: "end", label: "NO" },
      { from: "cmp", to: "lhigh", label: "YES" },
      { from: "cmp", to: "rhigh", label: "NO" },
      { from: "lhigh", to: "lmax", label: "YES" },
      { from: "lhigh", to: "ltrap", label: "NO" },
      { from: "lmax", to: "lmove" },
      { from: "ltrap", to: "lmove" },
      { from: "lmove", to: "more" },
      { from: "rhigh", to: "rmax", label: "YES" },
      { from: "rhigh", to: "rtrap", label: "NO" },
      { from: "rmax", to: "rmove" },
      { from: "rtrap", to: "rmove" },
      { from: "rmove", to: "more" },
    ],
  },
  table: {
    iterationNode: "more", recordAt: "more",
    columns: [{ h: "l", expr: "l", w: 110 }, { h: "r", expr: "r", w: 110 }, { h: "leftMax", expr: "leftMax", w: 200 }, { h: "rightMax", expr: "rightMax", w: 220 }, { h: "water", expr: "water", w: 180 }],
  },
  answer: { caption: "units of trapped rain water" },
};

/** LC 84 — Largest Rectangle in Histogram (monotonic stack) */
export const lc084: ProblemSpec = {
  schema: 1,
  problem: { id: 84, title: "Largest Rectangle in Histogram", difficulty: "Hard", goal: "Find the area of the largest rectangle that fits inside the histogram." },
  inputs: [{ name: "heights", type: "int[]" }],
  examples: [
    { input: { heights: [2, 1, 5, 6, 2, 3] }, expected: 10 },
    { input: { heights: [2, 4] }, expected: 4 },
    { input: { heights: [1] }, expected: 1 },
  ],
  vars: [
    { name: "i", init: "0" },
    { name: "cur", init: "null" },
    { name: "stack", init: "[]" },
    { name: "top", init: "null" },
    { name: "h", init: "0" },
    { name: "w", init: "0" },
    { name: "area", init: "0" },
    { name: "best", init: "0" },
  ],
  structures: [
    { id: "bars", kind: "array", title: "BARS  heights", source: "heights", pointers: [{ label: "i", expr: "i" }], chips: ["best area = ${best}"] },
    { id: "stk", kind: "stack", title: "STACK  (bar indexes, increasing heights)", source: "stack" },
  ],
  flow: {
    nodes: [
      { id: "start", type: "start", label: "START", ask: "empty stack, best = 0", values: "stack = [ ] ,  best = 0", result: "ready" },
      { id: "check", type: "decision", label: "I <= N ?", test: "i <= len(heights)", ask: "is i <= n ? (n is a sentinel bar of height 0)", values: "is ${i} <= ${len(heights)} ?", result: "${ans}" },
      { id: "read", type: "process", label: "READ BAR", do: ["cur = i < len(heights) ? heights[i] : 0"], ask: "cur = heights[i], or 0 past the end", values: "cur = ${cur}", result: "cur = ${cur}", focus: [{ on: "bars", at: "i", tone: "focus" }] },
      {
        id: "popq", type: "decision", label: "TOP TALLER?", test: "len(stack) > 0 && heights[stack.at(-1)] > cur",
        ask: "is the stack's top bar taller than cur ?", values: "${len(stack) > 0 ? 'is ' + heights[stack.at(-1)] + ' > ' + cur : 'stack is empty'} ?", result: "${ans}",
        focus: [{ on: "stk", at: "len(stack) - 1", tone: "look" }],
      },
      {
        id: "measure", type: "process", label: "POP & MEASURE",
        do: ["top = stack.pop()", "h = heights[top]", "w = len(stack) == 0 ? i : i - stack.at(-1) - 1", "area = h * w", "best = max(best, area)"],
        ask: "pop top ,  area = height × width", values: "${h} × ${w} = ${area} ,  best = ${best}", result: "area = ${area}${area >= best ? ' ★' : ''}",
        focus: [{ on: "bars", at: "top", tone: "remove" }],
      },
      { id: "push", type: "process", label: "PUSH I", do: ["stack.push(i)", "i++"], ask: "push i ,  i = i + 1", values: "push ${old.i} ,  i = ${i}", result: "stack = ${stack}", focus: [{ on: "stk", at: "len(stack) - 1", tone: "add" }] },
      { id: "end", type: "end", label: "RETURN", ret: "best", ask: "return best", values: "return ${best}", result: "answer = ${best}" },
    ],
    edges: [
      { from: "start", to: "check" },
      { from: "check", to: "read", label: "YES" },
      { from: "check", to: "end", label: "NO" },
      { from: "read", to: "popq" },
      { from: "popq", to: "measure", label: "YES" },
      { from: "popq", to: "push", label: "NO" },
      { from: "measure", to: "popq" },
      { from: "push", to: "check" },
    ],
  },
  table: {
    iterationNode: "check", recordAt: "push",
    columns: [{ h: "i", expr: "i - 1", w: 110 }, { h: "cur", expr: "cur", w: 120 }, { h: "stack", expr: "stack", w: 420 }, { h: "area", expr: "area", w: 150 }, { h: "best", expr: "best", w: 150 }],
    starWhen: "area == best && area > 0",
  },
  answer: { caption: "area of the largest rectangle" },
};

/** LC 239 — Sliding Window Maximum (monotonic deque) */
export const lc239: ProblemSpec = {
  schema: 1,
  problem: { id: 239, title: "Sliding Window Maximum", difficulty: "Hard", goal: "Report the maximum of every window of size k as it slides across the array." },
  inputs: [{ name: "nums", type: "int[]" }, { name: "k", type: "int" }],
  examples: [
    { input: { nums: [1, 3, -1, -3, 5, 3, 6, 7], k: 3 }, expected: [3, 3, 5, 5, 6, 7] },
    { input: { nums: [1], k: 1 }, expected: [1] },
    { input: { nums: [9, 11], k: 2 }, expected: [11] },
  ],
  vars: [
    { name: "i", init: "0" },
    { name: "dq", init: "[]" },
    { name: "out", init: "[]" },
  ],
  structures: [
    {
      id: "arr", kind: "array", title: "ARRAY  nums", source: "nums", pointers: [{ label: "i", expr: "i" }],
      ranges: [{ from: "max(0, i - k + 1)", to: "min(i, len(nums) - 1)", tone: "cyan", style: "box", caption: "window of size ${k}" }],
    },
    { id: "dq", kind: "queue", title: "DEQUE  (indexes, front = max)", source: "dq" },
    { id: "res", kind: "array", title: "RESULT  out", source: "out" },
  ],
  flow: {
    nodes: [
      { id: "start", type: "start", label: "START", ask: "empty deque, empty result", values: "dq = [ ] ,  out = [ ]", result: "ready" },
      { id: "check", type: "decision", label: "I < N ?", test: "i < len(nums)", ask: "is i < n ?", values: "is ${i} < ${len(nums)} ?", result: "${ans}" },
      { id: "evict", type: "decision", label: "FRONT OUT?", test: "len(dq) > 0 && dq[0] <= i - k", ask: "has the front index left the window ?", values: "${len(dq) > 0 ? 'front ' + dq[0] + ' <= ' + (i - k) : 'deque is empty'} ?", result: "${ans}", focus: [{ on: "dq", at: "0", tone: "look" }] },
      { id: "popfront", type: "process", label: "DROP FRONT", do: ["dq.shift()"], ask: "remove the front index", values: "dq = ${dq}", result: "dq = ${dq}" },
      { id: "clean", type: "decision", label: "BACK SMALLER?", test: "len(dq) > 0 && nums[dq.at(-1)] <= nums[i]", ask: "is the back value <= nums[i] ?", values: "${len(dq) > 0 ? nums[dq.at(-1)] + ' <= ' + nums[i] : 'deque is empty'} ?", result: "${ans}", focus: [{ on: "dq", at: "len(dq) - 1", tone: "look" }, { on: "arr", at: "i", tone: "focus" }] },
      { id: "popback", type: "process", label: "DROP BACK", do: ["dq.pop()"], ask: "remove the back index", values: "dq = ${dq}", result: "dq = ${dq}" },
      { id: "push", type: "process", label: "PUSH I", do: ["dq.push(i)"], ask: "push i at the back", values: "push ${i}", result: "dq = ${dq}", focus: [{ on: "dq", at: "len(dq) - 1", tone: "add" }] },
      { id: "ready", type: "decision", label: "WINDOW FULL?", test: "i >= k - 1", ask: "is i >= k - 1 ?", values: "is ${i} >= ${k - 1} ?", result: "${ans}" },
      { id: "emit", type: "process", label: "EMIT MAX", do: ["out.push(nums[dq[0]])"], ask: "out gets nums[front]", values: "nums[${dq[0]}] = ${nums[dq[0]]}", result: "out = ${out}", focus: [{ on: "res", at: "len(out) - 1", tone: "add" }, { on: "arr", at: "dq[0]", tone: "best" }] },
      { id: "next", type: "process", label: "NEXT I", do: ["i++"], ask: "i = i + 1", values: "i = ${old.i} + 1", result: "i = ${i}" },
      { id: "end", type: "end", label: "RETURN", ret: "out", ask: "return out", values: "return ${out}", result: "answer = ${out}" },
    ],
    edges: [
      { from: "start", to: "check" },
      { from: "check", to: "evict", label: "YES" },
      { from: "check", to: "end", label: "NO" },
      { from: "evict", to: "popfront", label: "YES" },
      { from: "evict", to: "clean", label: "NO" },
      { from: "popfront", to: "evict" },
      { from: "clean", to: "popback", label: "YES" },
      { from: "clean", to: "push", label: "NO" },
      { from: "popback", to: "clean" },
      { from: "push", to: "ready" },
      { from: "ready", to: "emit", label: "YES" },
      { from: "ready", to: "next", label: "NO" },
      { from: "emit", to: "next" },
      { from: "next", to: "check" },
    ],
  },
  table: {
    iterationNode: "check", recordAt: "next",
    columns: [{ h: "i", expr: "i - 1", w: 100 }, { h: "nums[i]", expr: "nums[i - 1]", w: 170 }, { h: "deque", expr: "dq", w: 300 }, { h: "out", expr: "out", w: 520 }],
  },
  answer: { caption: "maximum of each window" },
};
