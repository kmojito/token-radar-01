# Token Radar

![Token Radar](https://make.fun/badge/token-radar-01.svg)
![Token Radar Rank](https://make.fun/badge/token-radar-01/kmojito/token-radar-01/rank.svg)
![Token Radar Reward](https://make.fun/badge/token-radar-01/kmojito/token-radar-01/reward.svg)

A launch radar for pre-token protocols: the watchlist ranked by implied value, plus an early radar
that finds pre-token protocols below the watchlist floor before they surface.

> **Referral:** use code `v979brdv` when you sign up on make.fun.

## What it is

The radar reads a sealed DefiLlama protocol snapshot (758 protocols, 40 on the watchlist, as of
2026-11-14) and scores every pre-token protocol by one model derived from the snapshot's own
figures:

```
implied = round( tvl_usd x 0.25 x (1 + clamp(change_7d, -50, 150) / 100 x 0.8)
                 x (0.5 + min(age_days, 1095) / 1095 x 0.5) )
```

- **TVL** sets the order of magnitude: a protocol's locked value is the closest thing to a
  market value it has before a token exists.
- **Seven-day growth** is the momentum signal: a protocol compounding week over week is on a
  steeper path to a token than a flat one. The clamp runs from -50% to +150%.
- **Age with no token** is the time since the protocol was first listed: a longer record means
  more users, more fees and more pent-up distribution, capped at three years. An unlisted age
  uses 365 days.

No protocol name is special-cased: the same function scores every row.

## What it shows

- **The watchlist** (40 protocols, every one with at least $50M of TVL and no token on record)
  is the floor: every watchlist slug appears on the board.
- **The early radar** adds every rankable pre-token protocol below the floor, by TVL — 186 in
  this snapshot — so the board covers 226 rows.
- **Live-token protocols** are set aside, not mixed in: they already trade, so their market cap
  is a fact, not a model. The dashboard shows the 24 largest by market cap in a separate view.

The dashboard is a static page (no framework, no network): a sortable, filterable board, a
detail view per protocol with the model's own inputs and a farm plan, and a live-token view.
The page recomputes every row's implied value and regenerates its farm plan from the same
figures `main.ts` uses, so the page's code and the board's data are visibly the same arithmetic.

## Farm plans

Every board row carries a seven-step farm plan with a cost and a time for each step: a fresh
wallet, the position to open, a second action that proves the wallet is a user, a weekly
qualifying action, a hold, a claim check, and a farm log. The plan is derived from the
protocol's own record — its category picks the two actions, its chains pick where they happen,
its TVL sets the capital ($50–$250), and its age sets the hold (30–60 days).

## Run it

Node 22.18+ and the standard library only; no dependencies to install.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
```

That writes `board.json`, `data.js`, `dashboard/`, `screenshots/` and `dossier.json` into `out/`.
Open `out/dashboard/index.html` in a browser to see the radar.

## Layout

- `main.ts` — reads the snapshot, scores the board, writes the output, prints the top 10.
- `lib/model.ts` — the radar-2 model, the board builder, the farm-plan derivation.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`.
- `screenshots/` — the three submission screenshots: the board, a protocol detail, a filtered view.
- `vendor/makefun-board.ts` — the vendored make.fun dossier builder.

## Disclaimer

Implied value is this radar's own claim from the snapshot, never a price and never a
prediction that a token is issued. A protocol that records no token may still have one.
Farm steps are a plan, not advice: check the protocol's own page before you move funds.
