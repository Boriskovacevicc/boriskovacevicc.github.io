# Tennis Draft

A one-season ATP draft. You fill nine attributes from real players, then the year is simulated on the device. The page is self-contained: its own markup, styles, data and service worker, so it can move to another domain or into the Android wrapper without the Boki Games hub.

Open `index.html` from any static server. GitHub Pages serves this folder at `/tennis-draft/`.

```bash
cd tennis-draft
python3 -m http.server 8765
```

Then visit `http://127.0.0.1:8765/`.

## How a season works

Each attribute is dealt once. A random era shows eight players, each on a random surface, with that player's surface rating for the attribute you opened. Confirming locks the number in. One era reroll and one surface reroll are available for the whole draft. A player can only fill one slot.

The season is best-of-five at the four Slams (Australian Open hard, Roland Garros clay, Wimbledon grass, US Open hard), best-of-three at the nine Masters 1000s, a handful of 500s and 250s, and the ATP Finals if you finish the regular year in the top 8. Points follow the 2025 PIF ATP table. You start unranked. Draws use the live ranking: the top 4 seeds sit in different quarters, and all 16 seeds sit in different sections so they cannot meet before the round of 16. Early-round opponents are ranked players without a historical name. From the quarter-final on, opponents are named players from the database.

Sets use `p = 1 / (1 + 10^(-gap / 8))`. Stamina weighs more on every extra set and in best-of-five. Mentality weighs more in semi-finals, finals and tiebreaks. Tour opponents are eased toward the middle of the field before the match so a near-perfect draft (about 97–99 in every attribute) is a genuine level above the week-to-week tour, while builds a few points apart still upset each other. The numbers from `node test/calibrate.mjs` are in the pull request that added the game.

An in-progress draft and past seasons stay in `localStorage` under `tennis-draft-v1`. **Share result** uses the device share sheet when there is one, and otherwise copies the text. **Remove ads** hides the empty bottom banner. No ad code is loaded.

The typeface is [Outfit](https://fonts.google.com/specimen/Outfit), used under the SIL Open Font License.

## Android

See [android-app/README.md](android-app/README.md). The wrapper loads this same web build.

## Data

`data/atp-players.json` is the source of truth: 300 players, 50 in each of six eras. The generator that produced it is not part of this folder.
