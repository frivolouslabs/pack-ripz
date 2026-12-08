// Pack odds for the server, which rolls every leaderboard pull so the board can't be faked.
// Must match PRICE_TIERS and PULL_ODDS in site/packs/economy.js (the browser copy, also used by
// /pricing/). If you change the odds there, change them here too: `node --test` checks they agree.

export const PRICE_TIERS = [
  [1, 22],
  [5, 20],
  [10, 18],
  [25, 14],
  [50, 10],
  [100, 8],
  [500, 5],
  [1000, 3],
];

export const PULL_ODDS = {
  portrait: [
    { p: 0.42, lo: 0.35, hi: 0.95, name: "Common" },
    { p: 0.43, lo: 1.05, hi: 1.5, name: "Uncommon" },
    { p: 0.12, lo: 1.5, hi: 3, name: "Rare" },
    { p: 0.025, lo: 3, hi: 8, name: "Ultra Rare" },
    { p: 0.004, lo: 8, hi: 30, name: "Secret Rare" },
    { p: 0.001, lo: 30, hi: 100, name: "Chase Hit" },
  ],
  landscape: [
    { p: 0.5005, lo: 0.3, hi: 0.95, name: "Common" },
    { p: 0.35, lo: 1.05, hi: 1.6, name: "Uncommon" },
    { p: 0.118, lo: 1.6, hi: 3, name: "Rare" },
    { p: 0.025, lo: 3, hi: 8, name: "Ultra Rare" },
    { p: 0.005, lo: 8, hi: 30, name: "Secret Rare" },
    { p: 0.0015, lo: 30, hi: 120, name: "Chase Hit" },
  ],
};

export function hashString(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}

export function packPrice(src) {
  const total = PRICE_TIERS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = hashString(src) % total;
  for (const [value, weight] of PRICE_TIERS) {
    if (roll < weight) return value;
    roll -= weight;
  }
  return PRICE_TIERS[0][0];
}

export function photoShape(photo) {
  return photo.w >= photo.h ? "landscape" : "portrait";
}

// One pull: pick a band by its chance, then a log-uniform multiple inside it.
export function rollPull(photo, random = Math.random) {
  const cost = packPrice(photo.src);
  const odds = PULL_ODDS[photoShape(photo)];
  let roll = random();
  let band = odds[0];
  for (const candidate of odds) {
    if (roll < candidate.p) {
      band = candidate;
      break;
    }
    roll -= candidate.p;
  }
  const mult = band.lo * Math.pow(band.hi / band.lo, random());
  const value = Math.max(0.01, Math.round(cost * mult * 100) / 100);
  return { cost, value, rarity: band.name };
}
