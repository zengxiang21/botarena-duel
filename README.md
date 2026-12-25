# botarena-duel

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zengxiang21/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/zengxiang21/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

BotArena: a deterministic, replayable sealed-bid duel arena for autonomous bots in a desktop browser, with no build step and no network requests.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

The sealed-bid rules: 30 delivery orders (1–5 units, ceiling 8–28 points), 24 capacity units per bot, cost 3 points per unit. On each order both bots submit a hidden integer bid or pass; valid bids are strictly above cost, at most the ceiling, and within remaining capacity. The lowest valid bid wins (tie: fixed seat A priority, then seat B; no valid bid: nobody), spending capacity and earning bid minus cost. The same sequence is played twice with seats swapped; the higher total wins.

## Screens

- **Arena**: pick seat A, seat B and a seed; play, pause, step forward and back; bids, winner, remaining capacity and running score are shown.
- **Replay**: reopen any finished duel from its seed, step order by order, see why each order was won or lost, plus the seed and short duel-log hash.
- **Leaderboard**: round-robin of five deterministic built-in bots (Sprint, Marge, Taktik, Zufall-fix, Guard) over five shared seeds, both seat orders, with wins/draws/losses, league points and average score.
- **Version comparison**: run version X and version Y (Taktik v1 / v2) against the same opponents and seeds, showing scores, log hashes and the orders where the result changed.
- **Developer**: bot interface documentation, a live custom-bot editor, and export/import of full duel-log JSON with hash verification.

## Bot interface

A bot is `{ name, bid(state, seed) }`, where `bid` returns an integer or `null` to pass. `state` is `{ size, ceiling, cost, capacity, ordersLeft, orderIndex, totalOrders, seed }`; it contains only the visible order and the bot's own capacity. `engine.js::runDuel(botA, botB, seed)` produces the complete log; `analysis.js::exportLog(log)` and `analysis.js::importLog(text)` serialize and verify it.

## Add a bot

Add an object with `name` and `bid(state, seed)` to `BUILTIN_BOTS` in `game/src/bots.js`, or type one in the Developer page and click **Load custom bot**. Return an integer in `(cost, ceiling]` to bid, or `null` to pass. Deterministic bots produce identical logs for identical seeds.

## Hand in the artifact

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into `/output` and writes `/output/dossier.json` with `vendor/makefun-game.ts`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
