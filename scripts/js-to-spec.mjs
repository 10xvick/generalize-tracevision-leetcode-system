import ts from "typescript";

const RESERVED = new Set([
  "len", "sum", "min", "max", "floor", "ceil", "round", "abs", "sqrt",
  "str", "int", "ord", "chr", "isDigit", "isAlpha", "newArray", "newGrid",
  "newSet", "newMap", "swap", "copy", "sorted", "join", "range", "slice",
  "q", "INF", "ans", "yes", "old",
]);

function normalizeExpr(raw, renames) {
  let s = raw.trim();
  // Replace Math.* helpers with engine builtins
  s = s.replace(/\bMath\.(max|min|floor|ceil|round|abs|sqrt)\b/g, "$1");
  s = s.replace(/\bInfinity\b/g, "INF");
  // Convert 2D grid creation patterns: Array.from({length: R}, () => new Array(C).fill(F)) or new Array(R).fill(0).map(() => new Array(C).fill(F))
  s = s.replace(/Array\.from\(\s*\{\s*length\s*:\s*([^}]+)\}\s*,\s*\(\)\s*=>\s*(?:new\s+)?Array\(([^)]+)\)\.fill\(([^)]+)\)\s*\)/g, "newGrid($1, $2, $3)");
  s = s.replace(/(?:new\s+)?Array\(([^)]+)\)\.fill\([^)]*\)\.map\(\s*\(\)\s*=>\s*(?:new\s+)?Array\(([^)]+)\)\.fill\(([^)]+)\)\s*\)/g, "newGrid($1, $2, $3)");
  s = s.replace(/(?:new\s+)?Array\(([^)]+)\)\.fill\(([^)]+)\)/g, "newArray($1, $2)");
  s = s.replace(/\b(?:new\s+)?Array\(([^)]+)\)/g, "newArray($1, 0)");
  // Convert [1, ...nums, 1] -> [1].concat(nums, [1])
  s = s.replace(/\[\s*([^,\]]+)\s*,\s*\.\.\.([A-Za-z_]\w*)\s*,\s*([^\]]+)\s*\]/g, "[$1].concat($2, [$3])");
  s = s.replace(/\[\s*\.\.\.([A-Za-z_]\w*)\s*,\s*([^\]]+)\s*\]/g, "$1.concat([$2])");
  s = s.replace(/\[\s*([^,\]]+)\s*,\s*\.\.\.([A-Za-z_]\w*)\s*\]/g, "[$1].concat($2)");
  s = s.replace(/\bnew\s+Set\(\)/g, "newSet()");
  s = s.replace(/\bnew\s+Map\(\)/g, "newMap()");
  s = s.replace(/===/g, "==").replace(/!==/g, "!=");
  for (const [from, to] of renames) {
    s = s.replace(new RegExp(`\\b${from}\\b`, "g"), to);
  }
  return s;
}

function safeName(name, renames) {
  if (renames.has(name)) return renames.get(name);
  if (RESERVED.has(name)) {
    const nn = `${name}_v`;
    renames.set(name, nn);
    return nn;
  }
  return name;
}

