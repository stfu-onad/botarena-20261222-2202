// BotArena app: Arena (live duel), Replay, Leaderboard, Version
// comparison and Developer screens, all driven by the real duel engine.
import { playDuel, roundRobinLeaderboard, compareBotVersions,
  START_CAPACITY } from './duel-engine.js';
import { referenceBots, botById } from './reference-bots.js';
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog }
  from './duel-log-export-import.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"]/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: shot || 'arena',
  arena: { botX: 'taktik-v2', botY: 'sprint', seed: 'arena-7', step: 0, playing: false, timer: null },
  replay: { botX: 'taktik-v2', botY: 'marge', seed: 'arena-7', step: 41, imported: null },
  leagueSeed: 'league-3',
  versions: { x: 'taktik-v2', y: 'taktik', seed: 'compare-5' },
};
if (shot === 'arena') state.arena.step = 9;
if (shot === 'replay') state.replay.step = 41;

function botOptions(selected) {
  return referenceBots.map((b) =>
    `<option value="${b.id}"${b.id === selected ? ' selected' : ''}>${esc(b.name)}</option>`).join('');
}

function flatRounds(log) {
  const out = [];
  for (const leg of log.legs) for (const r of leg.rounds) out.push(r);
  return out;
}

function runningTotals(log, uptoStep) {
  const totals = { [log.botX]: 0, [log.botY]: 0 };
  flatRounds(log).slice(0, uptoStep).forEach((r) => {
    if (r.winnerBotId) totals[r.winnerBotId] += r.profit;
  });
  return totals;
}

function seedBanner(log) {
  return `<div class="seed-banner">
    <div><small>Seed</small><div class="big"><span>${esc(log.seed)}</span></div></div>
    <div class="hash"><small>Duel-log hash</small><div class="big"><span>${esc(log.hash)}</span></div></div>
    <div><small>Tie priority</small><div class="big">Seat A</div></div>
  </div>`;
}

function botCard(bot, seat, round, totals, legScore) {
  const side = seat === 'A' ? round.seatA : round.seatB;
  const capacity = round.capacityAfter[seat];
  const isWinner = round.winnerSeat === seat;
  const bidText = side.bid === null ? 'pass' : side.bid;
  const note = side.problem ? `invalid: ${side.problem}` : (isWinner ? `wins, +${round.profit} profit` : 'valid bid');
  return `<div class="bot-card${isWinner ? ' winner' : ''}">
    <div class="seat">Seat ${seat}${seat === 'A' ? ' · tie priority' : ''}</div>
    <h2>${esc(bot.name)}</h2><div class="blurb">${esc(bot.blurb)}</div>
    <div class="bid">${bidText} <small>hidden bid revealed</small></div>
    <div class="pill">${esc(note)}</div>
    <div class="capbar"><i style="width:${(capacity / START_CAPACITY) * 100}%"></i></div>
    <div class="score-row"><span>Capacity <b>${capacity}</b>/${START_CAPACITY}</span>
    <span>Leg score <b>${legScore}</b></span><span>Total <b>${totals[bot.id]}</b></span></div>
  </div>`;
}

