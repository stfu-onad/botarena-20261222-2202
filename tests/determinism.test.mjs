// Local gate: determinism, rules fidelity, league, comparison, log I/O.
import assert from 'node:assert';
import { playDuel, ordersForSeed, roundRobinLeaderboard,
  compareBotVersions, bidProblem } from '../game/src/duel-engine.js';
import { referenceBots, botById } from '../game/src/reference-bots.js';
import { exportDuelLogJson, importDuelLogJson }
  from '../game/src/duel-log-export-import.js';

const orders = ordersForSeed('arena-7');
assert.equal(orders.length, 30);
for (const o of orders) {
  assert.ok(o.size >= 1 && o.size <= 5, 'size 1-5');
  assert.ok(o.ceiling >= 8 && o.ceiling <= 28, 'ceiling 8-28');
}
assert.deepEqual(ordersForSeed('arena-7'), orders, 'orders deterministic');

const a = playDuel(botById('taktik-v2'), botById('sprint'), 'arena-7');
const b = playDuel(botById('taktik-v2'), botById('sprint'), 'arena-7');
assert.deepEqual(a, b, 'same seed + bots = same log');
assert.equal(a.hash, b.hash);
assert.notEqual(playDuel(botById('taktik-v2'), botById('sprint'), 'arena-8').hash, a.hash);

for (const leg of a.legs) {
  assert.equal(leg.rounds.length, 30);
  let capA = 24, capB = 24, scoreA = 0, scoreB = 0;
  for (const r of leg.rounds) {
    assert.equal(r.cost, 3 * r.size);
    for (const [side, cap] of [[r.seatA, capA], [r.seatB, capB]]) {
      assert.equal(side.problem, bidProblem(side.bid,
        { size: r.size, ceiling: r.ceiling }, cap));
    }
    if (r.winnerSeat === 'A') { capA -= r.size; scoreA += r.profit; }
    if (r.winnerSeat === 'B') { capB -= r.size; scoreB += r.profit; }
    if (r.winnerSeat) assert.equal(r.profit,
      (r.winnerSeat === 'A' ? r.seatA.bid : r.seatB.bid) - r.cost);
    assert.deepEqual(r.capacityAfter, { A: capA, B: capB });
    assert.deepEqual(r.scoreAfter, { A: scoreA, B: scoreB });
    assert.ok(capA >= 0 && capB >= 0);
  }
}
assert.equal(a.legs[0].seatA, 'taktik-v2');
assert.equal(a.legs[1].seatA, 'sprint', 'seats swapped in leg 2');
assert.equal(a.totals['taktik-v2'], a.legs[0].scoreA + a.legs[1].scoreB);

const league = roundRobinLeaderboard(referenceBots, 'league-3');
assert.equal(league.rows.length, referenceBots.length);
assert.equal(league.matches.length, 30, '15 pairs x both seat orders');
for (const row of league.rows) {
  assert.equal(row.played, 10);
  assert.equal(row.wins + row.draws + row.losses, 10);
  assert.equal(row.leaguePoints, row.wins * 3 + row.draws);
}
assert.deepEqual(roundRobinLeaderboard(referenceBots, 'league-3').rows, league.rows);

const cmp = compareBotVersions(botById('taktik'), botById('taktik-v2'),
  [botById('sprint'), botById('marge'), botById('zufall-fix')],
  ['compare-5-1', 'compare-5-2', 'compare-5-3']);
assert.equal(cmp.runs.length, 3);
assert.equal(cmp.difference, cmp.totalY - cmp.totalX);
assert.ok(cmp.changedOrders.length > 0, 'changed orders listed');

const roundTrip = importDuelLogJson(exportDuelLogJson(a));
assert.ok(roundTrip.ok && roundTrip.log.hash === a.hash, 'log export/import');
const tampered = exportDuelLogJson(a).replace('"arena-7"', '"arena-9"');
assert.equal(importDuelLogJson(tampered).ok, false, 'tampered log rejected');

console.log('determinism+rules OK hash=' + a.hash +
  ' totals=' + JSON.stringify(a.totals) +
  ' league leader=' + league.rows[0].name + ' ' + league.rows[0].leaguePoints + 'pts' +
  ' version diff=' + cmp.difference + ' changed=' + cmp.changedOrders.length);
