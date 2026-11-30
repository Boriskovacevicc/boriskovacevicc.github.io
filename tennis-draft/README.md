# 6–0 6–0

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

The night colours are the default. A phone set to light mode gets a day-court version of the same layout. The header switch chooses Light, Dark, or System, and System follows the device. The choice is remembered on this device. The small info button explains the draft in a few lines. The brand colour is the single token `--accent` (optic yellow `#dff25a`). No one pink can reach 4.5:1 on both the night court `#08110d` and the day paper `#f6f4ef`. The pink that clears WCAG AA for large text and buttons on both is `#e11970` (4.2:1 on each). A softer blush, `#f0b7cf`, is 11.3:1 at night and too light by day; small day-mode text in that hue should use `#9d3d68` (5.8:1 on `#f6f4ef`).

Playing needs no account. The first visit signs in anonymously and draws a name like Player 48217. After a season the result offers Google and an email link. Both keep that guest’s scores when the account is new. Facebook is hidden until `AUTH_PROVIDERS.facebook` in `js/cloud.js` is set to true. Phone sign-in is left out because SMS is billed. A profile photo from Google or Facebook is used when there is one. Otherwise the player picks one of the pictures in `assets/avatars/` (replace the placeholder WebPs, or edit `manifest.json`). Uploading a picture is left for later, because Firebase Storage needs the Blaze plan. Names can change once a week. The board still hides any name containing “test”.

Before sign-in works in the Firebase console for project `boki-games`:

- Authentication → Sign-in method: Anonymous stays enabled. Enable Google. Enable Email/Password and turn on email link (passwordless). Leave the password option off if you only want the link. Leave Facebook off until a Meta app id exists, then enable Facebook and set the flag above. Do not enable Apple or Phone.
- Authentication → Settings → Authorized domains: `localhost`, `boki-games.firebaseapp.com`, `boki-games.web.app`, `boriskovacevicc.github.io`, and `playdoublebagel.com`. Add `www.playdoublebagel.com` as well if that host will be used.
- Google sign-in also needs an OAuth consent screen on the linked Google Cloud project (app name, support email, external user type).
- Publish `firestore.rules` from the repo root. The new `users` and `usernames` matches do not loosen the other games. Do not turn on Storage yet.

`node tennis-draft/tools/layout-check.mjs` checks that nothing scrolls sideways and that text still clears WCAG AA, in light and dark, for phone portrait and landscape, iPad portrait and landscape, and desktop up to 1920×1080. It needs `playwright-core` and Chrome. On a mouse or trackpad, hovering a dealt card or a drafted player opens that player's surface ratings.

## Season score

The result opens with a score from 0 to 100. Win rate is worth 30, the four Slams 40, the nine Masters 18 and the Finals 12. Titles at 500s and 250s can add up to 8, and the total stops at 100, so skipping those events does not cost points. 100 is an undefeated season that wins every event entered, including all four Slams, all nine Masters and the Finals. The Season summary shows the pieces.

## Leaderboard

Scores can be submitted to the `tennisDraftScores` collection in the existing `boki-games` Firebase project. The board has ATP and WTA tabs. WTA is reserved and shows as coming soon. Names containing “test” are left off the board. The rules for that collection are in the repo’s `firestore.rules`; they do not change the other collections. Publish that file from the Firestore rules tab after this is merged. Until then the board shows the last copy saved on the device.

## Android

See [android-app/README.md](android-app/README.md). The wrapper loads this same web build.

## Data

`data/atp-players.json` is the source of truth: 300 players, 50 in each of six eras. The generator that produced it is not part of this folder.