function duelView(log, step, mode) {
  const rounds = flatRounds(log);
  const shown = Math.max(1, Math.min(step, rounds.length));
  const round = rounds[shown - 1];
  const leg = log.legs[round.leg - 1];
  const seatABot = botById(leg.seatA);
  const seatBBot = botById(leg.seatB);
  const totals = runningTotals(log, shown);
  const finished = shown >= rounds.length;
  const verdict = finished
    ? (log.winnerBotId ? `${botById(log.winnerBotId).name} wins the duel ` +
        `${log.totals[log.botX]}–${log.totals[log.botY]} (both legs, seats swapped).`
      : `Draw ${log.totals[log.botX]}–${log.totals[log.botY]}.`)
    : `Leg ${round.leg} of 2${round.leg === 2 ? ' (seats swapped, capacity reset to 24)' : ''} · order ${round.index} of 30`;
  const rows = rounds.slice(0, shown).map((r, i) => {
    const a = botById(r.seatA.botId).name;
    const b = botById(r.seatB.botId).name;
    return `<tr class="${i === shown - 1 ? 'current' : ''}">
      <td>L${r.leg} #${r.index}</td><td>${r.size}u</td><td>≤${r.ceiling}</td>
      <td>${esc(a)}: ${r.seatA.bid ?? 'pass'}</td><td>${esc(b)}: ${r.seatB.bid ?? 'pass'}</td>
      <td class="winner-cell">${r.winnerBotId ? esc(botById(r.winnerBotId).name) + ' +' + r.profit : 'nobody'}</td>
      <td>${r.capacityAfter.A}/${r.capacityAfter.B}</td><td>${r.scoreAfter.A}–${r.scoreAfter.B}</td></tr>`;
  }).join('');
  return `${seedBanner(log)}
  <p class="muted" style="font-size:19px">${esc(verdict)}</p>
  <div class="versus">
    ${botCard(seatABot, 'A', round, totals, round.scoreAfter.A)}
    <div class="order-card card">
      <div class="pill">Order ${round.index} · leg ${round.leg}</div>
      <div class="num">${round.size} units</div>
      <p>price ceiling <b>${round.ceiling}</b> points</p>
      <p>cost ${round.cost} (3 × ${round.size}) · valid bid ${round.cost + 1}–${round.ceiling}</p>
    </div>
    ${botCard(seatBBot, 'B', round, totals, round.scoreAfter.B)}
  </div>
  <div class="why"><b>Why:</b> ${esc(round.why)}</div>
  <div class="transport">
    <button class="ghost" data-act="back" ${shown <= 1 ? 'disabled' : ''}>◀ Step back</button>
    ${mode === 'arena' ? `<button class="action" data-act="play">${state.arena.playing ? 'Pause' : 'Play'}</button>` : ''}
    <button class="ghost" data-act="fwd" ${finished ? 'disabled' : ''}>Step forward ▶</button>
    <input type="range" min="1" max="60" value="${shown}" data-act="scrub" aria-label="Order">
    <span class="pos">order ${shown} / 60</span>
  </div>
  <div class="scroll" style="margin-top:14px"><table>
    <thead><tr><th>Order</th><th>Size</th><th>Ceiling</th><th>Seat A bid</th><th>Seat B bid</th>
    <th>Winner</th><th>Capacity A/B</th><th>Leg score</th></tr></thead>
    <tbody>${rows}</tbody></table></div>`;
}

function renderArena() {
  const a = state.arena;
  const log = playDuel(botById(a.botX), botById(a.botY), a.seed);
  if (a.step < 1) a.step = 1;
  $('#screen-arena').innerHTML = `<div class="card">
    <h2 class="screen-title">Arena — live duel</h2>
    <div class="controls">
      <label>Bot A (Seat A, leg 1)<select id="arena-x">${botOptions(a.botX)}</select></label>
      <label>Bot B<select id="arena-y">${botOptions(a.botY)}</select></label>
      <label>Seed<input id="arena-seed" value="${esc(a.seed)}" size="12"></label>
      <button class="action" id="arena-new">New duel</button>
      <button class="ghost" id="arena-export">Export log JSON</button>
    </div>
    <div id="arena-body">${duelView(log, a.step, 'arena')}</div></div>`;
  const restart = () => {
    a.botX = $('#arena-x').value; a.botY = $('#arena-y').value;
    a.seed = $('#arena-seed').value.trim() || 'arena-7';
    a.step = 1; stopPlaying(); renderArena();
  };
  $('#arena-new').onclick = restart;
  $('#arena-x').onchange = restart;
  $('#arena-y').onchange = restart;
  $('#arena-seed').onchange = restart;
  $('#arena-export').onclick = () => downloadDuelLog(log);
  bindTransport($('#screen-arena'), a, renderArena, true);
}

function stopPlaying() {
  state.arena.playing = false;
  if (state.arena.timer) clearInterval(state.arena.timer);
  state.arena.timer = null;
}

