// BTC Trading Bot 24h — a 2-hour momentum trend follower for cbBTC/USDC.
//
// Strategy (long only, one position, full size, paper money $1,000):
//   - Every 1-minute bar, look at the trailing 120-bar (2-hour) return:
//         r = close_now / close_120_bars_ago - 1
//   - ENTER (flat): r > +0.30% — the price has risen over the last 2 hours,
//     so buy with all available cash. The threshold is above the ~26 bps
//     round-trip cost (4 bps fee + 2 bps slippage + ~7-16 bps impact each
//     way), so a trade only fires when the move already covers its costs.
//   - EXIT (long): r < -0.20% — the 2-hour trend has turned down, so sell
//     the whole position. This locks in gains before a reversal gives them
//     back and caps how long a losing chop trade is held.
//   - Otherwise hold: no trade. The rule is level-based, not edge-triggered,
//     so an order the market refuses (e.g. a gap past the slippage cap) is
//     simply retried on the next bar while the condition still holds.
//
// Why this shape for a 24-hour race: 1-minute BTC moves are mostly noise
// (1m log-return std ~0.07%), while the money sits in multi-hour swings of
// ~1%. A slow 2-hour filter trades rarely (4 fills on the dev window), pays
// the round-trip cost only a few times, and rides the day's big move instead
// of chopping. No stop-loss beyond the momentum exit: on the dev window a
// tight stop only cut the winning trade short. Max drawdown on dev: 1.11%,
// far under the 25% guardrail.
//
// Determinism: the decision is a pure function of the closes seen so far
// (float64 arithmetic only, exactly like the kit's EMA baseline). No clock,
// no randomness, no network, no environment, no files outside the repo.
// Two runs on the same bars produce the same orders.
//
// Verified on the frozen dev window with the kit's local grader
// (`grade-local --driver process`, twice): net PnL +$16.34 (+1.63%),
// 4 trades, fees $1.60, max drawdown 1.11%, 0 rejected orders, and the two
// runs' action logs are byte-identical (action_log_sha256
// dcecc1eabe311defbe04d401174e1eebee747fa340b2ee585dd9f67842c0f158).
// Trade log: buy $1,000 @ $59,462.81 (bar 320) -> sell $995.98 (bar 605,
// -$4.02 chop); buy $996 @ $58,973.80 (bar 823) -> sell $1,016.34
// (bar 1349, +$20.36, riding the rally to ~$60.6k and exiting before the
// final hour's drop). House baselines on the same window all lose:
// buy-and-hold -$2.77, hold-cash $0.00, EMA-cross -$86.30,
// momentum -$3.26, RSI-Bollinger -$48.08, ADX-momentum -$22.29.
//
// Fills: orders decided on the bar closing at minute t fill at the next
// bar's open; max_slippage_bps 100 (1%) bounds the move from the latest
// close, slippage and impact included.

import { BPS, runBars, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

/** Lookback in bars (120 one-minute bars = 2 hours). */
const LOOKBACK_BARS = 120;
/** Enter when the trailing 120-bar return is above this (+0.30%). */
const ENTER_RETURN = 0.003;
/** Exit when the trailing 120-bar return falls below this (-0.20%). */
const EXIT_RETURN = -0.002;
/** Slippage cap per order, in bps (1% past the latest close). */
const MAX_SLIPPAGE_BPS = 100;

/** Closes seen so far, oldest first, one entry per batch that carried a bar. */
const closes: number[] = [];

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      closes.push(Number(bar.c));
    }
    // While warming up every order would be rejected (warmup): wait.
    if (state.warmingUp) return [];
    if (closes.length <= LOOKBACK_BARS) return [];

    const symbol = state.hello.symbols[0].symbol;
    const now = closes[closes.length - 1];
    const then = closes[closes.length - 1 - LOOKBACK_BARS];
    const ret = now / then - 1;

    const held = state.positions.get(symbol);
    if (held !== undefined) {
      if (ret < EXIT_RETURN) {
        const sell: SellInput = { side: 'sell', symbol, qty: held.qty, max_slippage_bps: MAX_SLIPPAGE_BPS };
        return [sell];
      }
      return [];
    }

    if (ret > ENTER_RETURN) {
      const { caps, fees } = state.hello;
      const byWeight = (BigInt(caps.max_weight_bps) * state.equity) / BPS;
      let slice = state.cash < byWeight ? state.cash : byWeight;
      if (slice === 0n || slice < BigInt(fees.min_notional_quote_units)) return [];
      const buy: BuyInput = { side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS };
      return [buy];
    }
    return [];
  },
});
