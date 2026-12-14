// Early-crowd scalp for the pump.fun 6h paper replay.
//
// Two sleeves share one entry filter, because a single rule either starves
// the 20-coin guardrail on a quiet window or over-trades weak launches:
//   sharp   - net inflow >= 15 SOL in the first slots, full-size ticket
//   breadth - net inflow >= 5 SOL, small ticket, at most two at a time
// Both need a real crowd (>= 6 distinct non-creator buyers), a creator who
// put some skin in at launch but did not dump, and no sell pressure yet.
// Exits are mechanical: +12% take-profit, -15% stop, 10-slot time stop from
// the fill slot, or the creator selling after we are in. No adds, no
// trailing, no averaging down - sweeps on the dev window showed every
// pyramid/dip variant losing money, so this bot banks small edges often
// instead of hunting one runner with size it cannot actually deploy
// (the 1%-of-reserve order cap keeps realised tickets near 0.05 SOL).

import type { Batch, BotState, OrderInput } from './vendor/makefun-bot.ts';

const SOL = 1_000_000_000n;
const MIN_TICKET = SOL / 100n; // 0.01 SOL guardrail round-trip bar
const SHARP_TARGET = (SOL * 3n) / 10n; // 0.3 SOL, depth cap usually binds first
const BREADTH_TICKET = SOL / 50n; // 0.02 SOL
const CASH_BUFFER = SOL / 50n; // keep 0.02 SOL so exits can always pay fees
const MAX_AGE = 3; // signal only in creation slot + next three
const RETRY_AGE = 8; // a failed/rejected fill may retry this long
const HOLD_SLOTS = 10;
const TP_BPS = 11_200n; // +12% on cost, net of estimated sell fees (sweep peak)
const SL_BPS = 8_500n; // -15% on cost
const SELL_FEE_BPS = 125n; // 95 protocol + 30 creator, fallback rates

interface Launch {
  born: number;
  creator: string;
  creatorLaunchBuy: bigint;
  creatorSoldAt: number; // latest creator sell slot, -1 = never
  crowd: Set<string>;
  buys: number;
  sells: number;
  netFlow: bigint;
}

interface Attempt {
  sleeve: 'sharp' | 'breadth';
  filledAt: number; // -1 until a buy fill lands
}

export class EarlyCrowdScalp {
  #launches = new Map<string, Launch>();
  #attempts = new Map<string, Attempt>();
  #sellPending = new Set<string>();

  onBatch(state: BotState, batch: Batch): OrderInput[] {
    this.#absorb(batch);
    const orders: OrderInput[] = [];
    this.#exits(state, batch.slot, orders);
    this.#entries(state, batch.slot, orders);
    return orders.slice(0, state.hello.caps.max_orders_per_batch);
  }