function bindTransport(root, holder, rerender, allowPlay) {
  root.querySelectorAll('[data-act]').forEach((el) => {
    const act = el.dataset.act;
    if (act === 'scrub') {
      el.oninput = () => { holder.step = Number(el.value); rerender(); };
    } else {
      el.onclick = () => {
        if (act === 'back') holder.step = Math.max(1, holder.step - 1);
        if (act === 'fwd') holder.step = Math.min(60, holder.step + 1);
        if (act === 'play' && allowPlay) {
          if (state.arena.playing) { stopPlaying(); }
          else {
            state.arena.playing = true;
            if (holder.step >= 60) holder.step = 1;
            state.arena.timer = setInterval(() => {
              holder.step += 1;
              if (holder.step >= 60) { holder.step = 60; stopPlaying(); }
              rerender();
            }, 900);
          }
        }
        rerender();
      };
    }
  });
}

function renderReplay() {
  const r = state.replay;
  const log = r.imported || playDuel(botById(r.botX), botById(r.botY), r.seed);
  $('#screen-replay').innerHTML = `<div class="card">
    <h2 class="screen-title">Replay — reopen a finished duel from its seed</h2>
    <div class="controls">
      <label>Bot A<select id="replay-x">${botOptions(r.botX)}</select></label>
      <label>Bot B<select id="replay-y">${botOptions(r.botY)}</select></label>
      <label>Seed<input id="replay-seed" value="${esc(r.seed)}" size="12"></label>
      <button class="action" id="replay-open">Open replay</button>
      <span class="pill">${r.imported ? 'imported log, hash verified' : 'rebuilt from seed: identical log, identical hash'}</span>
    </div>
    <div>${duelView(log, r.step, 'replay')}</div></div>`;
  $('#replay-open').onclick = () => {
    r.botX = $('#replay-x').value; r.botY = $('#replay-y').value;
    r.seed = $('#replay-seed').value.trim() || 'arena-7';
    r.imported = null; r.step = 1; renderReplay();
  };
  bindTransport($('#screen-replay'), r, renderReplay, false);
}

function renderLeaderboard() {
  const league = roundRobinLeaderboard(referenceBots, state.leagueSeed);
  const maxPts = Math.max(...league.rows.map((r) => r.leaguePoints), 1);
  const rows = league.rows.map((r, i) => `<tr>
    <td>${i + 1}. <b>${esc(r.name)}</b></td><td>${r.played}</td><td>${r.wins}</td>
    <td>${r.draws}</td><td>${r.losses}</td><td><b>${r.leaguePoints}</b></td>
    <td>${r.averageScore.toFixed(1)}</td></tr>`).join('');
  const bars = league.rows.map((r) => `<div class="bar-row">
    <span>${esc(r.name)}</span>
    <span class="bar-track"><i style="width:${(r.leaguePoints / maxPts) * 100}%;
      background:linear-gradient(90deg,#ffb02e,#ff7a3c)"></i></span>
    <b>${r.leaguePoints} pts</b></div>`).join('');
  const matchRows = league.matches.map((m) => `<tr>
    <td>${esc(botById(m.botX).name)} vs ${esc(botById(m.botY).name)}</td>
    <td>${esc(m.seed)}</td><td>${m.totals[m.botX]}–${m.totals[m.botY]}</td>
    <td>${m.winnerBotId ? esc(botById(m.winnerBotId).name) : 'draw'}</td>
    <td style="font-family:monospace">${m.hash.slice(0, 8)}</td></tr>`).join('');
  $('#screen-leaderboard').innerHTML = `<div class="card">
    <h2 class="screen-title">Leaderboard — round-robin of all built-in bots</h2>
    <p class="muted">Every pair plays both seat orders (each duel is two legs with seats
    swapped). League points: 3 per win, 1 per draw. League seed
    <b>${esc(state.leagueSeed)}</b> — deterministic, rerun it any time.</p>
    <div class="controls"><label>League seed
      <input id="league-seed" value="${esc(state.leagueSeed)}" size="12"></label>
      <button class="action" id="league-run">Run league</button></div>
    <div style="margin:16px 0">${bars}</div>
    <table><thead><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>
    <th>League pts</th><th>Avg score</th></tr></thead><tbody>${rows}</tbody></table>
    <h3>Every match</h3>
    <div class="scroll"><table><thead><tr><th>Pairing</th><th>Seed</th><th>Score</th>
    <th>Winner</th><th>Log hash</th></tr></thead><tbody>${matchRows}</tbody></table></div>
  </div>`;
  $('#league-run').onclick = () => {
    state.leagueSeed = $('#league-seed').value.trim() || 'league-3';
    renderLeaderboard();
  };
}

