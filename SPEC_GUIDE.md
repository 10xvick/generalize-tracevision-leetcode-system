# TraceVision ProblemSpec Authoring Guide (`schema: 1`)

A TraceVision `ProblemSpec` is a pure JSON flowchart program executed by a deterministic engine (`src/lib/trace/engine.ts`).

## 1. Top-Level Schema

```json
{
  "schema": 1,
  "problem": { "id": 312, "title": "Burst Balloons", "difficulty": "Hard", "goal": "One-sentence goal." },
  "inputs": [{ "name": "nums", "type": "int[]" }],
  "examples": [
    { "name": "Example 1", "input": { "nums": [3, 1, 5, 8] }, "expected": 167 }
  ],
  "vars": [{ "name": "span", "init": "2", "hidden": false }],
  "structures": [],
  "flow": { "nodes": [], "edges": [] },
  "table": { "iterationNode": "relax", "recordAt": "relax", "columns": [{ "h": "k", "expr": "k", "w": 100 }] },
  "answer": { "caption": "maximum coins" },
  "limits": { "maxSteps": 5000 }
}
```

- `inputs[].type`: `"string" | "int" | "int[]" | "string[]" | "int[][]" | "string[][]"`.
- `examples`: At least 3 real examples. The engine runs the flowchart on each example and checks `ret === expected`.

## 2. Variables, Expressions, and Statements

- **Every mutable variable MUST be declared in `vars`**. There are no `for` loops or local variable declarations inside `do`.
- **Reserved globals (NEVER use as `var` names):**
  `len`, `sum`, `min`, `max`, `floor`, `ceil`, `round`, `abs`, `sqrt`, `str`, `int`, `ord`, `chr`, `isDigit`, `isAlpha`, `newArray`, `newGrid`, `newSet`, `newMap`, `swap`, `copy`, `sorted`, `join`, `range`, `slice`, `q`, `INF`, `ans`, `yes`, `old`.
- **Allowed expressions:**
  - Literals: `1`, `2.5`, `"x"`, `'x'`, `true`, `false`, `null`, `INF`, `[a, b]`
  - Indexing/ops: `a[i]`, `a.length`, `+ - * / % ** & | ^ << >> < <= > >= == != && || ?? ! c ? a : b`
  - Methods: `.slice`, `.indexOf`, `.includes`, `.charAt`, `.charCodeAt`, `.startsWith`, `.split`, `.push`, `.pop`, `.shift`, `.unshift`, `.at(i)`, `.concat`, `.join`, `.fill`, `.reverse`, `.sort`, `.add`, `.has`, `.delete`, `.clear`, `.toArray()`, `.size`, `.get(k)`, `.getOr(k, def)`, `.set(k, v)`, `.keys()`, `.values()`
  - Strict bounds: out-of-range array/grid reads throw errors. Guard with a `decision` node or ternary.
- **Allowed statements in `node.do[]`** (one per string):
  `x = expr`, `x += expr`, `a[i] = expr`, `a[i][j] = expr`, `x++`, `x--`, `seen.add(c)`, `stk.push(i)`, `swap(a, i, j)`.
- **Templates (`${expr}`):**
  - `old.x` = value of `x` **before** `node.do` ran; bare `x` = value **after**.
  - Inside `decision` nodes: `ans` is `"YES"` or `"NO"`, `yes` is boolean.

## 3. Data Structures (`structures[]`)

Every structure is a pure view of `vars` (ids cannot be `"table"` or `"answer"`):
- `array`: `{ "id", "kind": "array", "title", "source": expr, "pointers": [{ "label", "expr" }], "ranges": [{ "from", "to", "tone": "cyan"|"gold"|"pink"|"green", "style": "box"|"tiles", "caption"?: template }], "chips"?: [template] }`
- `grid`: `{ "id", "kind": "grid", "title", "source": expr, "cursors": [{ "label", "row", "col" }], "chips"?: [template] }` (max `16 x 20`)
- `set` | `map` | `stack` | `queue`: `{ "id", "kind", "title", "source": expr, "chips"?: [template] }` (`set`/`map` require `newSet()`/`newMap()`; `stack`/`queue` use arrays)

## 4. Flowchart Rules (`flow.nodes` & `flow.edges`)

- **Node `id`:** lowercase `[a-z0-9_]+` (no spaces, no duplicates).
- **Node `label`:** `<= 18` chars, `UPPERCASE`.
- **Node types & required fields:**
  - `start` (exactly 1): `ask`, `values`, `result`, optional `do`, `focus`, `show`, `say`. Must have **1 outgoing edge**.
  - `process`: `do` (array), `ask`, `values`, `result`, optional `focus`, `show`, `say`. Must have **1 outgoing edge**.
  - `decision`: `test` (boolean expr), `ask`, `values`, `result` (`"${ans}"`), optional `focus`, `show`, `say`. Must have **2 outgoing edges** with `"label": "YES"` and `"label": "NO"`.
  - `end` (at least 1): `ret` (return expr), `ask`, `values`, `result`, optional `focus`, `show`, `say`. Must have **0 outgoing edges**.
- **Naming consistency:** Variable names in `ask`, `values`, `result`, `label`, `vars`, `test`, and `do` MUST match identically (never define `n2` in `vars` and write `n` in `ask`).

## 5. Narration Rules (`say`)

- The player mutes `say.travel` and `say.ask`. Put spoken narration in **`say.values`** and **`say.verdict`** (and optional `say.data`).
- **Explain WHY, not raw math:** Explain intuition (e.g. why we pad, why we burst `k` last, what the subproblems mean). Never narrate `k = k + 1`.
- **Omit `say`** on pure loop counter increments (`k++`, `left++`, `span++`) and trivial boundary checks — the player plays a subtle beep instead.
- Never backslash-escape `$` in JSON strings (`"${x}"`, not `"\\${x}"`).
