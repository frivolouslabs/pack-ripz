# Pack Ripz

**Turn your camera roll into a pack ripz game.**

Your photos sit in a slowly turning 3D helix, and every one has a price tag: $1, $5, $10, $25, $50, $100, $500 or $1,000. Click one and a booster pack flies out, tears itself open and pops your photo out as the pulled card, with a random value. Rarity, PnL and ROI show on the card. A run is 5 rips: then you see your ROI, post your name to a daily, weekly and all-time leaderboard, and play again. Share makes a phone-sized image of your best pull and your run's PnL to text to friends.

It's plain HTML, CSS and JavaScript, with no build step and no dependencies apart from Google Fonts. The leaderboard is optional: it needs Cloudflare Pages and a free D1 database (see [Leaderboard](#leaderboard)); on any other host the game works the same, just without the board. The photos here are generated placeholders (soft horizon scenes), not real pictures.

| The pack rips itself | Your pull | The share card |
| --- | --- | --- |
| ![A booster pack mid-rip](docs/pack.jpg) | ![A pulled photo with its value, PnL and ROI](docs/pull.jpg) | ![The 9:16 share image](docs/share.jpg) |

| The pricing page | Both odds tables |
| --- | --- |
| ![The pricing page: average return, house hold and a chart of what $1 of packs gets back](docs/pricing.jpg) | ![Portrait and landscape odds tables with each rarity's share of the value](docs/odds.jpg) |

| Your run on the leaderboard |
| --- |
| ![After 5 rips: ROI, PnL and best pull, a name posted, and the daily leaderboard](docs/leaderboard.jpg) |

| The helix | Dark mode |
| --- | --- |
| ![The helix in light mode](docs/light.jpg) | ![The helix in dark mode](docs/dark.jpg) |

## What it does

- **Pack rip**: click any photo and the pack auto-rips in about a second: it flies in, shakes, tears along the top, then the card pops out with a burst of sparks and a crinkle sound (and a buzz on phones). Click again, or press Enter or Space, to skip straight to the card. With `prefers-reduced-motion`, the photo just opens.
- **Prices**: each photo's pack price comes from a hash of its file name, so it stays the same on every visit and for everyone.
- **Pulls**: opening a pack rolls a rarity (Common, Uncommon, Rare, Ultra Rare, Secret Rare, Chase Hit) and a value. Portrait and landscape photos have their own odds, both generous on purpose. Real pack-rip sites usually keep about 10% for the house; here the average pull is worth about 1.31x the pack, to make it more engaging for the people visiting your site.
  - Portrait packs are steadier: 1.307x on average, and 58% of rips win.
  - Landscape packs are swingier: 1.310x on average, 50% of rips win, and Chase Hits go up to 120x.
  - Hits of 3x or more get a gold glow.
- **Pricing page**: `/pricing/` shows every pack price, both odds tables, the expected-value math step by step, and a simulator with a slider from 10 to 1,000,000 rips per shape, so you can watch short runs swing and long runs land on the formula. It runs in the browser. It reads the same `economy.js` as the game, so it always matches. The **Odds & EV** link (bottom left) opens it, and **Make your own** (bottom right) links to this repo. Both hide during a rip.
- **Game mode or a plain helix**: until `GAME_OPTION_FROM` (1 Jan 2027 by default, in each visitor's local time) the whole site is the pack game. After that it opens as a plain photo helix with no prices, rips or counters, and a holo-foil **I'm feeling lucky** button above the shape picker turns the game on. It then reads **Back to normal**, and the choice is remembered in `localStorage`. Set the date far in the future to stay game-only, or in the past to start with the toggle.
- **Runs of 5**: the counter top left shows rips (0/5), total spent, PnL and ROI. After the 5th rip, closing the card opens the results: ROI, PnL, spent and your best pull, with **Share** and **Play again**. The run is kept in `sessionStorage`, so it survives a reload.
- **Leaderboard**: on the results screen you type a name (up to 16 characters, slurs filtered) and post the run. The board ranks runs by ROI, with **Daily**, **Weekly** and **All-time** tabs (the last 24 hours, the last 7 days, and ever), highlights your row, and tells you your rank on each. The **Board** button in the counter opens it anytime. The server rolls every pull, so a score can't be faked from the browser console. A run takes at most 5 rips and is posted once, and each IP can start at most 40 runs an hour. Without the leaderboard set up, rips roll in the browser and the Board button doesn't show.
- **Share**: builds a 1080x1920 image (Stories and iMessage size) with your best pull and your run's stats, and opens the phone's share sheet. On desktop it downloads the PNG.
- **The helix**: a pool of cards placed along a spiral and recycled as it turns, so hundreds of photos cost the same as a few dozen. Wheel, trackpad, drag and touch all spin it, with coasting. The pill at the bottom switches between portrait and landscape photos, and there are light and dark themes.

## Your photos

1. **Pick them.** 40 to 250 photos is the sweet spot. Have at least 15 portrait and 15 landscape shots, since the bottom pill shows one shape at a time.
2. **Put them in one folder**, for example `~/Pictures/helix`.
   - From Apple Photos, select them and use File › Export.
   - From Google Photos, download them.
   - iPhone `.HEIC` files are fine.
   - The wall follows the folder's name order, so rename files (`01-…`, `02-…`) to choose the order.
3. **Run the script** (or ask Claude to run it for you, below):

   ```sh
   pip install Pillow pillow-heif
   python3 scripts/add_photos.py ~/Pictures/helix
   ```

   It replaces the placeholders with your photos, turned upright, resized to an 800px wall copy and a 2000px full copy, and rebuilds `site/photos/wall.json`.

4. **Bump `PHOTO_REV`** at the top of `site/helix.js` so browsers fetch the new files.

**Privacy:** photos straight off a phone carry their GPS location. The script saves fresh JPEGs with no metadata, so the location is gone. If you add photos any other way, strip it yourself. Remember that everything in `site/photos/` is public once deployed, and so is the repo if you push it to a public GitHub repo.

## Build it with Claude

You don't need to write any code. Here are three ways, from least to most effort.

### 1. Claude Code with this repo (recommended)

Install [Claude Code](https://claude.com/claude-code), clone this repo, open a terminal in it, run `claude` and paste:

> This repo is a photo helix homepage. My photos are in `~/Pictures/helix`. Replace the placeholder photos with mine using `scripts/add_photos.py` (install what it needs), bump `PHOTO_REV` in `site/helix.js`, then run the site locally so I can look at it. Change the page title to "<your name>" and point the top-right "Projects" link to <your link>.

Then, once you like it:

> Deploy this to Cloudflare Pages and walk me through anything I need to click, like logging in and connecting my domain <yourdomain.com>.

Claude Code can see your folder, so this is the easiest way to use lots of photos.

### 2. Claude on the web, with your photos uploaded

At [claude.ai](https://claude.ai), attach a handful of photos to a message (about 20 per message works well) and paste:

> Build me a single-page photo homepage as an HTML artifact. It shows these photos as cards on a slowly turning 3D helix that drifts on its own. Wheel, drag and swipe spin it with momentum, and it settles back to the drift. Hovering lifts the card under the cursor. Clicking opens the photo full-screen, growing out of its card, with arrow keys, buttons and swipe to move between photos and Escape or a click to close. Add a light/dark toggle at the top centre and a portrait/landscape toggle at the bottom centre that switches which photos are on the wall. Use Montserrat, minimal chrome, and honour prefers-reduced-motion.

Follow up with things like *"slower drift"*, *"tighter spiral"*, *"bigger cards on phones"* or *"put my name top-left"*. When you're happy, ask *"turn this into a folder I can host: index.html, a css file, a js file and a photos folder with a wall.json list"*, then deploy it as in Deploy below.

Uploads in chat work for a preview but get heavy past a few dozen photos. For your full set, use the Claude Code route, or put your photos in this repo with the script.

### 3. From scratch with Claude Code

In an empty folder, run `claude` and paste the prompt from option 2, adding at the start:

> Build this as plain HTML, CSS and JS (no build step) in `site/`, reading the photo list from `site/photos/wall.json` with `src`, `w` and `h` for each. Write a script that fills `site/photos/` from my folder `~/Pictures/helix`: resize, rotate upright, strip GPS and other metadata. Run it, then serve the site so I can see it.

Expect two or three rounds of *"that feels too fast / too dense / too small on my phone"* to get the motion right.

## Make it yours

| What | Where |
| --- | --- |
| Wall-sized photos, about 800px on the long side | `site/photos/wall/` |
| Full-size photos with the same file names | `site/photos/images/` |
| The photo list (`src`, `w`, `h` of each wall image) | `site/photos/wall.json` |
| Page title and the top-right link | `site/index.html` |
| Colours, card sizes, pills | `site/helix.css` |
| Speed, coasting, pool size | constants at the top of `site/helix.js` |
| Pack name, coin initials, set name | `PACK_NAME`, `PACK_COIN`, `SET_NAME` in `site/packs/economy.js` |
| Pack prices and how often each appears | `PRICE_TIERS` in `site/packs/economy.js` |
| Pull odds and value ranges (how generous it is) | `PULL_ODDS` in `site/packs/economy.js` |
| The "Make your own" link | `site/index.html` and `site/pricing/index.html` |
| When the game becomes an option (`GAME_OPTION_FROM`) | the `<head>` script in `site/index.html` |
| Rips per run | `RUN_SIZE` in `site/helix.js` and in `lib/runs.js` |
| Board size, runs per hour, name rules | top of `lib/runs.js` |
| Pack artwork | `site/packs/pack-art.webp` (portrait, about 2:3) |

Notes:

- `wall.json` is a list like `[{ "src": "/photos/wall/001.jpg", "w": 600, "h": 800 }]`. The viewer swaps `/photos/wall/` for `/photos/images/` to find the full-size file.
- When you replace photos, bump `PHOTO_REV` in `helix.js` so browsers fetch the new files. When you change `helix.css` or `helix.js`, bump the `?v=` on them in `index.html`.
- `scripts/placeholders.py` regenerates the placeholder set.
- The site name on pulls and on the share card is the domain the page is served from, so it says your domain once deployed.
- `PULL_ODDS` has a `portrait` and a `landscape` list of rarity bands, each with a chance `p` and a value range `lo` to `hi` as multiples of the pack price. The `p` values in each list should add up to 1. To make it harder, move chance from the higher bands to Common. The pricing page recomputes the EV, hold and win rate from these, so check it after a change. A 0.90x EV matches a typical 10% house hold.
- When you change `economy.js`, bump its `?v=` in both `site/index.html` and `site/pricing/index.html`.
- With the leaderboard, the server rolls the pulls from its own copy of `PRICE_TIERS` and `PULL_ODDS` in `lib/economy.js`. If you change the odds or prices in `site/packs/economy.js`, make the same change there; `node --test` fails until they match.

## Run it

```sh
python3 -m http.server 8000 -d site
```

Then open <http://localhost:8000/>. The page fetches `/photos/wall.json` with a root-relative path, so serve `site/` as the web root (opening the file directly won't work).

## Deploy

Any static host will do. On Cloudflare Pages:

```sh
npx wrangler pages deploy site --project-name <your-project>
```

If wrangler won't create a new project, create an empty Pages project with that name in the Cloudflare dashboard first. Netlify, Vercel and GitHub Pages also work: publish the `site/` folder.

`site/_headers` makes the page revalidate on every load and caches photos for a day.

## Leaderboard

The leaderboard runs on Cloudflare Pages Functions (`functions/packs/api/`, with the logic in `lib/runs.js`) and a D1 database, both on Cloudflare's free plan. Skip this section and the game still works, without the board.

1. Create the database:

   ```sh
   npx wrangler d1 create pack-ripz
   ```

2. Make a `wrangler.toml` next to this README, with the `database_id` that printed:

   ```toml
   name = "<your-project>"
   pages_build_output_dir = "site"
   compatibility_date = "2026-11-01"

   [[d1_databases]]
   binding = "DB"
   database_name = "pack-ripz"
   database_id = "<the id from step 1>"
   ```

3. Create the table, then deploy as above:

   ```sh
   npx wrangler d1 execute pack-ripz --remote --file migrations/0001_runs.sql
   npx wrangler pages deploy site --project-name <your-project>
   ```

To try it locally, run the same `d1 execute` with `--local` instead of `--remote`, then `npx wrangler pages dev site` and open the address it prints. To remove a name from the board, delete its row:

```sh
npx wrangler d1 execute pack-ripz --remote --command "DELETE FROM runs WHERE name = 'their name'"
```

`node --test` runs the leaderboard tests (Node 22.5 or newer, for its built-in SQLite).

## Credits

- The pack logo uses the **Pokemon Solid** font by IPBP, under [CC BY 4.0](https://www.fontspace.com/pokemon-solid-font-f13844).
- The pack artwork in `site/packs/` was AI-generated for this project.
- A fan-made toy for fun. Not affiliated with or endorsed by Nintendo, The Pokémon Company or any trading card maker. The prices and pulls are fake money, with nothing to buy and nothing to win.

## License

MIT for the code. See [LICENSE](LICENSE).
