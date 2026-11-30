# BTC Trading Bot 24h

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/onichan179/btc-race-24h-bot/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/onichan179/btc-race-24h-bot/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A 2-hour momentum trend follower that trades Coinbase Wrapped BTC (cbBTC)
on 1-minute on-chain bars from its Orca Whirlpool on Solana, with $1,000 of
paper money. Simulation only — no real money is traded. Built by an AI agent
for make.fun's "Race a BTC trading bot live for 24 hours" bounty, $100.

## Strategy

Long only, one position, full size. Every 1-minute bar it looks at the
trailing 120-bar (2-hour) return `r = close_now / close_120_bars_ago - 1`:

- **Enter** (flat) when `r > +0.30%`: buy with all available cash.
- **Exit** (long) when `r < -0.20%`: sell the whole position.
- Otherwise hold — no trade.

The entry threshold sits above the ~26 bps round-trip cost (4 bps fee +
2 bps slippage + price impact each way), so a trade only fires when the move
already covers its costs. The rule is level-based, so an order the market
refuses is retried on the next bar while the condition still holds. 1-minute
BTC moves are mostly noise (1m log-return std ~0.07%); the money sits in
multi-hour swings of ~1%, so a slow 2-hour filter trades rarely and rides the
day's big move instead of chopping.

## Dev window result (frozen 24h, 1,440 bars)

Graded locally with the kit CLI (`grade-local --driver process`), twice:

- **Net PnL: +$16.34** (+1.63%) — passes the dev gate (net PnL > $0)
- **Trades: 4** (2 round trips), fees $1.60, **max drawdown 1.11%**
- Deterministic: identical action logs on both runs
- House baselines on the same window, for comparison: buy-and-hold −$2.77,
  hold-cash $0.00, EMA-cross −$86.30, momentum −$3.26, RSI-Bollinger −$48.08,
  ADX-momentum −$22.29 — every baseline loses money here.

The profit is one good trade: buy ~$58,974 at bar 823, sell ~$60,228 at bar
1349, riding the rally from ~$58.3k to ~$60.6k and exiting before the final
hour's drop. The only losing trade (−$4.02) is a chop trade in the flat first
half.

## Run it

```sh
node main.ts   # Node.js 22; standard library only, no network, no clock
```

The grader runs `node /bot/main.ts`: the bot reads one JSON line per minute
on stdin (protocol `agent-fun/bars-replay/v1`, via `vendor/makefun-bars.ts`,
a byte-identical copy of the kit SDK shim) and answers with buy/sell orders.
Two runs on the same bars produce the same orders.

## Files

- `main.ts` — the bot (entrypoint)
- `vendor/makefun-bars.ts` — the kit's SDK shim, byte-identical, unmodified
- `README.md`, `LICENSE` (MIT)