/** Compiles a standard JS `solve(...)` function into a verified TraceVision ProblemSpec. */
export function compileJsToSpec({ problem, inputs, examples, code, tableHint }) {
  const sf = ts.createSourceFile("solve.js", code, ts.ScriptTarget.ES2022, true);
  const fn = sf.statements.find((s) => ts.isFunctionDeclaration(s));
  if (!fn || !fn.body) throw new Error("Expected a top-level function declaration");

  const print = (node) => code.slice(node.getStart(sf), node.getEnd());
  const renames = new Map();
  const vars = [];
  const varSet = new Set(inputs.map((i) => i.name));

  const declareVar = (rawName, initRaw) => {
    const name = safeName(rawName, renames);
    if (varSet.has(name)) return name;
    varSet.add(name);
    vars.push({ name, init: initRaw });
    return name;
  };

  // Pre-scan all variable declarations in the function so every mutable var is declared in `vars`
  const topInits = new Set();
  fn.body.statements.forEach((st) => {
    if (ts.isVariableStatement(st)) {
      st.declarationList.declarations.forEach((d) => {
        if (ts.isIdentifier(d.name)) {
          topInits.add(d);
          const init = d.initializer ? normalizeExpr(print(d.initializer), renames) : "0";
          declareVar(d.name.text, init);
        }
      });
    }
  });
  function scanDecls(node) {
    ts.forEachChild(node, (ch) => {
      if (ts.isVariableDeclaration(ch) && ts.isIdentifier(ch.name) && !topInits.has(ch)) {
        declareVar(ch.name.text, "0");
      }
      scanDecls(ch);
    });
  }
  scanDecls(fn.body);

  // Build CFG nodes & edges
  const nodes = [];
  const edges = [];
  let seq = 0;
  const uid = (prefix) => `${prefix}_${++seq}`;

  const startId = "start";
  nodes.push({
    id: startId,
    type: "start",
    label: "START",
    ask: "initialize state",
    values: vars.map((v) => `${v.name} = \${${v.name}}`).join(" ,  ") || "ready",
    result: "ready",
  });

  function substExpr(expr, useOld = false) {
    return expr
      .split(/(\s*(?:<=|>=|==|!=|&&|\|\||[<>+\-*/%])\s*)/)
      .map((part) => {
        const t = part.trim();
        if (!t || /^(<=|>=|==|!=|&&|\|\||[<>+\-*/%])$/.test(t)) return part;
        if (/^(?:\d+(?:\.\d+)?|true|false|null|INF|".*"|'.*')$/.test(t)) return t;
        const inner = useOld ? t.replace(/\b([A-Za-z_]\w*)\b(?!\s*\()/g, (m) => (varSet.has(m) ? `old.${m}` : m)) : t;
        return `\${${inner}}`;
      })
      .join("");
  }
  function substAssign(stmt) {
    if (/^[A-Za-z_]\w*\+\+$/.test(stmt)) {
      const v = stmt.slice(0, -2);
      return `${v} = \${old.${v}} + 1`;
    }
    if (/^[A-Za-z_]\w*--$/.test(stmt)) {
      const v = stmt.slice(0, -2);
      return `${v} = \${old.${v}} - 1`;
    }
    const eq = stmt.indexOf("=");
    if (eq > 0 && stmt[eq - 1] !== "!" && stmt[eq + 1] !== "=") {
      const lhs = stmt.slice(0, eq).trim();
      const rhs = stmt.slice(eq + 1).trim();
      return `${lhs} = ${substExpr(rhs, true)}`;
    }
    return stmt;
  }

  function mkLabel(raw, fallback) {
    const clean = raw.replace(/\s+/g, " ").trim().toUpperCase();
    return clean.length <= 18 ? clean : fallback.slice(0, 18);
  }

  function stmtToDo(st) {
    if (ts.isVariableStatement(st)) {
      if (st.declarationList.declarations.every((d) => topInits.has(d))) return [];
      return st.declarationList.declarations.map((d) => {
        const name = safeName(d.name.text, renames);
        const val = d.initializer ? normalizeExpr(print(d.initializer), renames) : "0";
        return `${name} = ${val}`;
      });
    }
    if (ts.isExpressionStatement(st)) {
      return [normalizeExpr(print(st.expression), renames)];
    }
    return [];
  }

  // Returns { entry, exits: [{ from, label? }] }
  function compileBlock(stmts) {
    let entry = null;
    let exits = [];
    let pendingDo = [];

    const flushDo = () => {
      if (!pendingDo.length) return;
      const id = uid("step");
      const first = pendingDo[0];
      const targetVar = first.match(/^([A-Za-z_]\w*(?:\[[^\]]+\])*)/)?.[1] || "step";
      const valExpr = pendingDo.map(substAssign).join(" ,  ");
      const resExpr = `${targetVar} = \${${targetVar}}`;
      nodes.push({
        id,
        type: "process",
        label: mkLabel(pendingDo[0].replace(/\[[^\]]+\]/g, ""), "UPDATE"),
        do: pendingDo,
        ask: pendingDo.join(" ,  "),
        values: valExpr,
        result: resExpr,
      });
      if (!entry) entry = id;
      exits.forEach((ex) => edges.push({ from: ex.from, to: id, ...(ex.label ? { label: ex.label } : {}) }));
      exits = [{ from: id }];
      pendingDo = [];
    };

    const connectSub = (sub) => {
      if (!sub.entry) return;
      if (!entry) entry = sub.entry;
      exits.forEach((ex) => edges.push({ from: ex.from, to: sub.entry, ...(ex.label ? { label: ex.label } : {}) }));
      exits = sub.exits;
    };

    for (const st of stmts) {
      if (ts.isVariableStatement(st) || ts.isExpressionStatement(st)) {
        pendingDo.push(...stmtToDo(st));
        continue;
      }
      flushDo();

      if (ts.isReturnStatement(st)) {
        const retExpr = st.expression ? normalizeExpr(print(st.expression), renames) : "0";
        const id = uid("end");
        nodes.push({
          id,
          type: "end",
          label: "RETURN",
          ret: retExpr,
          ask: `return ${retExpr}`,
          values: `${retExpr} = \${${retExpr}}`,
          result: `answer = \${${retExpr}}`,
        });
        if (!entry) entry = id;
        exits.forEach((ex) => edges.push({ from: ex.from, to: id, ...(ex.label ? { label: ex.label } : {}) }));
        exits = [];
        break;
      }

      if (ts.isIfStatement(st)) {
        const cond = normalizeExpr(print(st.expression), renames);
        const decId = uid("if");
        nodes.push({
          id: decId,
          type: "decision",
          label: mkLabel(cond + "?", "CHECK?"),
          test: cond,
          ask: `is ${cond} ?`,
          values: `is ${substExpr(cond)} ?`,
          result: "${ans}",
        });
        if (!entry) entry = decId;
        exits.forEach((ex) => edges.push({ from: ex.from, to: decId, ...(ex.label ? { label: ex.label } : {}) }));

        const thenStmts = ts.isBlock(st.thenStatement) ? [...st.thenStatement.statements] : [st.thenStatement];
        const thenSub = compileBlock(thenStmts);
        const newExits = [];
        if (thenSub.entry) {
          edges.push({ from: decId, to: thenSub.entry, label: "YES" });
          newExits.push(...thenSub.exits);
        } else {
          newExits.push({ from: decId, label: "YES" });
        }

        if (st.elseStatement) {
          const elseStmts = ts.isBlock(st.elseStatement) ? [...st.elseStatement.statements] : [st.elseStatement];
          const elseSub = compileBlock(elseStmts);
          if (elseSub.entry) {
            edges.push({ from: decId, to: elseSub.entry, label: "NO" });
            newExits.push(...elseSub.exits);
          } else {
            newExits.push({ from: decId, label: "NO" });
          }
        } else {
          newExits.push({ from: decId, label: "NO" });
        }
        exits = newExits;
        continue;
      }

      if (ts.isWhileStatement(st) || ts.isForStatement(st)) {
        if (ts.isForStatement(st) && st.initializer) {
          if (ts.isVariableDeclarationList(st.initializer)) {
            st.initializer.declarations.forEach((d) => {
              const name = safeName(d.name.text, renames);
              const val = d.initializer ? normalizeExpr(print(d.initializer), renames) : "0";
              pendingDo.push(`${name} = ${val}`);
            });
          } else {
            pendingDo.push(normalizeExpr(print(st.initializer), renames));
          }
          flushDo();
        }
        const cond = st.condition ? normalizeExpr(print(st.condition), renames) : "true";
        const decId = uid("loop");
        nodes.push({
          id: decId,
          type: "decision",
          label: mkLabel(cond + "?", "LOOP?"),
          test: cond,
          ask: `is ${cond} ?`,
          values: `is ${substExpr(cond)} ?`,
          result: "${ans}",
        });
        if (!entry) entry = decId;
        exits.forEach((ex) => edges.push({ from: ex.from, to: decId, ...(ex.label ? { label: ex.label } : {}) }));

        const bodyStmts = ts.isBlock(st.statement) ? [...st.statement.statements] : [st.statement];
        if (ts.isForStatement(st) && st.incrementor) {
          bodyStmts.push(ts.factory.createExpressionStatement(st.incrementor));
          // Attach synthetic text for incrementor
          const incTxt = normalizeExpr(print(st.incrementor), renames);
          const bodyOnly = compileBlock(bodyStmts.slice(0, -1));
          const incId = uid("inc");
          nodes.push({
            id: incId,
            type: "process",
            label: mkLabel(incTxt, "NEXT"),
            do: [incTxt],
            ask: incTxt,
            values: substAssign(incTxt),
            result: `${incTxt.replace(/\+\+|--/, "")} = \${${incTxt.replace(/\+\+|--/, "").trim()}}`,
          });
          if (bodyOnly.entry) {
            edges.push({ from: decId, to: bodyOnly.entry, label: "YES" });
            bodyOnly.exits.forEach((ex) => edges.push({ from: ex.from, to: incId, ...(ex.label ? { label: ex.label } : {}) }));
          } else {
            edges.push({ from: decId, to: incId, label: "YES" });
          }
          edges.push({ from: incId, to: decId });
        } else {
          const bodySub = compileBlock(bodyStmts);
          if (bodySub.entry) {
            edges.push({ from: decId, to: bodySub.entry, label: "YES" });
            bodySub.exits.forEach((ex) => edges.push({ from: ex.from, to: decId, ...(ex.label ? { label: ex.label } : {}) }));
          } else {
            edges.push({ from: decId, to: decId, label: "YES" });
          }
        }
        exits = [{ from: decId, label: "NO" }];
      }
    }

    flushDo();
    return { entry, exits };
  }

  const bodySub = compileBlock([...fn.body.statements]);
  if (bodySub.entry) edges.push({ from: startId, to: bodySub.entry });

  // Upgrade 1D-initialized arrays that are 2D-indexed (`dp[i][j]`) to `newGrid(size, size, 0)` so grid panels work from step 0
  for (const v of vars) {
    const m = v.init.match(/^newArray\(([^,]+),\s*0\)$/);
    if (m && new RegExp(`\\b${v.name}\\s*\\[[^\\]]+\\]\\s*\\[`).test(code)) {
      v.init = `newGrid(${m[1].trim()}, ${m[1].trim()}, 0)`;
    }
  }

  // Infer structures automatically from vars + inputs
  const structures = [];
  const allCode = vars.map((v) => v.init).join(" ") + " " + code;
  const ptrCandidates = vars.filter((v) => /^(i|j|k|l|r|left|right|mid|lo|hi|span)$/i.test(v.name)).map((v) => v.name);

  for (const v of vars) {
    if (/newGrid\(/.test(v.init)) {
      const cursors = ptrCandidates.length >= 2
        ? [{ label: "cell", row: ptrCandidates[0], col: ptrCandidates[1] }]
        : [];
      structures.push({ id: v.name, kind: "grid", title: `GRID  ${v.name}`, source: v.name, cursors });
    } else if (/\.concat\(|newArray\(/.test(v.init)) {
      const pointers = ptrCandidates.slice(0, 3).map((p) => ({ label: p, expr: p }));
      structures.push({ id: v.name, kind: "array", title: `ARRAY  ${v.name}`, source: v.name, pointers });
    } else if (/newSet\(/.test(v.init)) {
      structures.push({ id: v.name, kind: "set", title: `SET  ${v.name}`, source: v.name });
    } else if (/newMap\(/.test(v.init)) {
      structures.push({ id: v.name, kind: "map", title: `MAP  ${v.name}`, source: v.name });
    }
  }
  if (!structures.length) {
    const arrInp = inputs.find((i) => i.type === "int[]" || i.type === "string[]" || i.type === "string");
    if (arrInp) {
      structures.push({
        id: arrInp.name,
        kind: "array",
        title: `INPUT  ${arrInp.name}`,
        source: arrInp.name,
        pointers: ptrCandidates.slice(0, 3).map((p) => ({ label: p, expr: p })),
      });
    }
  }

  // Attach automatic focus marks on nodes that index an array or grid structure
  const structById = new Map(structures.map((s) => [s.id, s]));
  for (const n of nodes) {
    const exprText = [n.test, ...(n.do || [])].filter(Boolean).join(" ");
    if (!exprText) continue;
    const focus = [];
    for (const [id, st] of structById) {
      if (st.kind === "grid") {
        const gm = [...exprText.matchAll(new RegExp(`\\b${id}\\s*\\[([^\\]]+)\\]\\s*\\[([^\\]]+)\\]`, "g"))];
        gm.slice(0, 3).forEach((m) => focus.push({ on: id, row: m[1].trim(), col: m[2].trim(), tone: "focus" }));
      } else if (st.kind === "array") {
        const am = [...exprText.matchAll(new RegExp(`\\b${id}\\s*\\[([^\\]]+)\\]`, "g"))].map((m) => m[1].trim());
        if (am.length === 1) focus.push({ on: id, at: am[0], tone: "focus" });
        else if (am.length > 1) focus.push({ on: id, at: `[${[...new Set(am)].join(", ")}]`, tone: "focus" });
      }
    }
    if (focus.length) n.focus = focus;
  }

  // Pick a clean iteration table node (first non-increment process node inside a loop)
  const procNodes = nodes.filter((n) => n.type === "process" && !n.id.startsWith("inc_"));
  const iterNode = procNodes[procNodes.length - 1]?.id;
  const scalarVars = vars.filter((v) => !/newGrid|newArray|newSet|newMap|concat/.test(v.init)).slice(0, 4);

  const spec = {
    schema: 1,
    problem,
    inputs,
    examples,
    vars,
    structures,
    flow: { nodes, edges },
    ...(iterNode && scalarVars.length
      ? {
          table: {
            iterationNode: iterNode,
            recordAt: iterNode,
            columns: scalarVars.map((v) => ({ h: v.name, expr: v.name, w: 140 })),
          },
        }
      : {}),
    answer: { caption: tableHint || problem.title },
    limits: { maxSteps: 5000 },
  };

  return spec;
}
