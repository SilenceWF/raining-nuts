# 🌰 Dryfo Falling Nuts

Arcade catcher for the **Dryfo Christmas Event**. Mobile-first web app (Next.js + canvas),
Greek + English, shared top‑10 leaderboard, selfie head, synthesized music & SFX. No image/audio files at all –
everything is drawn / synthesized in code.

## Run locally
```bash
npm install
npm run dev          # http://localhost:3000   (leaderboard is in-memory locally)
npm run test:pool    # proves every player gets an identical, fair pool
```

## Deploy to Vercel (≈ 5 min)
1. Push this folder to a GitHub repo → **vercel.com → Add New → Project → Import**. No settings needed.
2. In the project: **Storage → Create / Connect → Upstash Redis** (Marketplace, free tier is plenty). Connect it to the
   project – Vercel injects `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) automatically.
3. **Redeploy** once so the env vars are picked up. Open `/api/leaderboard` – it should answer `"storage":"redis"`.
4. Share the URL (or a QR code) with the guests. The camera needs HTTPS – Vercel provides it.

**The leaderboard is only permanent once step 2 is done.** Without Redis the app still plays, but scores live in a
serverless instance's memory and vanish on the next cold start – the leaderboard, end screen and `/qr` page then show a
⚠ "storage isn't connected" warning so you can't miss it. Nothing expires once Redis is connected (no TTL on any key).
Quick check: `/api/leaderboard` must answer `"persistent":true`.
To reset the board before the party: Upstash console → delete keys `nc:lb` and `nc:profiles`.

## QR code for the guests
* Open **`https://<your-domain>/qr`** on the venue TV / projector (or print it – the print view is just title + QR).
  It also shows the live top 10 next to the code on wide screens.
* Inside the game, **Home → "Invite friends · QR"** shows the same code, so guests can let friends scan their phone.
* The code always points at the address the page was opened from – open `/qr` on your **production domain**, not a preview URL.
* Test it once with a real phone camera before the party.

## The rules (all in `src/game/config.ts`)
| | |
|---|---|
| Pool | **160 foods** ("items left" in the HUD) in 8 waves of 20, plus hazards on top: **16 flaming coals** and **16 snowballs** (2 + 2 per wave, never back-to-back). Hazards don't count towards the pool; the game ends when all 192 things have fallen |
| Golden | 8 of the 160 foods (5 %, exactly one per wave) – catch it → its points, then **whole score × 1.25** (all eight ≈ ×6) |
| Combo | every **3 catches in a row** adds **+0.1** to the multiplier on food points (×1.1, ×1.2 … capped at ×2.0). A coal or a missed food resets it; a snowball doesn't |
| Coal | catch it → **−100 points** (never below 0), basket cracks and slows for 0.8 s |
| Snowball | catch it → basket is **frozen for 0.75 s**, no points lost |
| Points | one shared **value ladder** (9 tiers, same points and counts for every team): 10 (×38) · 15 (×22) · 15 (×22) · 20 (×22) · 25 (×14) · 25 (×12) · 35 (×10) · 40 (×10) · 50 (×10). Each tier has a nut skin and a fruit skin – see *Teams* below (rarer = fewer in the pool) |
| Speed | 1.2× faster than v1 (fall time, spawn rate and the basket speed cap) – a run is about 2 minutes |

### Why it's fair
* Every run draws from **the same bag**: same foods, same coals, same snowballs, same goldens, same point budget per
  wave (snake-draft) – only the *order* is shuffled per run (seeded RNG).
* The golden is always in every wave (a multiplier is worth more late, so its timing is not left to luck).
  Perfect-play score across 4 000 random pools: mean ≈ 17 000, σ = 2.5 % (p5–p95: 16 306–17 701).
* Same difficulty curve, a **capped basket speed** (identical on finger, mouse and keyboard), fixed-timestep physics
  (frame-rate independent). Server rejects impossible scores.

### Leaderboard
Nickname is the identity (case-insensitive). A new score only **replaces** the old one if it is **higher**; the
selfie/nickname spelling follows the latest run. Top 10 shown (during the competition there is an extra top-10 list per team, and a separate final board; podium with gold/silver/bronze trophies for 1–3, list for 4–10);
if you're outside it, your place is shown next to your score.

