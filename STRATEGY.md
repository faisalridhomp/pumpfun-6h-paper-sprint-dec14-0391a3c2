# Strategy

## Why this shape

Most pump.fun launches die in slots. The only repeatable signal in the
dev window is a crowd arriving immediately: many distinct wallets buying
in the first slots, net inflow large relative to the curve, and a creator
who has not started selling. A single threshold either misses the
20-distinct-coin guardrail on a quiet 6 hours or spends real size on
mediocre launches, so the bot runs two sleeves over the same filter:
sharp (flow >= 15 SOL, full ticket) and breadth (flow >= 5 SOL, 0.02 SOL,
max two concurrent).

Size is depth-capped by the harness (1% of real reserve per batch), so
the 0.3 SOL sharp target usually realises near 0.05 SOL. That cap is why
hunting runners with pyramid adds does not pay here: adds on the way up
were swept on this dataset in earlier sprints and lost money every time,
as did dip entries. Banking +8% often beats holding for a graduation
that pays the same capped ticket.

## Rules

Entry (age 0–3 slots): >= 6 distinct non-creator buyers, sells <= buys,
no creator sell yet, creator launch-slot buy <= 2.5 SOL, real reserve
0.3–30 SOL, net flow >= 15 SOL (sharp) or >= 5 SOL (breadth).
Ticket = min(target, 97% of the order cap), never below 0.01 SOL.
Retry only completes an unfilled attempt, only to age 8, and dies if the
creator sells meanwhile. One filled shot per coin, max 5 open.

Exit: estimated net value (curve value less 125 bps sell fees and the tx
fee) at +8% of cost, at −15% of cost, 10 slots after the fill slot, or
when the creator's latest sell is at/after the fill slot.

## Evidence (dev window, grade-local, driver process)

- Net PnL +0.419050278 SOL, return 4.19%, 139 trips, 139 coins,
  win rate 44.6%, max drawdown 1.37%, 278 fills, 0 rejected, 3 failed.
- At 2x fees: +0.200 SOL. L1 regrade reproduced byte-for-byte.
- Variant checks: gross-value TP trigger +0.4186 (kept net trigger);
  removing the cash buffer identical on dev (kept buffer for the final
  window, where exits must never be cash-blocked).
- Concentration: top 3 coins are 41% of gains; net without the top coin
  is still +0.083 SOL.

## Caveats

The final window is fresh data. The edge is small and the dev score
leans on this window's coins; a quiet or hostile 6 hours can lose money.
What the bot guarantees is survival: 1.4% drawdown, guardrail cleared
with ~7x margin, positive at double fees, and no position can get stuck
(the harness force-closes completed curves; every trip here closed).
