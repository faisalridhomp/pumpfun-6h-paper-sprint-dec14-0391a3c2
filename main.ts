// Pump.fun 6H Paper Sprint (Dec 14) entry point.
// Deterministic: no clock, no randomness, no I/O beyond the bot protocol.

import { runBot } from './vendor/makefun-bot.ts';
import { EarlyCrowdScalp } from './strategy.ts';

const bot = new EarlyCrowdScalp();

await runBot({
  onBatch: (state, batch) => bot.onBatch(state, batch),
});
