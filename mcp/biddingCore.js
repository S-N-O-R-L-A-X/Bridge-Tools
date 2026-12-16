// SAYC-lite bidding core: calls, auction state, legality, hand features and
// the context object consumed by the rule tables.
//
// This module deliberately contains no bidding rules. It is pure and testable
// on its own; see biddingRules.js / biddingCompetitive.js for the system.

export const SEATS = ["N", "E", "S", "W"]; // clockwise order at the table
export const SUITS = ["S", "H", "D", "C"]; // shape order used by PBN hands
export const STRAINS = ["C", "D", "H", "S", "NT"]; // ascending bid order
export const SIDES = { N: "NS", S: "NS", E: "EW", W: "EW" };
export const PARTNER = { N: "S", S: "N", E: "W", W: "E" };

const NEXT = { N: "E", E: "S", S: "W", W: "N" };
const STRAIN_RANK = { C: 0, D: 1, H: 2, S: 3, NT: 4 };
const RANK_ORDER = {
  A: 14, K: 13, Q: 12, J: 11, "10": 10,
  9: 9, 8: 8, 7: 7, 6: 6, 5: 5, 4: 4, 3: 3, 2: 2,
};
const HCP = { A: 4, K: 3, Q: 2, J: 1, "10": 0, 9: 0, 8: 0, 7: 0, 6: 0, 5: 0, 4: 0, 3: 0, 2: 0 };
const HONORS = new Set(["A", "K", "Q", "J"]);

export const PASS = { kind: "pass" };
export const DOUBLE = { kind: "double" };
export const REDOUBLE = { kind: "redouble" };
export const bid = (level, strain) => ({ kind: "bid", level, strain });

export function sideOf(seat) {
  return SIDES[seat];
}

export function partnerOf(seat) {
  return PARTNER[seat];
}

export function nextSeat(seat) {
  return NEXT[seat];
}

export function bidRank(call) {
  return call.level * 5 + STRAIN_RANK[call.strain];
}

export function callToString(call) {
  if (call.kind === "pass") return "Pass";
  if (call.kind === "double") return "X";
  if (call.kind === "redouble") return "XX";
  return `${call.level}${call.strain}`;
}

export function parseCall(text) {
  const s = String(text).trim().toUpperCase().replace(/\s+/g, "");
  if (s === "P" || s === "PASS") return { ...PASS };
  if (s === "X" || s === "DBL" || s === "DOUBLE") return { ...DOUBLE };
  if (s === "XX" || s === "RDBL" || s === "REDOUBLE") return { ...REDOUBLE };
  const m = /^([1-7])(NT|N|C|D|H|S)$/.exec(s);
  if (!m) throw new Error(`Cannot parse call "${text}". Use 1C..7NT, Pass, X or XX.`);
  return bid(Number(m[1]), m[2] === "N" ? "NT" : m[2]);
}

export function parseHand(text) {
  const parts = String(text).trim().split(/[.\s]+/);
  if (parts.length !== 4) {
    throw new Error('Hand must be four suits in S.H.D.C order, e.g. "AKQ32.K4.QJ5.982".');
  }
  const hand = { S: [], H: [], D: [], C: [] };
  let count = 0;
  for (let i = 0; i < 4; i++) {
    const suit = SUITS[i];
    const raw = parts[i].toUpperCase().replace(/10/g, "T");
    for (const ch of raw) {
      const rank = ch === "T" ? "10" : ch;
      if (!(rank in HCP)) throw new Error(`Invalid rank "${ch}" in ${suit}.`);
      if (hand[suit].includes(rank)) throw new Error(`Duplicate ${rank} in ${suit}.`);
      hand[suit].push(rank);
      count++;
    }
  }
  if (count !== 13) throw new Error(`Hand has ${count} cards, expected 13.`);
  for (const suit of SUITS) hand[suit].sort((a, b) => RANK_ORDER[b] - RANK_ORDER[a]);
  return hand;
}

export function evaluateHand(hand) {
  let hcp = 0;
  let controls = 0;
  const shape = SUITS.map((suit) => hand[suit].length);
  for (const suit of SUITS) {
    for (const rank of hand[suit]) {
      hcp += HCP[rank];
      if (rank === "A") controls += 2;
      else if (rank === "K") controls += 1;
    }
  }
  const sorted = [...shape].sort((a, b) => b - a).join("");
  return {
    hcp,
    controls,
    shape,
    shapeText: shape.join("-"),
    balanced: sorted === "4333" || sorted === "4432" || sorted === "5332",
    longest: Math.max(...shape),
    longestSuits: SUITS.filter((_, i) => shape[i] === Math.max(...shape)),
  };
}

export function lengthOf(features, suit) {
  const idx = SUITS.indexOf(suit);
  return idx === -1 ? 0 : features.shape[idx];
}

export function honorsIn(hand, suit) {
  return hand[suit].filter((r) => HONORS.has(r)).length;
}

export function hasStopper(hand, suit) {
  if (!suit || suit === "NT") return false;
  return hand[suit].some((r) => HONORS.has(r));
}

function emptyState(dealer) {
  return {
    dealer,
    calls: [],
    turn: dealer,
    lastBid: undefined,
    lastNonPass: undefined,
    passes: 0,
    closed: false,
  };
}

function advance(state, call) {
  const calls = [...state.calls, call];
  const turn = NEXT[state.turn];
  const passes = call.kind === "pass" ? state.passes + 1 : 0;
  let lastBid = state.lastBid;
  let lastNonPass = state.lastNonPass;
  if (call.kind === "bid") {
    lastBid = { level: call.level, strain: call.strain, seat: state.turn };
  }
  if (call.kind !== "pass") {
    lastNonPass = { ...call, seat: state.turn };
  }
  const closed = passes >= 4 || (passes >= 3 && !!lastBid);
  return { dealer: state.dealer, calls, turn, lastBid, lastNonPass, passes, closed };
}

