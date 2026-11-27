import burn from "./burn.json";
// import choking from "./choking.json"; ...add the rest

export const PROTOCOLS = [burn /*, choking, ... */];

export function matchProtocol(text) {
  const t = text.toLowerCase();
  let best = null, bestScore = 0;
  for (const p of PROTOCOLS) {
    const score = p.keywords.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return best;
}