### Playing again on another phone ("sync")
On the first screen choose **I already play**, type the nickname and the **PIN** you saved and tap *Log in* – the nickname and selfie are
loaded from the leaderboard store (`POST /api/login`), so nobody has to retake the selfie. See *Player PINs* below.

## Teams & the competition

Players pick **Team Nuts 🥜** or **Team Fruits 🍑** (EL: Ομάδα Ξηροί Καρποί / Ομάδα Αποξ. Φρούτα) when they create their profile.

| Phase | What happens |
|---|---|
| **Warm-up** (`open`) | Today's behaviour. Players can change team in *Edit profile*; the admin can move anyone. Players that existed before teams were introduced get a random, balanced team and see a one-time "You're on Team X" notice. |
| **Part 1 · Qualifying** | *Admin → Start competition.* Teams are **locked**. Each player gets the admin-set number of runs (default 3, `0` = unlimited). Team Nuts only catch nuts, Team Fruits only fruits. Scores already on the board **count as part-1 results**. The leaderboard shows the overall list on top plus one list per team. |
| **Part 2 · The final** | *Admin → Start final.* The top N of each team (default 10) are snapshotted as finalists. Only finalists can play (others see a "watch the big screen" message), every item is mixed (nuts + fruits), final scores start from zero on a separate board, and the final run cap applies (default 3). A team with fewer than N players sends everyone. |
| **Finished** | *Admin → End the final.* `/tv` and the app show the winners – **prizes go to the final top 3**. |

The server decides everything: which board a score goes to, whether the player may play, and how many runs are left – the client's team/phase is never trusted. A run counts when its score is submitted, so abandoning a game does not burn an attempt.

**Fair items.** Both teams play the *same* ladder, so a Nuts score and a Fruits score are directly comparable:
peanut/banana chip · walnut/raisin · hazelnut/cranberry · almond/apricot · brazil nut/kiwi · cashew/fig · pecan/mango · pistachio/date · macadamia/fruit mix. The final mixes both skins 50/50 in every tier.

**Admin controls** (`/admin` → 🏁 Competition): step indicator, team counts, phase buttons (two-tap confirm), finalist preview, "re-pick finalists" option, rule caps (part-1 runs, final runs, finalists per team), shuffle teams (only while open), *Back one step* as an emergency undo (no data is deleted), per-player team toggle (works at any time), and two resets: **Reset scores** (keeps players and teams) or **Reset everything** (both need typing `RESET`).

**Before the event:** do a dry run through all phases with a few test players, then press *Reset scores* (or *Reset everything*) and *Back* to warm-up if needed.

> Teams, phases and run counters live in Redis – **without Upstash Redis nothing survives a restart** (the admin page warns about it).

## Player PINs (account protection)

Every profile gets a random **4-digit PIN** (shown as `Nick#4821`) when it is created. It is stored only as a salted hash on the server and is never shown on boards, the TV or the share card.

- The phone you registered on remembers the PIN – you never type it there. It is needed to **log in on another phone** ("I already play" tab: nickname + PIN) or after clearing browser data.
- A **"Save your PIN!"** pop-up appears when the PIN is created (copy button + "take a screenshot" tip). *Edit profile → 🔑 Your secret PIN* lets players show / copy it, **pick their own 4 digits** or **roll a new random PIN** (needs the current PIN).
- Saving a profile, logging in and **submitting scores** all require the PIN, so nobody can post as someone else just by knowing the nickname. Typing a taken nickname on the "New player" tab says so and offers to log in.
- Brute-force guard: 5 wrong PINs per nickname (or 40 per IP) in 10 minutes → locked for the rest of the window.
- **Existing players** (created before PINs): the first time they open the game on their usual phone the profile is claimed automatically and they get the pop-up. Until then it is claimable by whoever types that nickname first.
- **Admin → Players**: 🔑 = protected, 🔓 = not claimed yet. Tap it to issue a **new PIN** for a player who forgot theirs (shown once so you can tell them).
- API: `POST /api/profile` (create / update, returns `pin` once), `POST /api/login`, `POST /api/pin` (change / re-roll).