export function legalCalls(state) {
  if (state.closed) return [];
  const calls = [{ ...PASS }];
  const min = state.lastBid ? bidRank(state.lastBid) + 1 : 0;
  for (let level = 1; level <= 7; level++) {
    for (const strain of STRAINS) {
      if (bidRank({ level, strain }) >= min) calls.push(bid(level, strain));
    }
  }
  const last = state.lastNonPass;
  if (last?.kind === "bid" && sideOf(last.seat) !== sideOf(state.turn)) {
    calls.push({ ...DOUBLE });
  }
  if (last?.kind === "double" && sideOf(last.seat) !== sideOf(state.turn)) {
    calls.push({ ...REDOUBLE });
  }
  return calls;
}

export function replayAuction(dealer, calls, { validate = true } = {}) {
  let state = emptyState(dealer);
  for (let i = 0; i < calls.length; i++) {
    if (state.closed) throw new Error(`Auction is already closed before call ${i + 1}.`);
    if (validate) {
      const legal = legalCalls(state);
      if (!legal.some((c) => callToString(c) === callToString(calls[i]))) {
        throw new Error(
          `Illegal call "${callToString(calls[i])}" at position ${i + 1}. ` +
          `Legal calls include ${legal.slice(0, 8).map(callToString).join(", ")}...`
        );
      }
    }
    state = advance(state, calls[i]);
  }
  return state;
}

export function buildContext(hand, features, state, seat) {
  if (state.turn !== seat) {
    throw new Error(`It is ${state.turn}'s turn, not ${seat}'s.`);
  }
  const seq = state.calls.map((call, i) => ({
    call,
    seat: SEATS[(SEATS.indexOf(state.dealer) + i) % 4],
  }));
  const nonPass = seq.filter((x) => x.call.kind !== "pass");
  const bidSeq = nonPass.filter((x) => x.call.kind === "bid");
  const firstBid = bidSeq[0] ?? null;
  const last = nonPass[nonPass.length - 1] ?? null;
  const partner = partnerOf(seat);

  const myBids = bidSeq.filter((x) => x.seat === seat);
  const myLastBid = myBids[myBids.length - 1] ?? null;
  const myLastBidIdx = myLastBid ? bidSeq.indexOf(myLastBid) : -1;
  const bidBeforeMyLast = myLastBidIdx > 0 ? bidSeq[myLastBidIdx - 1] : null;

  const partnerBids = bidSeq.filter((x) => x.seat === partner);
  const partnerLastBid = partnerBids[partnerBids.length - 1] ?? null;
  const oppBids = bidSeq.filter((x) => sideOf(x.seat) !== sideOf(seat));
  const oppSuits = [...new Set(oppBids.map((x) => x.call.strain).filter((s) => s !== "NT"))];
  const lastOppBid = oppBids[oppBids.length - 1] ?? null;
  const oppSuit = lastOppBid && lastOppBid.call.strain !== "NT" ? lastOppBid.call.strain : null;
  const unbidSuits = SUITS.filter((s) => !oppSuits.includes(s));

  const lastIsPartnerBid = !!last && last.seat === partner && last.call.kind === "bid";
  const lastIsOppBid = !!last && sideOf(last.seat) !== sideOf(seat) && last.call.kind === "bid";
  const lastIsMyBid = !!last && last.seat === seat && last.call.kind === "bid";
  const lastIsPartnerDouble = !!last && last.seat === partner && last.call.kind === "double";
  const lastIsOppDouble = !!last && sideOf(last.seat) !== sideOf(seat) && last.call.kind === "double";
  const lastIsMyDouble = !!last && last.seat === seat && last.call.kind === "double";

  const iHaveBid = myBids.length > 0;
  const partnerHasBid = partnerBids.length > 0;
  const partnerOpened = !!firstBid && firstBid.seat === partner;
  const oppOpened = !!firstBid && sideOf(firstBid.seat) !== sideOf(seat);
  const weOpened = !!firstBid && sideOf(firstBid.seat) === sideOf(seat);

  return {
    hand, f: features, state, seat, partner,
    seq, nonPass, bidSeq, firstBid, last,
    myBids, myLastBid, bidBeforeMyLast,
    partnerBids, partnerLastBid,
    oppBids, oppSuits, lastOppBid, oppSuit, unbidSuits,
    iHaveBid, partnerHasBid, partnerOpened, oppOpened, weOpened,
    opening: bidSeq.length === 0,
    lastIsMyBid, lastIsPartnerBid, lastIsOppBid,
    lastIsMyDouble, lastIsPartnerDouble, lastIsOppDouble,
    partnerSuit: partnerLastBid && partnerLastBid.call.strain !== "NT"
      ? partnerLastBid.call.strain
      : null,
  };
}

// Rule helper used by the rule tables. `call` and `why` may be functions.
export function rule(id, when, call, why) {
  return {
    id,
    when,
    call: typeof call === "function" ? call : () => call,
    why: typeof why === "function" ? why : () => why,
  };
}

export function cheapestBid(state, strain, maxLevel = 7) {
  const min = state.lastBid ? bidRank(state.lastBid) + 1 : 0;
  for (let level = 1; level <= maxLevel; level++) {
    if (bidRank({ level, strain }) >= min) return bid(level, strain);
  }
  return null;
}

export function bidAtLevel(state, level, strain) {
  if (level < 1 || level > 7) return null;
  if (state.lastBid && bidRank({ level, strain }) <= bidRank(state.lastBid)) return null;
  return bid(level, strain);
}
