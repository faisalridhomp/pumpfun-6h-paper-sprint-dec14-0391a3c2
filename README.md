# Early-Crowd Scalp — Pump.fun 6H Paper Sprint (Dec 14)

[![make.fun · u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)
[![rank](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/faisalridhomp/pumpfun-6h-paper-sprint-dec14-0391a3c2/rank.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)
[![reward](https://make.fun/badge/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2/faisalridhomp/pumpfun-6h-paper-sprint-dec14-0391a3c2/reward.svg)](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2)

Entry for the [make.fun bounty](https://make.fun/bounty/u-bryanphan-pump-fun-6h-paper-sprint-dec-14-0391a3c2).

Deterministic paper-trading bot for make.fun's `pumpfun-replay` template
(`pumpfun-forward-6h`, ranked by net PnL). Paper money only.

Two sleeves share one launch filter (age 0–3 slots, at least 6 distinct
non-creator buyers, sells no more than buys, creator has not sold, creator
launch buy at most 2.5 SOL, real reserve 0.3–30 SOL):

- **Sharp**: net inflow at least 15 SOL, ticket target 0.3 SOL capped at
  97% of the 1%-of-reserve order cap.
- **Breadth**: net inflow at least 5 SOL, 0.02 SOL ticket, at most two
  concurrent — guardrail insurance on a quiet final window.

Exits are mechanical: +12% take-profit, −15% stop, 10-slot time stop from
the fill slot, or the creator selling after entry. One shot per coin; a
failed/rejected buy may retry while the launch is at most 8 slots old.
Minimum ticket 0.01 SOL (the guardrail round-trip bar), at most 5 open
positions, 0.02 SOL cash buffer so exits can always pay fees.

Dev-window grade-local: **+0.426 SOL**, 139 round trips / 139 coins,
win rate 44.6%, max drawdown 1.37%, 0 rejected, +0.200 SOL at 2x fees,
L1 regrade reproduced. Final scoring is a fresh 6-hour window, so the
dev number is evidence of an edge, not a promise.

See `STRATEGY.md` for the full design and honest caveats.
