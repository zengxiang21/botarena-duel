// Deterministic sealed-bid delivery-order duel engine.
// Both seats see the same 30 orders, played twice with seats swapped; 24 capacity units each.
// A bid must be a whole integer strictly above cost (3 * size), at most ceiling, and within capacity.
// Lowest valid bid wins; a fixed tie rule (seat A, then seat B, then nobody) breaks equal bids.
// An order with no valid bid goes to nobody.

export const ORDER_COUNT = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_A = 0;
export const SEAT_B = 1;

/** Mulberry32: a small, stable 32-bit PRNG used for every order sequence and seeded bot. */
export function createRandom(seed) {
  let state = (Number(seed) >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 30 delivery orders: size 1..5, ceiling 8..28, and a safe ceiling >= cost + 2. */
export function generateOrders(seed) {
  const next = createRandom(seed);
  const orders = [];
  for (let index = 0; index < ORDER_COUNT; index += 1) {
    const size = 1 + Math.floor(next() * 5);
    const cost = COST_PER_UNIT * size;
    const ceiling = Math.max(cost + 2, 8 + Math.floor(next() * 21));
    orders.push({ index, size, ceiling, cost });
  }
  return orders;
}

/** The lowest integer bid strictly above cost, or null when ceiling leaves no room. */
export function minimumValidBid(order) {
  const bid = order.cost + 1;
  return bid <= order.ceiling ? bid : null;
}

/** Reject a bid that is not null/pass and not a valid whole integer in (cost, ceiling]. */
export function validateBid(order, bid, capacity) {
  if (bid === null || bid === undefined) return null;
  if (typeof bid !== 'number' || !Number.isInteger(bid)) return null;
  if (bid <= order.cost || bid > order.ceiling) return null;
  if (order.size > capacity) return null;
  return bid;
}

/**
 * Resolve one order under the sealed-bid rule: lower valid bid wins; equal bids go to seat A,
 * then seat B, then nobody (fixed seat priority, shown in the UI).
 */
export function resolveOrder(order, rawBidA, rawBidB, capacityA, capacityB) {
  const bidA = validateBid(order, rawBidA, capacityA);
  const bidB = validateBid(order, rawBidB, capacityB);
  let winner = null;
  let bid = null;
  let reason = 'no valid bid';
  if (bidA !== null && bidB !== null) {
    if (bidA < bidB) { winner = SEAT_A; bid = bidA; reason = 'lower bid'; }
    else if (bidB < bidA) { winner = SEAT_B; bid = bidB; reason = 'lower bid'; }
    else { winner = SEAT_A; bid = bidA; reason = 'tie: seat A priority'; }
  } else if (bidA !== null) {
    winner = SEAT_A; bid = bidA; reason = 'seat B passed or invalid';
  } else if (bidB !== null) {
    winner = SEAT_B; bid = bidB; reason = 'seat A passed or invalid';
  }
  return {
    index: order.index,
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    bidA,
    bidB,
    rawBidA: rawBidA ?? null,
    rawBidB: rawBidB ?? null,
    winner,
    bid,
    profit: bid === null ? 0 : bid - order.cost,
    reason,
    capacityA: capacityA - (winner === SEAT_A ? order.size : 0),
    capacityB: capacityB - (winner === SEAT_B ? order.size : 0),
  };
}

/** One seat's hidden view of the order; a bot never sees the opponent's bid or capacity. */
export function visibleState(order, capacity, orderIndex, total) {
  return {
    size: order.size,
    ceiling: order.ceiling,
    cost: order.cost,
    capacity,
    ordersLeft: total - orderIndex,
    orderIndex,
    totalOrders: total,
    seed: order.seed ?? null,
  };
}

/** Run both playing orders (A/B then B/A) on the same order sequence and return a full log. */
export function runDuel(botA, botB, seed) {
  const orders = generateOrders(seed);
  const legs = [];
  for (let seatSwap = 0; seatSwap < 2; seatSwap += 1) {
    const left = seatSwap === 0 ? botA : botB;
    const right = seatSwap === 0 ? botB : botA;
    let capacityLeft = START_CAPACITY;
    let capacityRight = START_CAPACITY;
    let scoreLeft = 0;
    let scoreRight = 0;
    const steps = [];
    for (let index = 0; index < orders.length; index += 1) {
      const order = orders[index];
      const bidLeft = callBot(left, visibleState(order, capacityLeft, index, orders.length), seed);
      const bidRight = callBot(right, visibleState(order, capacityRight, index, orders.length), seed);
      const rawA = seatSwap === 0 ? bidLeft : bidRight;
      const rawB = seatSwap === 0 ? bidRight : bidLeft;
      const step = resolveOrder(order, rawA, rawB, capacityLeft, capacityRight);
      if (step.winner === SEAT_A) scoreLeft += step.profit;
      if (step.winner === SEAT_B) scoreRight += step.profit;
      step.scoreA = seatSwap === 0 ? scoreLeft : scoreRight;
      step.scoreB = seatSwap === 0 ? scoreRight : scoreLeft;
      step.scoreLeft = scoreLeft;
      step.scoreRight = scoreRight;
      capacityLeft = step.capacityA;
      capacityRight = step.capacityB;
      steps.push(step);
    }
    legs.push({
      seatSwap,
      seatLabel: seatSwap === 0 ? 'A vs B' : 'B vs A',
      leftName: left.name,
      rightName: right.name,
      initialScoreA: seatSwap === 0 ? 0 : 0,
      steps,
      scoreA: seatSwap === 0 ? scoreLeft : scoreRight,
      scoreB: seatSwap === 0 ? scoreRight : scoreLeft,
    });
  }
  const scoreA = legs[0].scoreA + legs[1].scoreB;
  const scoreB = legs[0].scoreB + legs[1].scoreA;
  const log = {
    format: 'botarena-duel/v1',
    seed: Number(seed) >>> 0,
    botA: botA.name,
    botB: botB.name,
    tieRule: 'equal bids: seat A first, then seat B; no valid bid: nobody',
    capacity: START_CAPACITY,
    costPerUnit: COST_PER_UNIT,
    legs,
    totals: { A: scoreA, B: scoreB },
    outcome: scoreA > scoreB ? 'A' : scoreB > scoreA ? 'B' : 'draw',
  };
  log.hash = shortHash(log);
  return log;
}

/** Call a bot safely; a bot that throws or returns nonsense simply passes. */
export function callBot(bot, state, seed) {
  try {
    const bid = typeof bot.bid === 'function' ? bot.bid(state, seed) : null;
    return validateBid({ cost: state.cost, ceiling: state.ceiling }, bid, state.capacity);
  } catch {
    return null;
  }
}

/** FNV-1a over a stable JSON projection of the duel, rendered as 8 lowercase hex digits. */
export function shortHash(value) {
  const text = JSON.stringify(value, (key, item) => (key === 'hash' ? undefined : item));
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
