// JSON export and import of a full duel log, with hash verification so an
// imported replay can be trusted to be the duel that was exported.
import { duelLogHash, ORDERS_PER_DUEL } from './duel-engine.js';

export function exportDuelLogJson(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJson(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch (err) {
    return { ok: false, error: 'That is not valid JSON.' };
  }
  if (!log || log.format !== 'botarena-duel-log/1') {
    return { ok: false, error: 'Missing format "botarena-duel-log/1".' };
  }
  if (!Array.isArray(log.orders) || log.orders.length !== ORDERS_PER_DUEL) {
    return { ok: false, error: 'A duel log holds exactly 30 orders.' };
  }
  if (!Array.isArray(log.legs) || log.legs.length !== 2 ||
      log.legs.some((leg) => !Array.isArray(leg.rounds) ||
        leg.rounds.length !== ORDERS_PER_DUEL)) {
    return { ok: false, error: 'A duel log holds two legs of 30 rounds.' };
  }
  if (typeof log.seed !== 'string' || !log.botX || !log.botY || !log.totals) {
    return { ok: false, error: 'Seed, bots or totals are missing.' };
  }
  const expected = duelLogHash(log);
  if (log.hash !== expected) {
    return { ok: false, error: 'Hash mismatch: log says ' + log.hash +
      ', contents hash to ' + expected + '.' };
  }
  return { ok: true, log };
}

export function downloadDuelLog(log) {
  const blob = new Blob([exportDuelLogJson(log)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'botarena-duel-' + log.seed + '-' + log.hash.slice(0, 8) + '.json';
  a.click();
  URL.revokeObjectURL(url);
}
