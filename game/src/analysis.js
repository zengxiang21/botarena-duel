// Round-robin leaderboard and version-comparison analytics over the real duel engine.
import { BUILTIN_BOTS, VERSION_BOTS } from './bots.js';
import { runDuel, shortHash } from './engine.js';

export const LEAGUE_SEEDS = [101, 202, 303, 404, 505];
export const COMPARE_SEEDS = [101, 202, 303];

/** Play every built-in bot pair on both seat orders over shared seeds. */
export function computeLeaderboard(bots = BUILTIN_BOTS, seeds = LEAGUE_SEEDS) {
  const rows = bots.map((bot) => ({
    name: bot.name, wins: 0, draws: 0, losses: 0, points: 0,
    scoreFor: 0, scoreAgainst: 0, duels: 0,
  }));
  const index = new Map(rows.map((row, i) => [row.name, i]));
  for (let i = 0; i < bots.length; i += 1) {
    for (let j = i + 1; j < bots.length; j += 1) {
      for (const seed of seeds) {
        const log = runDuel(bots[i], bots[j], seed);
        const a = index.get(bots[i].name);
        const b = index.get(bots[j].name);
        const sa = log.totals.A;
        const sb = log.totals.B;
        rows[a].scoreFor += sa; rows[a].scoreAgainst += sb;
        rows[b].scoreFor += sb; rows[b].scoreAgainst += sa;
        rows[a].duels += 1; rows[b].duels += 1;
        if (log.outcome === 'A') { rows[a].wins += 1; rows[a].points += 3; rows[b].losses += 1; }
        else if (log.outcome === 'B') { rows[b].wins += 1; rows[b].points += 3; rows[a].losses += 1; }
        else { rows[a].draws += 1; rows[b].draws += 1; rows[a].points += 1; rows[b].points += 1; }
      }
    }
  }
  for (const row of rows) row.avgScore = row.duels === 0 ? 0 : row.scoreFor / row.duels;
  rows.sort((a, b) => b.points - a.points || b.avgScore - a.avgScore || a.name.localeCompare(b.name));
  return rows;
}

/**
 * Compare version X against version Y against the same opponents on the same seeds.
 * The order of X and Y is kept fixed so a changed order is attributed to the version swap.
 */
export function compareVersions(versionX, versionY, opponents, seeds = COMPARE_SEEDS) {
  const runs = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      const delta = logY.totals.A - logX.totals.A;
      runs.push({
        opponent: opponent.name, seed,
        xScore: logX.totals.A, yScore: logY.totals.A, delta,
        xHash: logX.hash, yHash: logY.hash,
      });
      for (let leg = 0; leg < 2; leg += 1) {
        const stepsX = logX.legs[leg].steps;
        const stepsY = logY.legs[leg].steps;
        for (let i = 0; i < stepsX.length; i += 1) {
          const sx = stepsX[i];
          const sy = stepsY[i];
          if (sx.winner !== sy.winner || sx.bidA !== sy.bidA || sx.bidB !== sy.bidB) {
            changedOrders.push({
              opponent: opponent.name, seed, leg, order: i + 1,
              size: sx.size, ceiling: sx.ceiling,
              xBidA: sx.bidA, yBidA: sy.bidA,
              xWinner: sx.winner, yWinner: sy.winner,
              xBid: sx.bid, yBid: sy.bid,
            });
          }
        }
      }
    }
  }
  const sumDelta = runs.reduce((sum, run) => sum + run.delta, 0);
  return {
    versionX: versionX.name, versionY: versionY.name,
    opponents: opponents.map((o) => o.name), seeds,
    runs, changedOrders, sumDelta,
    winsY: runs.filter((r) => r.delta > 0).length,
    winsX: runs.filter((r) => r.delta < 0).length,
    draws: runs.filter((r) => r.delta === 0).length,
  };
}

/** Export/import validation for a full duel log. */
export function exportLog(log) {
  return JSON.stringify(log, null, 2);
}

export function importLog(text) {
  let log;
  try { log = JSON.parse(text); } catch { return { ok: false, error: 'not valid JSON' }; }
  if (!log || log.format !== 'botarena-duel/v1' || !Array.isArray(log.legs) || log.legs.length !== 2) {
    return { ok: false, error: 'expected a botarena-duel/v1 log with two legs' };
  }
  if (typeof log.seed !== 'number' || !log.totals || typeof log.hash !== 'string') {
    return { ok: false, error: 'seed, totals and hash are required' };
  }
  if (shortHash(log) !== log.hash) return { ok: false, error: 'log hash does not match its contents' };
  return { ok: true, log };
}
