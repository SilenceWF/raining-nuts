# 🌰 Dryfo Falling Nuts

Arcade catcher for the company anniversary / New Year's Eve party. Mobile-first web app (Next.js + canvas),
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

Without step 2 the app still works but scores live in a serverless instance's memory and will vanish – don't skip it on the night.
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
| Pool | **80 items** in 8 waves of 10 → 72 foods + 8 flaming coals (10 %); 4 of the foods are golden (5 %) |
| Points | proportional to value / rarity: peanut & banana chip 10 · walnut, hazelnut 15 · almond, apricot, kiwi, fruit mix 20 · brazil, cashew, fig 25 · mango 30 · pecan 35 · pistachio 40 · macadamia 50 (rarer = fewer in the pool) |
| Golden | catch it → its points, then **whole score × 1.5** (all four = ×5.06) |
| Coal | catch it → **−100 points** (never below 0), basket cracks and slows for 0.8 s. Dodge it! |
| End | game ends when the pool is empty |

### Why it's fair
* Every run draws from **the same bag**: same foods, same coals, same goldens, same point budget per wave (snake-draft) –
  only the *order* is shuffled per run (seeded RNG).
* Goldens always land in waves 2, 4, 6, 8 (a multiplier is worth more late, so the timing is not left to luck).
  Perfect-play score across 5 000 random pools: mean 4324, σ = 2.9 % (p5–p95: 4118–4529).
* Same difficulty curve, a **capped basket speed** (identical on finger, mouse and keyboard), fixed-timestep physics
  (frame-rate independent). Server rejects impossible scores.

### Leaderboard
Nickname is the identity (case-insensitive). A new score only **replaces** the old one if it is **higher**; the
selfie/nickname spelling follows the latest run. Top 10 shown; if you're outside it, your place is shown next to your score.

## Controls
Touch: drag anywhere · Mouse: move · Keyboard: ← → / A D · Esc: pause.

## Layout
```
src/game/   config.ts (rules) · pool.ts (fair pool) · engine.ts (game) · sprites.ts (food art) ·
            vfx.ts (sakuga-style effects) · scene.ts (night scene) · audio.ts (music+SFX) · i18n.ts
src/components/  App, Home, Profile (selfie), GameScreen, EndScreen, Leaderboard, Fireworks …
src/app/api/     score (POST) · leaderboard (GET)      src/lib/server/store.ts  Redis / in-memory
```
Rename the game: `appTitle` in `src/game/i18n.ts` and `metadata` in `src/app/layout.tsx`.