  #absorb(batch: Batch): void {
    for (const f of batch.fills) {
      if (f.side === 'sell') this.#sellPending.delete(f.mint);
      const a = this.#attempts.get(f.mint);
      if (a && f.side === 'buy' && f.status === 'filled') a.filledAt = f.slot;
    }
    for (const e of batch.events) {
      if (e.event === 'CreateEvent') {
        if (!this.#launches.has(e.mint)) {
          this.#launches.set(e.mint, {
            born: e.slot,
            creator: e.creator,
            creatorLaunchBuy: 0n,
            creatorSoldAt: -1,
            crowd: new Set(),
            buys: 0,
            sells: 0,
            netFlow: 0n,
          });
        }
        continue;
      }
      if (e.event !== 'TradeEvent') continue;
      const l = this.#launches.get(e.mint);
      if (!l) continue; // first seen mid-life: no launch context, no trade
      const amount = BigInt(e.sol_amount);
      if (e.is_buy) {
        l.buys += 1;
        l.netFlow += amount;
        if (e.user === l.creator) {
          if (e.slot === l.born) l.creatorLaunchBuy += amount;
        } else {
          l.crowd.add(e.user);
        }
      } else {
        l.sells += 1;
        l.netFlow -= amount;
        if (e.user === l.creator && e.slot > l.creatorSoldAt) {
          l.creatorSoldAt = e.slot;
        }
      }
    }
    // Forget stale launches we never touched; held/attempted ones stay so
    // creator-sell exits and retries keep their context.
    for (const [mint, l] of this.#launches) {
      if (batch.slot - l.born > 40 && !this.#attempts.has(mint)) {
        this.#launches.delete(mint);
      }
    }
  }

  #exits(state: BotState, slot: number, orders: OrderInput[]): void {
    const txFee = state.txFeeLamports();
    for (const [mint, holding] of state.positions) {
      if (this.#sellPending.has(mint)) continue;
      const curve = state.curves.get(mint);
      if (!curve || curve.complete || curve.virtual_token_reserves === 0n) continue;
      const gross =
        (holding.token_amount * curve.virtual_quote_reserves) /
        curve.virtual_token_reserves;
      const net = (gross * (10_000n - SELL_FEE_BPS)) / 10_000n - txFee;
      const cost = holding.cost_lamports;
      const attempt = this.#attempts.get(mint);
      const filledAt = attempt ? attempt.filledAt : -1;
      const launch = this.#launches.get(mint);
      const creatorDumped =
        launch !== undefined && filledAt >= 0 && launch.creatorSoldAt >= filledAt;
      const timedOut = filledAt >= 0 && slot - filledAt >= HOLD_SLOTS;
      const takeProfit = net * 10_000n >= cost * TP_BPS;
      const stopLoss = net * 10_000n <= cost * SL_BPS;
      if (creatorDumped || timedOut || takeProfit || stopLoss) {
        orders.push({
          side: 'sell',
          mint,
          token_amount: holding.token_amount,
          max_slippage_bps: 10_000,
        });
        this.#sellPending.add(mint);
      }
    }
  }

  #entries(state: BotState, slot: number, orders: OrderInput[]): void {
    const maxOpen = state.hello.caps.max_open_positions;
    let committed = state.committedPositionCount();
    if (committed >= maxOpen) return;
    let breadthOpen = 0;
    for (const [mint, a] of this.#attempts) {
      if (a.sleeve !== 'breadth') continue;
      const pending = [...state.pending.values()].some(
        (p) => p.order.side === 'buy' && p.order.mint === mint,
      );
      if (state.positions.has(mint) || pending) breadthOpen += 1;
    }
    let free = state.freeCashLamports() - CASH_BUFFER;
    const txFee = state.txFeeLamports();

    interface Candidate {
      mint: string;
      sleeve: 'sharp' | 'breadth';
      flow: bigint;
    }
    const candidates: Candidate[] = [];
    for (const [mint, l] of this.#launches) {
      const age = slot - l.born;
      const prior = this.#attempts.get(mint);
      if (prior) {
        // Only a retry of an unfilled attempt may re-enter, and only while
        // the launch is still young; a filled coin is one shot, ever.
        if (prior.filledAt >= 0 || age > RETRY_AGE) continue;
        if (state.positions.has(mint)) continue;
        const retryCurve = state.curves.get(mint);
        if (!retryCurve || retryCurve.complete) continue;
        if (l.creatorSoldAt >= 0) continue; // dev dumped: retry is dead
        candidates.push({ mint, sleeve: prior.sleeve, flow: l.netFlow });
        continue;
      }
      if (age < 0 || age > MAX_AGE) continue;
      if (l.crowd.size < 6 || l.sells > l.buys) continue;
      if (l.creatorSoldAt >= 0) continue;
      if (l.creatorLaunchBuy > (SOL * 5n) / 2n) continue; // > 2.5 SOL dev buy
      const curve = state.curves.get(mint);
      if (!curve || curve.complete) continue;
      const reserve = curve.real_quote_reserves;
      if (reserve < (SOL * 3n) / 10n || reserve > SOL * 30n) continue;
      if (l.netFlow >= SOL * 15n) {
        candidates.push({ mint, sleeve: 'sharp', flow: l.netFlow });
      } else if (l.netFlow >= SOL * 5n) {
        candidates.push({ mint, sleeve: 'breadth', flow: l.netFlow });
      }
    }
    candidates.sort((a, b) =>
      a.flow === b.flow ? (a.mint < b.mint ? -1 : 1) : a.flow > b.flow ? -1 : 1,
    );

    for (const c of candidates) {
      if (committed >= maxOpen) break;
      if (orders.length >= state.hello.caps.max_orders_per_batch) break;
      const alreadyPending = [...state.pending.values()].some(
        (p) => p.order.side === 'buy' && p.order.mint === c.mint,
      );
      if (alreadyPending) continue;
      if (c.sleeve === 'breadth' && breadthOpen >= 2 && !this.#attempts.has(c.mint)) {
        continue;
      }
      const cap = (state.maxBuyLamports(c.mint) * 97n) / 100n;
      const target = c.sleeve === 'sharp' ? SHARP_TARGET : BREADTH_TICKET;
      const ticket = target < cap ? target : cap;
      if (ticket < MIN_TICKET) continue;
      if (ticket + txFee > free) continue;
      orders.push({
        side: 'buy',
        mint: c.mint,
        quote_lamports: ticket,
        max_slippage_bps: 10_000,
      });
      if (!this.#attempts.has(c.mint)) {
        this.#attempts.set(c.mint, { sleeve: c.sleeve, filledAt: -1 });
        if (c.sleeve === 'breadth') breadthOpen += 1;
      }
      committed += 1;
      free -= ticket + txFee;
    }
  }
}
