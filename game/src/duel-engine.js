// BotArena duel engine: sealed-bid delivery orders, exactly as briefed.
// 30 orders (1-5 units, ceiling 8-28), each bot starts a leg with 24
// capacity, cost is 3 points per unit, a valid bid is an integer above
// cost and at or below the ceiling with enough capacity left, the lowest
// valid bid wins and earns bid minus cost, ties go to Seat A (fixed seat
// priority, shown in the app), no valid bid means nobody gets the order,
// and the same orders are played twice with the seats swapped.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = 'A';

export function hashSeedText(text) {
  let h = 2166136261 >>> 0;
  const s = String(text);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seedText) {
  let state = hashSeedText(seedText) || 1;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function ordersForSeed(seed) {
  const rand = seededRandom('orders:' + seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

export function bidProblem(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return 'passed';
  if (!Number.isInteger(bid)) return 'not a whole number';
  if (capacityLeft < order.size) return 'not enough capacity';
  if (bid <= COST_PER_UNIT * order.size) return 'at or below cost';
  if (bid > order.ceiling) return 'above the ceiling';
  return null;
}

function askBot(bot, view) {
  try {
    const bid = bot.bidForOrder(view);
    return bid === undefined ? null : bid;
  } catch (err) {
    return null;
  }
}

export function playLeg(orders, seatABot, seatBBot, seed, legNumber) {
  const seats = [
    { seat: 'A', bot: seatABot, capacity: START_CAPACITY, score: 0, won: 0 },
    { seat: 'B', bot: seatBBot, capacity: START_CAPACITY, score: 0, won: 0 },
  ];
  const randoms = seats.map((s) =>
    seededRandom(seed + ':leg' + legNumber + ':seat' + s.seat + ':' + s.bot.id));
  const rounds = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const bids = seats.map((s, i) => askBot(s.bot, {
      orderIndex: order.index,
      ordersLeft: ORDERS_PER_DUEL - order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost,
      capacityLeft: s.capacity,
      score: s.score,
      seat: s.seat,
      leg: legNumber,
      random: randoms[i],
    }));
    const problems = bids.map((bid, i) => bidProblem(bid, order, seats[i].capacity));
    const valid = [0, 1].filter((i) => problems[i] === null);
    let winner = -1;
    let why;
    if (valid.length === 0) {
      why = 'No valid bid, so this order goes to nobody.';
    } else if (valid.length === 1) {
      winner = valid[0];
      why = seats[winner].bot.name + ' made the only valid bid.';
    } else if (bids[0] === bids[1]) {
      winner = 0;
      why = 'Equal bids at ' + bids[0] + ': Seat A has the fixed tie priority.';
    } else {
      winner = bids[0] < bids[1] ? 0 : 1;
      why = seats[winner].bot.name + ' bid lower (' + bids[winner] +
        ' vs ' + bids[1 - winner] + '), and the lowest valid bid wins.';
    }
    let profit = 0;
    if (winner >= 0) {
      profit = bids[winner] - cost;
      seats[winner].capacity -= order.size;
      seats[winner].score += profit;
      seats[winner].won += 1;
    }
    rounds.push({
      leg: legNumber,
      index: order.index,
      size: order.size,
      ceiling: order.ceiling,
      cost,
      seatA: { botId: seats[0].bot.id, bid: bids[0], problem: problems[0] },
      seatB: { botId: seats[1].bot.id, bid: bids[1], problem: problems[1] },
      winnerSeat: winner < 0 ? null : seats[winner].seat,
      winnerBotId: winner < 0 ? null : seats[winner].bot.id,
      profit,
      capacityAfter: { A: seats[0].capacity, B: seats[1].capacity },
      scoreAfter: { A: seats[0].score, B: seats[1].score },
      why,
    });
  }
  return {
    leg: legNumber,
    seatA: seats[0].bot.id,
    seatB: seats[1].bot.id,
    scoreA: seats[0].score,
    scoreB: seats[1].score,
    capacityLeftA: seats[0].capacity,
    capacityLeftB: seats[1].capacity,
    rounds,
  };
}

export function playDuel(botX, botY, seed) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(orders, botX, botY, seed, 1);
  const leg2 = playLeg(orders, botY, botX, seed, 2);
  const totalX = leg1.scoreA + leg2.scoreB;
  const totalY = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel-log/1',
    seed: String(seed),
    botX: botX.id,
    botY: botY.id,
    tiePrioritySeat: TIE_PRIORITY_SEAT,
    orders,
    legs: [leg1, leg2],
    totals: { [botX.id]: totalX, [botY.id]: totalY },
    winnerBotId: totalX === totalY ? null : (totalX > totalY ? botX.id : botY.id),
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const copy = { ...log };
  delete copy.hash;
  const text = JSON.stringify(copy);
  let h1 = 0xdeadbeef ^ text.length;
  let h2 = 0x41c6ce57 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') +
    (h1 >>> 0).toString(16).padStart(8, '0');
}

export function roundRobinLeaderboard(bots, seed) {
  const table = new Map(bots.map((b) => [b.id, {
    botId: b.id, name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    leaguePoints: 0, scoreFor: 0,
  }]));
  const matches = [];
  let n = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
        n += 1;
        const duel = playDuel(x, y, seed + '-league-' + n);
        matches.push(duel);
        const tx = table.get(x.id);
        const ty = table.get(y.id);
        tx.played += 1; ty.played += 1;
        tx.scoreFor += duel.totals[x.id];
        ty.scoreFor += duel.totals[y.id];
        if (duel.winnerBotId === null) {
          tx.draws += 1; ty.draws += 1;
          tx.leaguePoints += 1; ty.leaguePoints += 1;
        } else if (duel.winnerBotId === x.id) {
          tx.wins += 1; ty.losses += 1; tx.leaguePoints += 3;
        } else {
          ty.wins += 1; tx.losses += 1; ty.leaguePoints += 3;
        }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, averageScore: r.played ? r.scoreFor / r.played : 0,
  })).sort((a, b) => b.leaguePoints - a.leaguePoints ||
    b.averageScore - a.averageScore || a.name.localeCompare(b.name));
  return { seed: String(seed), rows, matches };
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const runs = [];
  const changedOrders = [];
  let totalX = 0;
  let totalY = 0;
  opponents.forEach((opponent, oi) => {
    const seed = seeds[oi % seeds.length];
    const duelX = playDuel(versionX, opponent, seed);
    const duelY = playDuel(versionY, opponent, seed);
    totalX += duelX.totals[versionX.id];
    totalY += duelY.totals[versionY.id];
    runs.push({ opponentId: opponent.id, opponentName: opponent.name, seed,
      scoreX: duelX.totals[versionX.id], scoreY: duelY.totals[versionY.id],
      opponentVsX: duelX.totals[opponent.id], opponentVsY: duelY.totals[opponent.id] });
    for (let leg = 0; leg < 2; leg++) {
      for (let r = 0; r < ORDERS_PER_DUEL; r++) {
        const a = duelX.legs[leg].rounds[r];
        const b = duelY.legs[leg].rounds[r];
        const outcome = (round, me) => round.winnerBotId === null ? 'nobody'
          : round.winnerBotId === me ? 'version bot' : 'opponent';
        const before = outcome(a, versionX.id);
        const after = outcome(b, versionY.id);
        if (before !== after || a.profit !== b.profit) {
          changedOrders.push({ opponentName: opponent.name, seed, leg: leg + 1,
            index: r + 1, size: a.size, ceiling: a.ceiling,
            before, after, profitBefore: a.profit, profitAfter: b.profit });
        }
      }
    }
  });
  return { versionX: versionX.id, versionY: versionY.id, runs, totalX, totalY,
    difference: totalY - totalX, changedOrders };
}
