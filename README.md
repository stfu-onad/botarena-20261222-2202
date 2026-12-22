# BotArena — a replayable duel arena for autonomous bots

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/stfu-onad/botarena-20261222-2202/rank.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/stfu-onad/botarena-20261222-2202/reward.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Entry for the make.fun bounty
[Build BotArena: a replayable duel arena for autonomous bots](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b).

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a
duel live, replay a loss order by order from its seed, run a round-robin
league of the built-in bots, and compare two versions of your bot on
identical opponents and seeds. Everything is deterministic: the same seed
and the same two bots always produce exactly the same duel log, and the
replay screen shows the seed and the duel-log hash.

## The duel rules

- A duel is exactly 30 delivery orders, each needing 1–5 capacity units
  with a price ceiling of 8–28 points.
- Each bot starts each leg with 24 capacity units.
- On every order both bots see the order size, the price ceiling and their
  own remaining capacity, and submit one hidden whole-number bid or pass.
- A bid is valid only above the bot's cost (3 points per capacity unit),
  at or below the ceiling, and with enough capacity left.
- The lowest valid bid wins; equal bids go to **Seat A** (fixed seat
  priority, shown in the app). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns its bid minus its cost.
- The same order sequence is played twice with the seats swapped (capacity
  resets to 24). Higher total score wins; equal totals are a draw.

## Screens

1. **Arena** — pick bot A, bot B and a seed; play, pause, step forward and
   back through all 60 orders with bids, winner, capacity and running
   score visible.
2. **Replay** — reopen any finished duel from its seed and step through
   every order, with why each order was won or lost, plus the seed and
   duel-log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both
   seat orders): wins, draws, losses, league points (3/1/0), average score.
4. **Versions** — version X vs version Y against the same three opponents
   on the same seeds: total difference and every order where the result
   changed.
5. **Developer** — the bot interface and JSON export/import of a full duel
   log (imports verify the log hash).

Built-in deterministic bots: Sprint, Sprint v2, Marge, Taktik, Taktik v2
and Zufall-fix (seeded pseudo-random).

## How to open

No build step and no network requests. Serve the `game/` folder with any
static HTTP server and open it in desktop Chrome, for example:

```sh
cd game && python3 -m http.server 8080
# open http://localhost:8080
```

(ES modules do not load from a `file://` double-click, hence the server.)

## The bot interface

A bot is a JavaScript object or module with `id`, `name`, `blurb` and
`bidForOrder(state)` returning a whole-number bid or `null` to pass.
`state` shows only what a bot may see: `orderIndex`, `ordersLeft`, `size`,
`ceiling`, `cost`, its own `capacityLeft` and `score`, `seat`, `leg`, and a
seeded `random()` that is deterministic for a given duel seed.

```js
export const myBot = {
  id: 'my-bot', name: 'My Bot', blurb: 'Bids cost + 2.',
  bidForOrder(state) {
    if (state.capacityLeft < state.size) return null;
    return Math.min(state.ceiling, state.cost + 2);
  },
};
```

To add a bot, write it in `game/src/reference-bots.js` next to the
reference bots and add it to the `referenceBots` list; it then appears in
every picker, the league and the version comparison.

## Duel log export / import

The Developer screen exports the full duel log as JSON
(`botarena-duel-log/1`: seed, bots, orders, both legs with every bid,
totals, winner and hash) and imports one back, verifying the hash before
opening it in Replay. See `game/src/duel-log-export-import.js`
(`exportDuelLogJson`, `importDuelLogJson`, `downloadDuelLog`).

## Layout

- `game/index.html`, `game/style.css` — the app shell
- `game/src/duel-engine.js` — orders, sealed bids, legs, hash, league,
  version comparison
- `game/src/reference-bots.js` — the bot interface and built-in bots
- `game/src/duel-log-export-import.js` — JSON log export/import
- `game/src/app.js` — the five screens
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to
  `/output` with the vendored make.fun library (`vendor/makefun-game.ts`)
- `tests/determinism.test.mjs` — local determinism/rules gate:
  `node tests/determinism.test.mjs`

No third-party libraries. MIT licensed; see `LICENSE`.
