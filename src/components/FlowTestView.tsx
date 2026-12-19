import { useEffect, useRef } from "react";

interface FNode {
  id: string;
  type: "start" | "process" | "decision" | "end";
  label: string;
  num?: number;
  tw?: number;
  w?: number;
  h?: number;
  layer?: number;
  cx?: number;
  cy?: number;
  top?: number;
  bot?: number;
  _o?: number;
}
interface FEdge {
  from: string;
  to: string;
  label?: string;
  back?: boolean;
  _skip?: boolean;
  _side?: number;
  _chan?: number;
  pts?: [number, number][];
  lab?: [number, number] | null;
}

const FF = "Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif";
const F = (w: number, s: number) => `${w} ${s}px ${FF}`;
const FLOW_FONT = 48,
  FLOW_GX = 380,
  FLOW_GY = 104,
  FLOW_TITLE = 150,
  REF = 1440;

const COLORS: Record<string, string> = {
  start: "#a78bfa",
  process: "#22d3ee",
  decision: "#fbbf24",
  end: "#c084fc",
};

/** Generates a realistic flowchart with exact nodeCount blocks (5..50), branches, skips, and loopbacks. */
function makeFlow(nodeCount: number): { nodes: FNode[]; edges: FEdge[] } {
  const nodes: FNode[] = [{ id: "n0", type: "start", label: "START" }];
  const edges: FEdge[] = [];
  let prevId = "n0";
  let i = 1;
  let stage = 0;

  while (i < nodeCount - 1) {
    const remaining = nodeCount - 1 - i;
    if (remaining >= 3 && stage % 2 === 1) {
      // Decision with YES/NO branches merging back
      const decId = `n${i++}`;
      const yesId = `n${i++}`;
      const noId = `n${i++}`;
      nodes.push({ id: decId, type: "decision", label: `COND ${stage}?` });
      nodes.push({ id: yesId, type: "process", label: `DO YES ${stage}` });
      nodes.push({ id: noId, type: "process", label: `DO NO ${stage}` });
      edges.push({ from: prevId, to: decId });
      edges.push({ from: decId, to: yesId, label: "YES" });
      edges.push({ from: decId, to: noId, label: "NO" });

      if (i < nodeCount - 1) {
        const mergeId = `n${i++}`;
        nodes.push({ id: mergeId, type: "process", label: `STEP ${stage}` });
        edges.push({ from: yesId, to: mergeId });
        edges.push({ from: noId, to: mergeId });
        if (stage >= 3 && stage % 4 === 3) {
          edges.push({ from: mergeId, to: `n${Math.max(1, i - 6)}`, label: "LOOP", back: true });
        }
        prevId = mergeId;
      } else {
        edges.push({ from: yesId, to: `n${i}` });
        edges.push({ from: noId, to: `n${i}` });
        prevId = "";
      }
    } else {
      const id = `n${i++}`;
      const isDec = remaining >= 2 && stage % 3 === 2;
      nodes.push({ id, type: isDec ? "decision" : "process", label: isDec ? `MORE ${stage}?` : `PROCESS ${stage}` });
      edges.push({ from: prevId, to: id });
      if (isDec && i > 3) {
        edges.push({ from: id, to: `n${Math.max(1, i - 3)}`, label: "YES", back: true });
      }
      prevId = id;
    }
    stage++;
  }

  const endId = `n${nodeCount - 1}`;
  nodes.push({ id: endId, type: "end", label: "RETURN" });
  if (prevId) edges.push({ from: prevId, to: endId });
  return { nodes, edges };
}