function renderVersions() {
  const v = state.versions;
  const opponents = referenceBots.filter((b) => b.id !== v.x && b.id !== v.y).slice(0, 3);
  const seeds = [v.seed + '-1', v.seed + '-2', v.seed + '-3'];
  const cmp = compareBotVersions(botById(v.x), botById(v.y), opponents, seeds);
  const maxTotal = Math.max(cmp.totalX, cmp.totalY, 1);
  const runRows = cmp.runs.map((r) => `<tr><td>${esc(r.opponentName)}</td>
    <td>${esc(r.seed)}</td><td>${r.scoreX} (opp ${r.opponentVsX})</td>
    <td>${r.scoreY} (opp ${r.opponentVsY})</td>
    <td class="${r.scoreY - r.scoreX >= 0 ? 'delta-pos' : 'delta-neg'}">
    ${r.scoreY - r.scoreX >= 0 ? '+' : ''}${r.scoreY - r.scoreX}</td></tr>`).join('');
  const changed = cmp.changedOrders.slice(0, 14).map((c) => `<tr>
    <td>${esc(c.opponentName)}</td><td>L${c.leg} #${c.index}</td>
    <td>${c.size}u ≤${c.ceiling}</td><td>${esc(c.before)} (+${c.profitBefore})</td>
    <td>${esc(c.after)} (+${c.profitAfter})</td></tr>`).join('');
  $('#screen-versions').innerHTML = `<div class="card">
    <h2 class="screen-title">Version comparison — same opponents, same seeds</h2>
    <div class="controls">
      <label>Version X<select id="ver-x">${botOptions(v.x)}</select></label>
      <label>Version Y<select id="ver-y">${botOptions(v.y)}</select></label>
      <label>Seed base<input id="ver-seed" value="${esc(v.seed)}" size="12"></label>
      <button class="action" id="ver-run">Compare</button>
    </div>
    <p style="font-size:20px">Both versions faced
      <b>${opponents.map((o) => esc(o.name)).join(', ')}</b> on seeds
      ${seeds.map(esc).join(', ')}. Total difference (Y − X):
      <span class="${cmp.difference >= 0 ? 'delta-pos' : 'delta-neg'}" style="font-size:30px">
      ${cmp.difference >= 0 ? '+' : ''}${cmp.difference}</span> points.</p>
    <div class="bar-row"><span>${esc(botById(v.x).name)}</span>
      <span class="bar-track"><i style="width:${(cmp.totalX / maxTotal) * 100}%;background:#37b6ff"></i></span>
      <b>${cmp.totalX}</b></div>
    <div class="bar-row"><span>${esc(botById(v.y).name)}</span>
      <span class="bar-track"><i style="width:${(cmp.totalY / maxTotal) * 100}%;background:#2ee6c8"></i></span>
      <b>${cmp.totalY}</b></div>
    <table><thead><tr><th>Opponent</th><th>Seed</th><th>${esc(botById(v.x).name)}</th>
    <th>${esc(botById(v.y).name)}</th><th>Δ</th></tr></thead><tbody>${runRows}</tbody></table>
    <h3>Orders where the result changed (${cmp.changedOrders.length})</h3>
    <table><thead><tr><th>Opponent</th><th>Order</th><th>Size/ceiling</th>
    <th>With X</th><th>With Y</th></tr></thead><tbody>${changed}</tbody></table>
    <div class="why"><b>Developer:</b> a bot is <code>bidForOrder(state) → bid | null</code>
    (state: size, ceiling, cost, capacityLeft, score, ordersLeft, seat, seeded random).
    Export/import any duel log as JSON on the Developer screen; imports verify the log hash.</div>
  </div>`;
  $('#ver-run').onclick = () => {
    v.x = $('#ver-x').value; v.y = $('#ver-y').value;
    v.seed = $('#ver-seed').value.trim() || 'compare-5';
    renderVersions();
  };
}

