# makefun-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/zekemonkeyking/makefun-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/zekemonkeyking/makefun-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Every protocol in the DefiLlama snapshot that **records no token**, ranked by what its token would be worth if it launched today.

- **342 pre-token protocols ranked** — the 40 on the snapshot's watchlist plus every other protocol with no token recorded, including the ones the radar judges unlikely to launch (centralised exchanges, bridges, wrapped and liquid-staking products), ranked low with the reason stated.
- **The value is a claim the snapshot can check.** Implied value = TVL × category multiple × growth × maturity × launch likelihood. The multiple is the median FDV/TVL of the tokenized protocols in the same category in this very snapshot (global median 0.1691 where a category has too few comparables). Growth is the 7-day TVL change at 40% weight, maturity is up to +16% for four years tracked with no token, and likelihood is 1.0 on the watchlist, 0.6 for other pre-token names, 0.01 for exchanges and wrapped or bridged products.
- **Top of the board:** Steakhouse Financial at about $489M implied value — $2.75B TVL, a Risk Curators protocol with no token recorded. The biggest TVL names that are not on the board's top (Bybit, Bitfinex, WBTC) are ranked low on purpose: their TVL is custodial or a wrapped form of an asset that already trades.
- **Every row carries a farm plan** — five concrete steps with gas costs and time, written from the protocol's category and chains.
- **The dashboard is static and offline** — no fonts, CDNs or APIs. Sort, search, filter by category and status, and click any row for its detail view: the full arithmetic, the status reason and its farm plan.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json
```

`main.ts` (Node 22, standard library only) reads the sealed snapshot, scores the board, writes `board.json` and `data.js` into the output directory, copies `dashboard/` and `screenshots/` there, and writes `dossier.json` with the vendored `vendor/makefun-board.ts`. Two runs on the same snapshot write identical bytes.

## What "records no token" means

A protocol on this board may still hold a token its DefiLlama record does not carry. This board never predicts whether or when a token is issued, and implied values are this radar's claim, not a price and not investment advice.

## Competition

[Build the best token launch radar — token-radar-01 on make.fun](https://make.fun/bounty/token-radar-01)

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