function layoutFlow(FLOW_NODES: FNode[], FLOW_EDGES: FEdge[], mctx: CanvasRenderingContext2D) {
  const measure = (t: string, font: string) => {
    mctx.font = font;
    return mctx.measureText(t).width;
  };
  const nodes = FLOW_NODES.map((n, i) => ({ ...n, num: i + 1 }));
  const byId: Record<string, FNode> = {};
  nodes.forEach((n) => (byId[n.id] = n));
  nodes.forEach((n) => {
    const tw = measure(n.label, F(850, FLOW_FONT));
    n.tw = tw;
    if (n.type === "decision") {
      n.w = tw + 330;
      n.h = 170;
    } else if (n.type === "process") {
      n.w = tw + 210;
      n.h = 124;
    } else {
      n.w = tw + 200;
      n.h = 112;
    }
  });
  const edgesIn = FLOW_EDGES.map((e) => ({ ...e }));
  const fwd = edgesIn.filter((e) => !e.back);
  const layer: Record<string, number> = {};
  nodes.forEach((n) => (layer[n.id] = 0));
  for (let k = 0; k < nodes.length + 2; k++)
    fwd.forEach((e) => {
      layer[e.to] = Math.max(layer[e.to], layer[e.from] + 1);
    });
  edgesIn.forEach((e) => {
    e._skip = !e.back && layer[e.to] - layer[e.from] > 1;
  });
  const layers: FNode[][] = [];
  nodes.forEach((n) => {
    n.layer = layer[n.id];
    (layers[n.layer] = layers[n.layer] || []).push(n);
  });

  let gx = FLOW_GX,
    gy = FLOW_GY,
    bottom = 0,
    minX = 0,
    maxX = 0,
    left = 0,
    right = 0;
  const place = () => {
    let y = FLOW_TITLE;
    layers.forEach((Ls) => {
      Ls.forEach((n) => {
        const ie = fwd.find((e) => e.to === n.id && !e._skip) || fwd.find((e) => e.to === n.id);
        const p = ie ? byId[ie.from] : null;
        n._o = (p && p.cx != null ? p.cx : 0) + (ie && ie.label === "YES" ? -1 : ie && ie.label === "NO" ? 1 : 0);
      });
      Ls.sort((a, b) => (a._o ?? 0) - (b._o ?? 0));
      const lh = Math.max(...Ls.map((n) => n.h!)),
        tw = Ls.reduce((a, n) => a + n.w!, 0) + gx * (Ls.length - 1);
      let x = -tw / 2;
      Ls.forEach((n) => {
        n.cx = x + n.w! / 2;
        n.cy = y + lh / 2;
        x += n.w! + gx;
      });
      y += lh + gy;
    });
    bottom = y - gy + 70;
    minX = Math.min(...nodes.map((n) => n.cx! - n.w! / 2));
    maxX = Math.max(...nodes.map((n) => n.cx! + n.w! / 2));
    const sideIdx = { l: 0, r: 0 };
    edgesIn.forEach((e) => {
      if (!e.back && !e._skip) return;
      const a = byId[e.from];
      e._side = e._skip && Math.abs(a.cx!) <= 1 ? (sideIdx.l < sideIdx.r ? -1 : 1) : a.cx! < -1 ? -1 : 1;
      const k = e._side < 0 ? sideIdx.l++ : sideIdx.r++;
      e._chan = e._side < 0 ? minX - 100 - k * 80 : maxX + 100 + k * 80;
    });
    left = Math.min(minX, ...edgesIn.filter((e) => e.back || e._skip).map((e) => e._chan!)) - 90;
    right = Math.max(maxX, ...edgesIn.filter((e) => e.back || e._skip).map((e) => e._chan!)) + 90;
  };
  place();
  const rawW = right - left,
    rawH = bottom;
  if (rawW > rawH) {
    gx = Math.max(160, Math.round(FLOW_GX * (rawH / rawW)));
    gy = Math.min(260, Math.round(FLOW_GY + (rawW - rawH) / Math.max(1, layers.length)));
    place();
  }
  const W = Math.max(right - left, bottom, REF),
    H = W,
    offX = (left + right) / 2,
    offY = bottom / 2;
  nodes.forEach((n) => {
    n.cx! -= offX;
    n.cy! -= offY;
    n.top = n.cy! - n.h! / 2;
    n.bot = n.cy! + n.h! / 2;
  });
  edgesIn.forEach((e) => {
    const a = byId[e.from],
      b = byId[e.to];
    let pts: [number, number][];
    if (e.back || e._skip) {
      const ch = e._chan! - offX,
        sx = a.cx! + (e._side! * a.w!) / 2,
        my = b.top! - gy / 2;
      pts = [
        [sx, a.cy!],
        [ch, a.cy!],
        [ch, my],
        [b.cx!, my],
        [b.cx!, b.top!],
      ];
    } else if (a.type === "decision" && Math.abs(b.cx! - a.cx!) > 5) {
      const sd = Math.sign(b.cx! - a.cx!);
      pts = [
        [a.cx! + (sd * a.w!) / 2, a.cy!],
        [b.cx!, a.cy!],
        [b.cx!, b.top!],
      ];
    } else if (Math.abs(b.cx! - a.cx!) < 5) {
      pts = [
        [a.cx!, a.bot!],
        [b.cx!, b.top!],
      ];
    } else {
      const my = (a.bot! + b.top!) / 2;
      pts = [
        [a.cx!, a.bot!],
        [a.cx!, my],
        [b.cx!, my],
        [b.cx!, b.top!],
      ];
    }
    e.pts = pts;
    if (e.label) {
      const p0 = pts[0],
        p1 = pts[1];
      e.lab = Math.abs(p1[1] - p0[1]) < 1 ? [p0[0] + Math.sign(p1[0] - p0[0]) * 92, p0[1] - 50] : [p0[0] + 80, p0[1] + 52];
    }
  });
  return { nodes, edges: edgesIn, W, H, rawW: Math.round(rawW), rawH: Math.round(rawH), layers: layers.length, gx, gy };
}

