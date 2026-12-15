// Word captions (the user asked for them on this short): 1-4 words per card, broken at punctuation, timed to
// voice/words.json; the spoken word turns yellow. Big rounded sans with a thick plum outline, lower-middle third.
import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import WORDS from "./words.json";

type W = { w: string; s: number; e: number };
const FPS = 30;
const groups: { words: W[]; a: number; b: number }[] = (() => {
  const ws = WORDS as W[], out: { words: W[]; a: number; b: number }[] = [];
  let cur: W[] = [];
  const push = () => { if (cur.length) out.push({ words: cur, a: cur[0].s, b: cur[cur.length - 1].e }); cur = []; };
  ws.forEach((w) => {
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0);
    if (cur.length && (cur.length >= 3 || chars + w.w.length > 14 || w.s - cur[cur.length - 1].e > 0.35)) push();
    cur.push(w);
    if (/[.,?!:]$/.test(w.w) || w.w.endsWith('"')) push();
  });
  push();
  // each card holds until the next one starts (max 0.6 s past its last word)
  out.forEach((g, i) => { g.b = Math.min(out[i + 1]?.a ?? g.b + 0.6, g.b + 0.6); });
  return out;
})();

export const Captions: React.FC<{ wide?: boolean }> = ({ wide }) => {
  const f = useCurrentFrame(), t = f / FPS;
  const g = groups.find((x) => t >= x.a - 0.05 && t < x.b);
  if (!g) return null;
  const k = Math.min(1, (t - (g.a - 0.05)) * FPS / 4), pop = 0.82 + 0.18 * (1 - (1 - k) ** 3);
  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: wide ? 800 : 1180 }}>
      <div style={{ transform: `scale(${pop})`, textAlign: "center", maxWidth: wide ? 1500 : 1000, lineHeight: 1.05,
        fontFamily: '"Arial Black", "Segoe UI Black", Impact, sans-serif', fontWeight: 900, fontSize: wide ? 84 : 104, letterSpacing: 1,
        WebkitTextStroke: "18px #241726", paintOrder: "stroke fill", textTransform: "uppercase" }}>
        {g.words.map((w, i) => (
          <span key={i} style={{ color: t >= w.s - 0.03 ? (t < w.e + 0.05 ? "#ffe14a" : "#ffffff") : "#ffffff", marginRight: i < g.words.length - 1 ? 22 : 0 }}>
            {w.w.replace(/[",]/g, "").replace(/\.$/, "")}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
