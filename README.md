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
| Points | proportional to value / rarity: peanut & banana chip 10 · walnut, hazelnut 15 · almond, apricot, kiwi, fruit mix 20 · brazil, cashew, fig 25 · mango 30 · pecan 35 · pistachio 40 · macadamia 50 (rarer = fewer in the pool) |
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
selfie/nickname spelling follows the latest run. Top 10 shown (podium with gold/silver/bronze trophies for 1–3, list for 4–10);
if you're outside it, your place is shown next to your score.

### Playing again on another phone ("sync")
On the first screen choose **I already play**, type the nickname you used before and tap *Continue* – the nickname and selfie are
loaded from the leaderboard store (`GET /api/profile?nick=…`), so nobody has to retake the selfie. (A profile exists once the player
has finished at least one game.)

## Scenery follows the real clock
Sky, sun/moon, hills, trees and snow ground change with the player's local time (night → dawn → day → sunset → dusk, smooth
blends; clouds by day, stars + aurora at night). Snow, string lights and the Christmas look are on at every hour.
Preview any hour by adding `?time=14.5` (or `?time=22`) to the URL. Code: `src/game/daytime.ts`.

## Admin dashboard (`/admin`)

User: **`ThisIsNuts`**. The **first person to open `/admin` chooses the password** – do it right after the first deploy. After that setup is locked.

- Turn the **prize line** on/off (shown on the home screen only while ON) and edit its EN / EL text.
- See stats, search / remove players, reset the whole board (type `RESET`), change the password.
- Password is stored as a scrypt hash in Redis (`nc:admin`); session cookie is httpOnly, 12 h. 10 failed logins in 5 min lock login for a few minutes.
- Forgot the password? Delete the `nc:admin` key in Upstash – the next visitor can set a new one.
- Settings and password are only permanent when Upstash Redis is connected.

## Winners screen for the TV (`/tv`)

Fullscreen live scoreboard for the venue screen: podium with Santa hats, a spotlight that cycles through the top players, live top-10, QR code and the prize line (when enabled). Refreshes every few seconds; scales to any screen size.

## Extras

- **Share card** – the end screen has a share button that renders a 1080×1920 story image (selfie, score, place) and opens the phone's share sheet (falls back to a download).
- **Santa hats** on the top-3 podium faces.
- **Combo flames** – gold flames from the basket at a 15-streak, blue flames at 30, plus MAX COMBO pop at ×2.
- Wave banner sits high on the screen so it never covers the falling items.

## Controls
Touch: drag anywhere · Mouse: move · Keyboard: ← → / A D · Esc: pause.

## Layout
```
src/game/   config.ts (rules) · pool.ts (fair pool) · engine.ts (game) · sprites.ts (food art) ·
            vfx.ts (sakuga-style effects) · scene.ts (night scene) · audio.ts (music+SFX) · i18n.ts
src/components/  App, Home, Profile (selfie), GameScreen, EndScreen, Leaderboard, Fireworks …
src/app/api/     score (POST) · leaderboard (GET) · profile (GET, sync mode)      src/lib/server/store.ts  Redis / in-memory
```
Rename the game: `appTitle` in `src/game/i18n.ts` and `metadata` in `src/app/layout.tsx`.

