// Reference bots. The bot interface: a bot is an object with id, name,
// blurb and bidForOrder(state) returning a whole-number bid or null to
// pass. state shows only what the brief allows a bot to see: the order
// size, the price ceiling, its own cost, its own remaining capacity,
// its own score, the order number, orders left, its seat and leg, and a
// seeded random() that is deterministic for a given duel seed.

function clampBid(state, wanted) {
  const lowestValid = state.cost + 1;
  if (state.capacityLeft < state.size) return null;
  if (state.ceiling < lowestValid) return null;
  return Math.max(lowestValid, Math.min(state.ceiling, Math.round(wanted)));
}

export function sprintBot() {
  return {
    id: 'sprint', name: 'Sprint', version: 'v1',
    blurb: 'Bids cost + 1 to win volume before capacity runs out.',
    bidForOrder(state) { return clampBid(state, state.cost + 1); },
  };
}

export function sprintV2Bot() {
  return {
    id: 'sprint-v2', name: 'Sprint v2', version: 'v2',
    blurb: 'Sprint with a brake: skips thin orders when capacity is scarce.',
    bidForOrder(state) {
      const margin = state.ceiling - state.cost;
      if (state.capacityLeft <= 8 && margin < 6 && state.ordersLeft > 4) return null;
      return clampBid(state, state.cost + (margin > 12 ? 2 : 1));
    },
  };
}

export function margeBot() {
  return {
    id: 'marge', name: 'Marge', version: 'v1',
    blurb: 'Bids for margin: halfway between cost and the ceiling.',
    bidForOrder(state) {
      return clampBid(state, state.cost + (state.ceiling - state.cost) * 0.55);
    },
  };
}

export function taktikBot() {
  return {
    id: 'taktik', name: 'Taktik', version: 'v1',
    blurb: 'Adapts to remaining capacity and orders left.',
    bidForOrder(state) {
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft + 1);
      const share = pressure > 1.4 ? 0.25 : pressure > 0.8 ? 0.45 : 0.7;
      if (state.capacityLeft < state.size + 2 && state.ceiling - state.cost < 5) return null;
      return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
    },
  };
}

export function taktikV2Bot() {
  return {
    id: 'taktik-v2', name: 'Taktik v2', version: 'v2',
    blurb: 'Taktik tuned: cheaper early, spends leftover capacity late.',
    bidForOrder(state) {
      const late = state.ordersLeft <= 5;
      const pressure = state.capacityLeft / Math.max(1, state.ordersLeft + 1);
      let share = pressure > 1.2 ? 0.18 : pressure > 0.7 ? 0.38 : 0.62;
      if (late && state.capacityLeft >= state.size) share = 0.08;
      if (!late && state.ceiling - state.cost < 3) return null;
      return clampBid(state, state.cost + (state.ceiling - state.cost) * share);
    },
  };
}

export function zufallFixBot() {
  return {
    id: 'zufall-fix', name: 'Zufall-fix', version: 'v1',
    blurb: 'Seeded pseudo-random bids: same seed, same bids, every time.',
    bidForOrder(state) {
      if (state.random() < 0.15) return null;
      const span = state.ceiling - state.cost;
      return clampBid(state, state.cost + 1 + state.random() * Math.max(0, span - 1));
    },
  };
}

export const referenceBots = [
  sprintBot(), sprintV2Bot(), margeBot(), taktikBot(), taktikV2Bot(), zufallFixBot(),
];

export function botById(id) {
  return referenceBots.find((b) => b.id === id) || referenceBots[0];
}
