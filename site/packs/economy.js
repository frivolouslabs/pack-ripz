/* Pack economy, shared by the helix (/helix.js) and the pricing page (/pricing/).
   Every photo is a pack with a fixed price. Opening one rolls a card worth a random
   multiple of that price. The odds are tilted toward the player on purpose: both
   shapes return about 1.31x the pack price on average (a -31% hold for the house). */

/* Rename the packs here. SITE is shown on pulls and the share card. */
const PACK_NAME = "Pack Ripz";
const PACK_COIN = "PR";
const SET_NAME = "Shutter Sparks";
const SITE = location.host || "localhost";

/* [pack price in $, weight]: how often each price shows up across the photos. */
const PRICE_TIERS = [
  [1, 22],
  [5, 20],
  [10, 18],
  [25, 14],
  [50, 10],
  [100, 8],
  [500, 5],
  [1000, 3],
];

/* Rarity bands per photo shape. p is the chance of the band; the card's value is
   pack price x a multiple drawn log-uniformly between lo and hi.
   Portrait: steady, ~1.307x EV, 58% of rips win.
   Landscape: swingier, ~1.310x EV, 50% of rips win, bigger chase hits. */
const PULL_ODDS = {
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

function hashString(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h;
}

/* The price comes from a hash of the file path, so a photo costs the same for everyone. */
function packPrice(photo) {
  if (photo.price) return photo.price;
  const total = PRICE_TIERS.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = hashString(photo.src) % total;
  let price = PRICE_TIERS[0][0];
  for (const [value, weight] of PRICE_TIERS) {
    if (roll < weight) {
      price = value;
      break;
    }
    roll -= weight;
  }
  photo.price = price;
  return price;
}

function photoShape(photo) {
  return photo.w >= photo.h ? "landscape" : "portrait";
}

function oddsFor(photo) {
  return PULL_ODDS[photoShape(photo)];
}

/* One random pull: pick a band by its chance, then a log-uniform multiple inside it. */
function rollMultiple(odds) {
  let roll = Math.random();
  let band = odds[0];
  for (const candidate of odds) {
    if (roll < candidate.p) {
      band = candidate;
      break;
    }
    roll -= candidate.p;
  }
  return { band, mult: band.lo * Math.pow(band.hi / band.lo, Math.random()) };
}

/* Average multiple of a log-uniform band: (hi - lo) / ln(hi / lo). */
function bandMean(band) {
  return (band.hi - band.lo) / Math.log(band.hi / band.lo);
}

/* Share of a band's pulls worth more than the pack (multiple above 1). */
function bandWinShare(band) {
  if (band.lo >= 1) return 1;
  if (band.hi <= 1) return 0;
  return Math.log(band.hi) / Math.log(band.hi / band.lo);
}

function oddsStats(odds) {
  let ev = 0;
  let win = 0;
  let bigHit = 0;
  for (const band of odds) {
    ev += band.p * bandMean(band);
    win += band.p * bandWinShare(band);
    if (band.lo >= 3) bigHit += band.p;
  }
  return { ev, win, hold: 1 - ev, bigHit };
}