function renderDeveloper() {
  const a = state.arena;
  const log = playDuel(botById(a.botX), botById(a.botY), a.seed);
  $('#screen-developer').innerHTML = `<div class="card">
    <h2 class="screen-title">Developer — bot interface, log export &amp; import</h2>
    <div class="grid2"><div>
      <h3>The bot interface</h3>
      <pre>// A bot is a plain object (or module) with:
//   id, name, blurb
//   bidForOrder(state) -&gt; whole-number bid | null (pass)
//
// state = {
//   orderIndex, ordersLeft,   // 1..30, then counting down
//   size, ceiling, cost,      // this order; cost = 3 * size
//   capacityLeft, score,      // your own remaining capacity/score
//   seat, leg,                // 'A' | 'B', 1 | 2 (seats swap)
//   random(),                 // seeded: same duel, same values
// }
// Valid bid: integer, above cost, at or below ceiling,
// and capacityLeft &gt;= size. Lowest valid bid wins;
// equal bids go to Seat A. Winner earns bid - cost.
export const myBot = {
  id: 'my-bot', name: 'My Bot', blurb: '...',
  bidForOrder(state) {
    if (state.capacityLeft &lt; state.size) return null;
    return Math.min(state.ceiling, state.cost + 2);
  },
};</pre>
      <p class="muted">Add a bot: write it like the reference bots in
      <code>game/src/reference-bots.js</code>, add it to <code>referenceBots</code>,
      and it appears in every picker, the league and comparisons.</p>
    </div><div>
      <h3>Export a full duel log (JSON)</h3>
      <p class="muted">Current arena duel: seed <b>${esc(log.seed)}</b>,
      hash <b style="font-family:monospace">${esc(log.hash)}</b></p>
      <div class="controls">
        <button class="action" id="dev-download">Download log JSON</button>
        <button class="ghost" id="dev-copy">Copy to box below</button>
      </div>
      <h3>Import a duel log</h3>
      <textarea id="dev-import" placeholder="Paste a botarena-duel-log/1 JSON here"></textarea>
      <div class="controls" style="margin-top:10px">
        <button class="action" id="dev-open">Verify &amp; open in Replay</button>
        <span id="dev-msg" class="pill">hash is checked on import</span>
      </div>
    </div></div></div>`;
  $('#dev-download').onclick = () => downloadDuelLog(log);
  $('#dev-copy').onclick = () => { $('#dev-import').value = exportDuelLogJson(log); };
  $('#dev-open').onclick = () => {
    const result = importDuelLogJson($('#dev-import').value);
    if (!result.ok) { $('#dev-msg').textContent = result.error; return; }
    state.replay.imported = result.log;
    state.replay.step = 1;
    showScreen('replay');
  };
}

function showScreen(name) {
  state.screen = name;
  document.querySelectorAll('#tabs .tab').forEach((t) =>
    t.classList.toggle('active', t.dataset.screen === name));
  document.querySelectorAll('.screen').forEach((s) =>
    s.classList.toggle('active', s.id === 'screen-' + name));
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     versions: renderVersions, developer: renderDeveloper })[name]();
}

document.querySelectorAll('#tabs .tab').forEach((t) => {
  t.onclick = () => { stopPlaying(); showScreen(t.dataset.screen); };
});
showScreen(['arena', 'replay', 'leaderboard', 'versions', 'developer'].includes(state.screen)
  ? state.screen : 'arena');