## Scenery follows the real clock
Sky, sun/moon, hills, trees and snow ground change with the player's local time (night → dawn → day → sunset → dusk, smooth
blends; clouds by day, stars + aurora at night). Snow, string lights and the Christmas look are on at every hour.
Preview any hour by adding `?time=14.5` (or `?time=22`) to the URL. Code: `src/game/daytime.ts`.

## Admin dashboard (`/admin`)

User: **`ThisIsNuts`**. The **first person to open `/admin` chooses the password** – do it right after the first deploy. After that setup is locked.

- Run the **competition** (phases, run caps, teams) – see *Teams & the competition*.
- Turn the **prize line** on/off (shown on the home screen only while ON) and edit its EN / EL text (default: "The final top 3 win a Dryfo gift box!").
- See stats, search / remove players, move players between teams, reset scores or everything (type `RESET`), change the password.
- Password is stored as a scrypt hash in Redis (`nc:admin`); session cookie is httpOnly, 12 h. 10 failed logins in 5 min lock login for a few minutes.
- Forgot the password? Delete the `nc:admin` key in Upstash – the next visitor can set a new one.
- Settings and password are only permanent when Upstash Redis is connected.

## Winners screen for the TV (`/tv`)

Fullscreen live scoreboard for the venue screen, phase-aware: **Team Nuts | overall top-10 | Team Fruits** during warm-up and part 1; the **live final board** (finalists per team + final top list) during the final; and the **winners podium** (top 3 with Santa hats, trophies, team badges, team totals, prize line) once the final is ended. QR code in the corner. Refreshes every 5 s; scales to any screen size (designed for 16:9).

## Assets & A5 poster (`/assets`)

The game has **no image files** – every food, the scenery, the Santa hat and the share card are drawn by code. Open **`https://<your-domain>/assets`** to export them:

- **A5 poster (148 × 210 mm)** – live preview, Greek or English, choice of scene (night, dusk, sunset, day, dawn), editable QR address, prize line and an optional extra line (date / venue). Downloads: print **PDF with 3 mm bleed** (TrimBox set), PNG 1748×2480 (300 dpi), PNG with bleed (1818×2550).
- **Backgrounds** – the game's landscape for each time of day, A5 300 dpi (and the full 9:16 game scene).
- **Foods** – all 18 items, normal and golden, plus coal, snowball and star: transparent PNG, 1024 px.
- **Extras** – Santa hat, title lettering, "Christmas Event" pill, QR code (PNG + SVG).
- **Download everything (.zip)** – all of the above in folders.

Everything is rendered in the browser with the game's own code (`src/lib/assetPack.ts`, sprites in `src/game/sprites.ts`), so the files always match the game. Set the address field to your **production domain** before printing and scan the preview with a phone. Fonts: Bangers, Fredoka and Comfortaa (free Google fonts) – install them if you edit the files elsewhere.

## Extras

- **Share card** – the end screen has a share button that renders a 1080×1920 story image (selfie, team badge / FINAL badge, score, place) and opens the phone's share sheet (falls back to a download).
- **Santa hats** on the top-3 podium faces.
- **Combo flames** – gold flames from the basket at a 15-streak, blue flames at 30, plus MAX COMBO pop at ×2.
- Wave banner sits high on the screen so it never covers the falling items.

## Controls
Touch: drag anywhere · Mouse: move · Keyboard: ← → / A D – **tap = small hop, hold = steady glide** (stops the moment you let go) · Esc: pause.
Tuning: `KEY_HOP`, `KEY_HOLD_DELAY`, `KEY_GLIDE` in `src/game/config.ts`.

## Layout
```
src/game/   config.ts (rules, item ladder) · teams.ts (team looks) · pool.ts (fair pool) · engine.ts (game) · sprites.ts (food art) ·
            vfx.ts (sakuga-style effects) · scene.ts (night scene) · audio.ts (music+SFX) · i18n.ts
src/components/  App, Home, Profile (selfie), GameScreen, EndScreen, Leaderboard, Fireworks …
src/app/api/     score · leaderboard · profile · login · pin · state · settings · admin     src/lib/server/ store.ts (Redis / in-memory) · competition.ts (teams, phases, runs, boards)
```
Rename the game: `appTitle` in `src/game/i18n.ts` and `metadata` in `src/app/layout.tsx`.