function FlowCard({ count }: { count: number }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const infoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const size = 440;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const x = canvas.getContext("2d")!;
    const { nodes, edges } = makeFlow(count);
    const FL = layoutFlow(nodes, edges, x);

    x.save();
    x.scale(dpr, dpr);
    const sc = size / FL.W;
    x.translate(size / 2, size / 2);
    x.scale(sc, sc);

    // Panel background
    const W = FL.W,
      H = FL.H;
    x.fillStyle = "#0a1023";
    x.strokeStyle = "#26345c";
    x.lineWidth = Math.max(8, W * 0.008);
    x.beginPath();
    x.roundRect(-W / 2, -H / 2, W, H, Math.min(48, W * 0.025));
    x.fill();
    x.stroke();

    // Header
    x.textAlign = "left";
    x.textBaseline = "middle";
    x.font = F(900, 62);
    x.fillStyle = "#ede9fe";
    x.fillText("ALGORITHM", -W / 2 + 64, -H / 2 + 78);

    // Edges
    edges.forEach((_, idx) => {
      const e = FL.edges[idx];
      if (!e.pts) return;
      x.beginPath();
      x.moveTo(e.pts[0][0], e.pts[0][1]);
      for (let i = 1; i < e.pts.length; i++) x.lineTo(e.pts[i][0], e.pts[i][1]);
      x.strokeStyle = e.back ? "#fb7185" : "#475569";
      x.lineWidth = Math.max(8, W * 0.003);
      x.stroke();
    });

    // Nodes
    FL.nodes.forEach((n) => {
      const w = n.w!,
        h = n.h!;
      x.save();
      x.translate(n.cx!, n.cy!);
      x.beginPath();
      if (n.type === "decision") {
        x.moveTo(0, -h / 2);
        x.lineTo(w / 2, 0);
        x.lineTo(0, h / 2);
        x.lineTo(-w / 2, 0);
        x.closePath();
      } else {
        x.roundRect(-w / 2, -h / 2, w, h, n.type === "process" ? 24 : h / 2);
      }
      x.fillStyle = "#111827";
      x.fill();
      x.lineWidth = Math.max(6, W * 0.0025);
      x.strokeStyle = COLORS[n.type] || "#94a3b8";
      x.stroke();
      x.font = F(850, FLOW_FONT);
      x.fillStyle = "#e2e8f0";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(n.label, 0, 2);
      x.restore();
    });

    x.restore();
    if (infoRef.current) {
      infoRef.current.textContent = `raw ${FL.rawW}×${FL.rawH} → square ${Math.round(FL.W)}×${Math.round(FL.H)} · ${FL.layers} layers · gx=${FL.gx} gy=${FL.gy}`;
    }
  }, [count]);

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-3">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-black text-cyan-300">{count} blocks</span>
        <span className="rounded-full border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-black text-emerald-300">
          1:1 SQUARE
        </span>
      </div>
      <canvas ref={ref} className="block w-full aspect-square rounded-xl" />
      <div ref={infoRef} className="mt-2 font-mono text-[10px] text-slate-400" />
    </div>
  );
}

const COUNTS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

export default function FlowTestView() {
  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <a href="#/" className="text-sm font-bold text-slate-400 hover:text-white">
          ← Library
        </a>
        <h1 className="text-2xl font-black">10-Flow Stress Test (5 → 50 blocks)</h1>
      </div>
      <p className="mb-6 max-w-3xl text-sm text-slate-400">
        Each panel renders a synthetic flowchart (decisions, branches, and loopbacks) using the exact two-pass square{" "}
        <code className="text-cyan-300">layoutFlow()</code> rules from <code className="text-cyan-300">runtime.ts</code>.
      </p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {COUNTS.map((c) => (
          <FlowCard key={c} count={c} />
        ))}
      </div>
    </main>
  );
}
