# 6ix Tap Wars · Megacity Royale

Toronto merged in 1998. Tonight it happens every battle.

One shared arena in the browser. Pick a borough, tap, and fight for the crown. Supabase validates taps and keeps the official score and clock.

[Play on your phone](https://6ix-tap-wars.vercel.app) · [Open the live projector](https://6ix-tap-wars.vercel.app/?screen=1)

## Background

On January 1, 1998, Metro Toronto ended and its six municipalities became one City of Toronto: East York, Etobicoke, North York, Scarborough, Toronto and York. Source: [City of Toronto Archives](https://www.toronto.ca/city-government/accountability-operations-customer-service/access-city-information-or-records/city-of-toronto-archives/whats-in-the-archives/research-by-topic/resources-on-former-municipalities/). The borough rally cries in the game are original flavour text, not official slogans.

## How a game runs

- **Battle:** 30 seconds. Each borough's score comes from taps by people and bots.
- **Break:** 15 seconds. The lowest-scoring borough is merged into the highest. Its players pick a surviving borough.
- **Crown:** 30 seconds, once one borough is left. Then a new game starts.
- **Seats:** every surviving borough has five seats. Bots fill the seats people don't take. Bots are labelled and tap more slowly than people.
- **Overflow:** if your borough is full, you join another with a free seat. If every seat is taken, you spectate until the next break.
- **Leases:** a seat is held for 30 seconds without a call. After that, a bot can take it back.

## Play from the crowd

Open **Join the crowd** on your phone. Cheer for a surviving borough to light the pixel CN Tower in its colour. You can change your cheer during the round. A tie leaves the tower neutral.

While watching without a seat, pick which borough you think will fall. Picks close with ten seconds left. The break reveals how many watchers called it and your record for this game. Borough scores still come from their five seats.

## Projector and phones

1. Open `/?screen=1` on the projector. It shows the live ranking, the countdown and a QR code.
2. Players scan the QR code, optionally enter a nickname of up to 16 characters, then pick a borough. Without one, they get a generated name.
3. Players tap the pad to score. The server caps the scoring rate.

Press **P** or choose **Start 30-second bot battle** to run a standalone pitch battle. Six teams of five bots compete for 30 seconds. Press P again to replay. The projector keeps its QR pointed at the live room. Open the game once online before presenting so the pitch can reopen offline.

When a real game crowns its winner, **Hot off the press** prints a 1080 × 1350 front page with the champion, runner-up, and their final battle scores. Choose Share or Download to keep a copy.

## Run locally

Requirements: Node.js 22.12 or later, and npm.

```sh
npm install
npm run dev     # local dev server
npm run build   # production build into dist/
```

### Supabase setup (once per project)

1. Create a Supabase project.
2. In Authentication settings, turn on **anonymous sign-ins**. The browser signs each player in anonymously. Without this, joining fails.
3. Apply the SQL files in `supabase/migrations/` to a fresh database in timestamp order. They create the private arena tables and the public functions used by the game and crowd controls.
4. Create a `.env` file in the project root (it is git-ignored, so never commit it):

   ```sh
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-public-anon-key
   ```

Use only the public anon key in the browser. Never put the service-role key or any other secret in the repo or in `VITE_` variables. For a Vercel deployment, add the same two variables in the project settings before building.

## Controls

**Mouse or touch:** click or tap a borough button (or its land on the map) to join. Tap the big pad to score.

**Keyboard:**

- Tab moves through the borough buttons and the nickname field. Choosing a borough with Enter or Space joins it. The nickname is read at that moment, so type it first.
- Tab to **Change side** to pick a different borough.
- Tab to the tap pad during a battle. Press Space or Enter to tap. Holding the key does not auto-repeat.
- Focus is shown with a visible outline.

There is no separate Join button. Picking a borough joins it.

## Verification

The production site was tested with two independent Chrome sessions. A phone-sized player joined Etobicoke and scored four taps. The projector displayed the same nickname and four taps. The page fit a 390-pixel viewport, and the QR rendered. Physical phone feel and scanning distance depend on the device and room setup.

## Layout

- `PLAN.md`: the contracts between parts of the game
- `index.html`: entry page and metadata
- `src/game.js`: screen layout, rankings, controls and effects
- `src/live.js`: connection to Supabase, polling, joins and taps
- `src/map.js`: map artwork and sprites
- `src/copy.js`: player-facing text, borough list and City-sourced facts
- `src/game.css`, `src/effects.css`: styles and animations
- `public/`: icon and social card
- `supabase/migrations/`: database schema, game rules and public functions

## Map credits

Contains information licensed under the Open Government Licence – Toronto. The map draws its six territories from the City’s former municipality boundaries and water polygons. The art baker checks 84 downtown building footprints with City-reported LiDAR heights and omits ones that overlap landmarks or labels. The landmark sprites, surrounding neighbourhoods, vegetation, and roads are illustrated at game scale. [Former Municipality Boundaries](https://open.toronto.ca/dataset/former-municipality-boundaries/) · [Toronto Land and Water Area](https://gis.toronto.ca/arcgis/rest/services/cot_geospatial27/MapServer/40) · [3D Massing](https://open.toronto.ca/dataset/3d-massing/) · [Licence](https://open.toronto.ca/open-data-licence/)
