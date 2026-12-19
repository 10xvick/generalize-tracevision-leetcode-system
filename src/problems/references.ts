/* Independent, hand-written reference solutions + seeded input generators.
   They are only used to VERIFY the AI-authored flowcharts — never to produce a trace. */
/* eslint-disable @typescript-eslint/no-explicit-any */

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ri = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const str = (r: Rng, alpha: string, len: number) => Array.from({ length: len }, () => alpha[ri(r, 0, alpha.length - 1)]).join("");
const arr = (r: Rng, len: number, lo: number, hi: number) => Array.from({ length: len }, () => ri(r, lo, hi));

export interface Reference {
  id: number;
  solve: (i: any) => unknown;
  /** size 1 = smallest … size 10 = largest the visualiser accepts */
  gen: (r: Rng, size: number) => Record<string, unknown>;
}

export const REFERENCES: Reference[] = [
  {
    id: 3,
    solve: ({ s }) => {
      let best = 0, l = 0;
      const last = new Map<string, number>();
      for (let r = 0; r < s.length; r++) {
        if (last.has(s[r]) && last.get(s[r])! >= l) l = last.get(s[r])! + 1;
        last.set(s[r], r);
        best = Math.max(best, r - l + 1);
      }
      return best;
    },
    gen: (r, z) => ({ s: str(r, "abcd", ri(r, 1, 4 + z * 4)) }),
  },
  {
    id: 4,
    solve: ({ a, b }) => {
      const m = [...a, ...b].sort((x, y) => x - y);
      const n = m.length;
      return n % 2 ? m[(n - 1) / 2] : (m[n / 2 - 1] + m[n / 2]) / 2;
    },
    gen: (r, z) => {
      let a = arr(r, ri(r, 0, 2 + z * 2), -9, 20).sort((x, y) => x - y);
      const b = arr(r, ri(r, 0, 2 + z * 2), -9, 20).sort((x, y) => x - y);
      if (!a.length && !b.length) a = [ri(r, 0, 5)];
      return { a, b };
    },
  },
  {
    id: 10,
    solve: ({ s, p }) => new RegExp("^(?:" + p + ")$").test(s),
    gen: (r, z) => {
      const toks = ["a", "b", ".", "a*", "b*", ".*"];
      const p = Array.from({ length: ri(r, 1, 2 + Math.floor(z / 2)) }, () => toks[ri(r, 0, toks.length - 1)]).join("");
      return { s: str(r, "ab", ri(r, 0, 2 + z)), p };
    },
  },
  {
    id: 42,
    solve: ({ height: h }) => {
      let w = 0;
      for (let i = 0; i < h.length; i++) {
        const lm = Math.max(...h.slice(0, i + 1)), rm = Math.max(...h.slice(i));
        w += Math.min(lm, rm) - h[i];
      }
      return w;
    },
    gen: (r, z) => ({ height: arr(r, ri(r, 0, 3 + z * 5), 0, 7) }),
  },
  {
    id: 52,
    solve: ({ n }) => {
      let c = 0;
      const cols = new Set<number>(), d1 = new Set<number>(), d2 = new Set<number>();
      const go = (row: number) => {
        if (row === n) return void c++;
        for (let k = 0; k < n; k++) {
          if (cols.has(k) || d1.has(row - k) || d2.has(row + k)) continue;
          cols.add(k); d1.add(row - k); d2.add(row + k);
          go(row + 1);
          cols.delete(k); d1.delete(row - k); d2.delete(row + k);
        }
      };
      go(0);
      return c;
    },
    gen: (r, z) => ({ n: ri(r, 1, Math.min(6, 2 + Math.ceil(z / 2))) }),
  },
  {
    id: 72,
    solve: ({ w1, w2 }) => {
      const dp = Array.from({ length: w1.length + 1 }, (_, i) => Array.from({ length: w2.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
      for (let i = 1; i <= w1.length; i++)
        for (let j = 1; j <= w2.length; j++)
          dp[i][j] = w1[i - 1] === w2[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
      return dp[w1.length][w2.length];
    },
    gen: (r, z) => ({ w1: str(r, "abc", ri(r, 0, Math.min(9, 2 + z))), w2: str(r, "abc", ri(r, 0, Math.min(9, 2 + z))) }),
  },
  {
    id: 76,
    solve: ({ s, t }) => {
      let best = "";
      for (let i = 0; i < s.length; i++)
        for (let j = i + 1; j <= s.length; j++) {
          const w = s.slice(i, j);
          const need = new Map<string, number>();
          for (const c of t) need.set(c, (need.get(c) || 0) + 1);
          for (const c of w) if (need.has(c)) need.set(c, need.get(c)! - 1);
          if ([...need.values()].every((v) => v <= 0) && (best === "" || w.length < best.length)) best = w;
        }
      return best;
    },
    gen: (r, z) => ({ s: str(r, "ABC", ri(r, 1, 4 + z * 3)), t: str(r, "ABC", ri(r, 1, 3)) }),
  },
  {
    id: 84,
    solve: ({ heights: h }) => {
      let best = 0;
      for (let i = 0; i < h.length; i++) {
        let l = i, r = i;
        while (l > 0 && h[l - 1] >= h[i]) l--;
        while (r < h.length - 1 && h[r + 1] >= h[i]) r++;
        best = Math.max(best, h[i] * (r - l + 1));
      }
      return best;
    },
    gen: (r, z) => ({ heights: arr(r, ri(r, 1, 3 + z * 4), 0, 9) }),
  },
  {
    id: 239,
    solve: ({ nums, k }) => {
      const out: number[] = [];
      for (let i = 0; i + k <= nums.length; i++) out.push(Math.max(...nums.slice(i, i + k)));
      return out;
    },
    gen: (r, z) => {
      const nums = arr(r, ri(r, 1, 3 + z * 4), -6, 9);
      return { nums, k: ri(r, 1, nums.length) };
    },
  },
  {
    id: 312,
    solve: ({ nums }) => {
      const a = [1, ...nums, 1], n = a.length;
      const dp = Array.from({ length: n }, () => Array(n).fill(0));
      for (let len = 2; len < n; len++)
        for (let l = 0; l + len < n; l++) {
          const rr = l + len;
          for (let k = l + 1; k < rr; k++) dp[l][rr] = Math.max(dp[l][rr], dp[l][k] + a[l] * a[k] * a[rr] + dp[k][rr]);
        }
      return dp[0][n - 1];
    },
    gen: (r, z) => ({ nums: arr(r, ri(r, 1, Math.min(10, 2 + z)), 0, 9) }),
  },
];
