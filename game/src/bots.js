// Built-in deterministic bot strategies plus a version registry for version comparison.
// A bot is { name, bid(state, seed) } where bid returns an integer, or null to pass.
import { COST_PER_UNIT, minimumValidBid, createRandom } from './engine.js';

/** Sprint: bids the legal minimum to win volume whenever capacity allows. */
export function sprintBid(state) {
  const floor = minimumValidBid(state);
  if (floor === null || state.size > state.capacity) return null;
  return floor;
}

/** Marge: bids for a profit margin, passing when the ceiling cannot pay enough. */
export function margeBid(state) {
  const floor = minimumValidBid(state);
  if (floor === null || state.size > state.capacity) return null;
  const target = state.cost + Math.max(3, Math.round((state.ceiling - state.cost) * 0.45));
  return Math.min(state.ceiling, Math.max(floor, target));
}

/** Taktik: adapts to capacity pressure, orders left and the price ceiling. */
export function taktikBid(state, seed) {
  const floor = minimumValidBid(state);
  if (floor === null || state.size > state.capacity) return null;
  const headroom = state.ceiling - state.cost;
  const pressure = state.capacity / (4 * Math.max(1, state.ordersLeft));
  const late = state.ordersLeft <= 5 ? 1 : 0;
  const jitter = ((seed ^ (state.orderIndex * 2654435761)) >>> 16) % 3;
  const margin = Math.round(headroom * (0.12 + 0.18 * Math.min(1, pressure)) + late * 2 + jitter);
  return Math.min(state.ceiling, floor + Math.max(0, margin));
}

/** Zufall-fix: seeded pseudo-random legal bid, reproducible from the duel seed. */
export function zufallFixBid(state, seed) {
  const floor = minimumValidBid(state);
  if (floor === null || state.size > state.capacity) return null;
  const next = createRandom((seed ^ 0x9e3779b9 ^ Math.imul(state.orderIndex + 1, 0x85ebca6b)) >>> 0);
  const span = state.ceiling - floor;
  return floor + Math.floor(next() * (span + 1));
}

/** Guard: saves capacity for large orders and bids sharply on small high-ceiling orders. */
export function guardBid(state) {
  const floor = minimumValidBid(state);
  if (floor === null || state.size > state.capacity) return null;
  const remainingNeed = Math.max(0, state.ordersLeft - 1) * 2;
  if (state.capacity - state.size < remainingNeed && state.size >= 4) return null;
  const density = (state.ceiling - state.cost) / state.size;
  if (density < 1.6) return null;
  return Math.min(state.ceiling, floor + Math.max(0, Math.round(density)));
}

export const BUILTIN_BOTS = [
  { name: 'Sprint', bid: sprintBid, summary: 'Minimum legal bid for volume' },
  { name: 'Marge', bid: margeBid, summary: 'Bids for a 45% share of headroom' },
  { name: 'Taktik', bid: taktikBid, summary: 'Adapts margin to capacity and orders left' },
  { name: 'Zufall-fix', bid: zufallFixBid, summary: 'Seeded pseudo-random legal bid' },
  { name: 'Guard', bid: guardBid, summary: 'Conserves capacity and screens by profit density' },
];

/** Two named versions of the same strategy family, used by the version-comparison screen. */
export const VERSION_BOTS = [
  { name: 'Taktik v1', bid: (state, seed) => {
    const floor = minimumValidBid(state);
    if (floor === null || state.size > state.capacity) return null;
    return Math.min(state.ceiling, floor + Math.round((state.ceiling - state.cost) * 0.2));
  } },
  { name: 'Taktik v2', bid: taktikBid },
];

export function botByName(name, extra = []) {
  return [...BUILTIN_BOTS, ...VERSION_BOTS, ...extra].find((bot) => bot.name === name) ?? null;
}

export function costOf(size) {
  return COST_PER_UNIT * size;
}
