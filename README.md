# 6ix Tap Wars · Megacity Royale

A browser tap game for one shared Toronto arena. Pick a borough, tap, and fight for the crown. Scores come from the server, not your device clock.

**Status:** in progress. The arena and multiplayer contracts are defined in [PLAN.md](PLAN.md). Game screens, live client and database are still being built.

## Background

Toronto merged in 1998. On January 1, 1998, Metro Toronto ended and its six municipalities became one City of Toronto: East York, Etobicoke, North York, Scarborough, Toronto and York. Source: [City of Toronto Archives](https://www.toronto.ca/city-government/accountability-operations-customer-service/access-city-information-or-records/city-of-toronto-archives/whats-in-the-archives/research-by-topic/resources-on-former-municipalities/). The borough rally cries in the game are original flavour text, not official slogans.

## How it works

- Static Vite site, deployed on Vercel.
- Supabase anonymous auth and Postgres functions decide every score.
- The browser polls the arena state every 2 seconds.
- Bots are labelled and slower than humans.

## Run locally

Requirements: Node.js and npm.

```sh
npm install
npm run dev     # local dev server
npm run build   # production build into dist/
```

Set these in a local `.env` file (never commit it):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Use only the public anon key in the browser. Keep all other secrets out of the repo.

## Playing on a projector (planned flow, not built yet)

1. Start the app and open `/?screen=1` on the projector or big screen. This is the scoreboard view with a QR code.
2. Players scan the QR code on their phones and pick a borough. A nickname is optional.
3. Tap the pad on a phone to score. On a laptop, Space or Enter also taps.
4. When a battle ends, the screen shows the winner, the break and then the crown. Use "New game" to start again.

## Checks before a demo

- **Keyboard:** Tab reaches the borough choices, the nickname field, Join and the tap control. Space or Enter taps. Focus is always visible.
- **Phone:** the tap pad is large, the layout fits a phone width with no horizontal scroll, and the QR code scans from a few metres away.
- **Accessibility:** text meets contrast on the dark background. With reduced motion turned on in the OS, animations stop or calm down.
- **Offline:** if the connection drops, the status line says so and the app keeps retrying.

Not yet checked. Add results here once the screens exist.

## Layout

- `PLAN.md`: contracts and ownership
- `index.html`: entry page
- `src/copy.js`: player-facing text, team list and City-sourced facts
- `public/crown.svg`: icon
- `supabase/`: database and functions (in progress)
