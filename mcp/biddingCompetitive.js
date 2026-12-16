// SAYC-lite competitive rules: overcalls, takeout doubles, advances and
// responses to interference. Kept separate from the uncontested rule table.

import {
  DOUBLE, SUITS, bid, bidAtLevel, cheapestBid, honorsIn, hasStopper,
  lengthOf, rule,
} from "./biddingCore.js";

const isSuit = (s) => !!s && s !== "NT";
const support = (f, suit) => lengthOf(f, suit);
const isMajor = (s) => s === "H" || s === "S";
const partnerIs = (c, level, strain) =>
  c.partnerLastBid?.call.kind === "bid" &&
  c.partnerLastBid.call.level === level &&
  c.partnerLastBid.call.strain === strain;

function canTakeoutDouble(c) {
  if (c.f.hcp < 12) return false;
  if (!c.oppSuits.length) return false;
  if (!c.oppSuits.every((s) => lengthOf(c.f, s) <= 2)) return false;
  if (!c.unbidSuits.length) return false;
  return c.unbidSuits.every((s) => lengthOf(c.f, s) >= 3);
}

function overcallSuit(c) {
  return SUITS
    .map((s) => ({ s, len: lengthOf(c.f, s), honors: honorsIn(c.hand, s) }))
    .filter((x) => !c.oppSuits.includes(x.s) && x.len >= 5 && x.honors >= 1)
    .sort((a, b) => b.len - a.len || b.honors - a.honors)[0] ?? null;
}

function overcallCall(c) {
  if (c.f.hcp < 8 || c.f.hcp > 17) return null;
  const cand = overcallSuit(c);
  if (!cand) return null;
  const call = cheapestBid(c.state, cand.s, 3);
  if (!call) return null;
  if (call.level === 2 && (c.f.hcp < 10 || cand.honors < 2)) return null;
  if (call.level === 3 && (c.f.hcp < 12 || cand.honors < 2)) return null;
  return call;
}

function cuebid(c) {
  return c.oppSuit ? cheapestBid(c.state, c.oppSuit, 4) : null;
}

function advanceDoubleSuit(c) {
  const unbid = c.unbidSuits
    .map((s) => ({ s, len: lengthOf(c.f, s) }))
    .filter((x) => x.len >= 4)
    .sort((a, b) => b.len - a.len);
  return unbid[0]?.s ?? null;
}

function advanceNewSuit(c) {
  return SUITS
    .filter((s) => s !== c.oppSuit && s !== c.partnerSuit)
    .map((s) => ({ s, len: lengthOf(c.f, s) }))
    .filter((x) => x.len >= 5)
    .sort((a, b) => b.len - a.len)[0]?.s ?? null;
}

const isDirectOvercall = (c) =>
  c.oppOpened && !c.iHaveBid && !c.partnerHasBid && c.lastIsOppBid;

const isAdvanceOvercall = (c) =>
  c.oppOpened && !c.iHaveBid && c.partnerHasBid && c.lastIsPartnerBid;

const isAdvanceDouble = (c) =>
  c.oppOpened && !c.iHaveBid && c.lastIsPartnerDouble;

const isResponseToOvercall = (c) =>
  c.partnerOpened && !c.iHaveBid && c.lastIsOppBid;

const isResponseToDouble = (c) =>
  c.partnerOpened && !c.iHaveBid && c.lastIsOppDouble;

const isOpenerRebidAfterOvercall = (c) =>
  c.weOpened && c.myBids.length === 1 && c.iHaveBid && c.lastIsOppBid;

const isOvercallerRebid = (c) =>
  c.oppOpened && c.iHaveBid && c.lastIsPartnerBid && c.partnerHasBid;

const DIRECT_OVERCall_RULES = [
  rule("overcall-1nt", (c) => c.state.lastBid?.level === 1 && c.oppSuit &&
    c.f.hcp >= 15 && c.f.hcp <= 18 && c.f.balanced && hasStopper(c.hand, c.oppSuit),
    () => bid(1, "NT"), "15-18 HCP 均型，敌方花色有挡张，1NT 争叫"),
  rule("overcall-suit", (c) => overcallCall(c) !== null,
    (c) => overcallCall(c), "8-17 HCP，5+ 好套，自然争叫"),
  rule("overcall-double", (c) => canTakeoutDouble(c),
    () => ({ ...DOUBLE }), "12+ HCP，敌方花色短，未叫花色均有 3+ 张，技术性加倍"),
].map((r) => ({ ...r, when: (c) => isDirectOvercall(c) && r.when(c) }));

const ADVANCE_OVERCall_RULES = [
  rule("advance-overcall-nt2", (c) => partnerIs(c, 1, "NT") &&
    c.f.hcp >= 8 && c.f.hcp <= 9 && c.f.balanced,
    () => bid(2, "NT"), "同伴 1NT 争叫，8-9 HCP 均型，2NT 邀请"),
  rule("advance-overcall-nt3", (c) => partnerIs(c, 1, "NT") &&
    c.f.hcp >= 10 && c.f.balanced,
    () => bid(3, "NT"), "同伴 1NT 争叫，10+ HCP 均型，3NT"),
  rule("advance-overcall-cue", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 11 && cuebid(c) !== null,
    (c) => cuebid(c), "3+ 将牌支持，11+ HCP，扣敌花显示限制性以上加叫"),
  rule("advance-overcall-raise3", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 10 && c.f.hcp <= 12,
    (c) => bidAtLevel(c.state, 3, c.partnerSuit), "3+ 将牌支持，10-12 HCP，跳加叫 3M"),
  rule("advance-overcall-raise2", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 6 && c.f.hcp <= 9,
    (c) => bidAtLevel(c.state, 2, c.partnerSuit), "3+ 将牌支持，6-9 HCP，加叫 2M"),
  rule("advance-overcall-1nt", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) < 3 &&
    c.f.hcp >= 8 && c.f.hcp <= 10 && c.f.balanced && c.oppSuit &&
    hasStopper(c.hand, c.oppSuit),
    (c) => bidAtLevel(c.state, 1, "NT"), "8-10 HCP 均型，敌花有挡张，1NT"),
  rule("advance-overcall-new-suit", (c) => c.f.hcp >= 9 && advanceNewSuit(c) !== null,
    (c) => cheapestBid(c.state, advanceNewSuit(c), 3), "9+ HCP，5+ 新花色，自然叫"),
].map((r) => ({ ...r, when: (c) => isAdvanceOvercall(c) && r.when(c) }));

const ADVANCE_DOUBLE_RULES = [
  rule("advance-double-cue", (c) => c.f.hcp >= 12 && c.oppSuit && cuebid(c) !== null,
    (c) => cuebid(c), "同伴技术性加倍，12+ HCP，扣敌花逼叫"),
  rule("advance-double-jump", (c) => c.f.hcp >= 9 && c.f.hcp <= 11 && advanceDoubleSuit(c) !== null,
    (c) => {
      const s = advanceDoubleSuit(c);
      const base = cheapestBid(c.state, s, 3);
      return base ? (bidAtLevel(c.state, base.level + 1, s) ?? base) : null;
    }, "同伴技术性加倍，9-11 HCP，跳叫未叫花色"),
  rule("advance-double-simple", (c) => advanceDoubleSuit(c) !== null,
    (c) => cheapestBid(c.state, advanceDoubleSuit(c), 3), "同伴技术性加倍，叫最长的未叫花色"),
  rule("advance-double-1nt", (c) => c.f.hcp >= 8 && c.f.hcp <= 10 && c.f.balanced &&
    c.oppSuit && hasStopper(c.hand, c.oppSuit),
    (c) => bidAtLevel(c.state, 1, "NT"), "同伴技术性加倍，8-10 HCP 均型，敌花有挡张，1NT"),
].map((r) => ({ ...r, when: (c) => isAdvanceDouble(c) && r.when(c) }));

const RESPONSE_TO_OVERCALL_RULES = [
  rule("respond-overcall-nt3", (c) => partnerIs(c, 1, "NT") &&
    c.f.hcp >= 10 && c.f.balanced && c.oppSuit && hasStopper(c.hand, c.oppSuit),
    () => bid(3, "NT"), "同伴 1NT 争叫，10+ HCP 均型，敌花有挡张，3NT"),
  rule("respond-overcall-nt2", (c) => partnerIs(c, 2, "NT") &&
    c.f.hcp >= 4 && c.f.balanced && c.oppSuit && hasStopper(c.hand, c.oppSuit),
    () => bid(3, "NT"), "同伴 2NT 争叫，敌花有挡张，3NT"),
  rule("respond-overcall-cue", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 11 && cuebid(c) !== null,
    (c) => cuebid(c), "3+ 将牌支持，11+ HCP，扣敌花显示限制性以上加叫"),
  rule("respond-overcall-raise3", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 10 && c.f.hcp <= 12,
    (c) => bidAtLevel(c.state, 3, c.partnerSuit), "3+ 将牌支持，10-12 HCP，跳加叫 3M"),
  rule("respond-overcall-raise2", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 6 && c.f.hcp <= 9,
    (c) => bidAtLevel(c.state, 2, c.partnerSuit), "3+ 将牌支持，6-9 HCP，加叫 2M"),
  rule("respond-overcall-negative-double", (c) => c.f.hcp >= 8 && isSuit(c.partnerSuit) &&
    support(c.f, c.partnerSuit) < 3 && negativeDoubleShape(c),
    () => ({ ...DOUBLE }), "8+ HCP，未叫高花 4+ 张（无高花时未叫低花 4+ 张），否定性加倍"),
  rule("respond-overcall-1nt", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) < 3 &&
    c.f.hcp >= 8 && c.f.hcp <= 10 && c.f.balanced && c.oppSuit &&
    hasStopper(c.hand, c.oppSuit),
    (c) => bidAtLevel(c.state, 1, "NT"), "8-10 HCP 均型，敌花有挡张，1NT"),
  rule("respond-overcall-new-suit", (c) => c.f.hcp >= 9 && advanceNewSuit(c) !== null,
    (c) => cheapestBid(c.state, advanceNewSuit(c), 3), "9+ HCP，5+ 新花色，自然逼叫"),
].map((r) => ({ ...r, when: (c) => isResponseToOvercall(c) && r.when(c) }));

function negativeDoubleShape(c) {
  if (!c.oppSuit || !isSuit(c.partnerSuit)) return false;
  const candidates = c.unbidSuits.filter((s) => s !== c.partnerSuit);
  const majors = candidates.filter((s) => s === "H" || s === "S");
  const pool = majors.length ? majors : candidates;
  return pool.some((s) => lengthOf(c.f, s) >= 4);
}

const RESPONSE_TO_DOUBLE_RULES = [
  rule("respond-double-raise3", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 10 && c.f.hcp <= 12,
    (c) => bidAtLevel(c.state, 3, c.partnerSuit), "同伴开叫被加倍，3+ 支持，10-12 HCP，3M"),
  rule("respond-double-raise2", (c) => isSuit(c.partnerSuit) && support(c.f, c.partnerSuit) >= 3 &&
    c.f.hcp >= 6 && c.f.hcp <= 9,
    (c) => bidAtLevel(c.state, 2, c.partnerSuit), "同伴开叫被加倍，3+ 支持，6-9 HCP，2M"),
  rule("respond-double-xx", (c) => c.f.hcp >= 10,
    () => ({ kind: "redouble" }), "同伴开叫被加倍，10+ HCP，再加倍示强"),
  rule("respond-double-1nt", (c) => c.f.hcp >= 8 && c.f.hcp <= 10 && c.f.balanced,
    (c) => bidAtLevel(c.state, 1, "NT"), "8-10 HCP 均型，1NT"),
  rule("respond-double-new-suit", (c) => c.f.hcp >= 8 && advanceNewSuit(c) !== null,
    (c) => cheapestBid(c.state, advanceNewSuit(c), 3), "8+ HCP，5+ 新花色，自然叫"),
].map((r) => ({ ...r, when: (c) => isResponseToDouble(c) && r.when(c) }));

const OPENER_REBID_AFTER_OVERCall_RULES = [
  rule("rebid-after-overcall-suit", (c) => isSuit(c.myLastBid?.call.strain) &&
    lengthOf(c.f, c.myLastBid.call.strain) >= 5,
    (c) => cheapestBid(c.state, c.myLastBid.call.strain, 3), "5+ 原花色，再叫"),
  rule("rebid-after-overcall-double", (c) => canTakeoutDouble(c),
    () => ({ ...DOUBLE }), "敌方争叫后，12+ HCP 且敌花短，技术性加倍"),
].map((r) => ({ ...r, when: (c) => isOpenerRebidAfterOvercall(c) && r.when(c) }));

const OVERCALLER_REBID_RULES = [
  rule("overcaller-raise-game", (c) => isSuit(c.myLastBid?.call.strain) &&
    isMajor(c.myLastBid.call.strain) && support(c.f, c.myLastBid.call.strain) >= 3 &&
    c.f.hcp >= 15 &&
    (partnerIs(c, 2, c.myLastBid.call.strain) || partnerIs(c, 3, c.myLastBid.call.strain)),
    (c) => bid(4, c.myLastBid.call.strain), "同伴加叫，15+ HCP，封局 4M"),
].map((r) => ({ ...r, when: (c) => isOvercallerRebid(c) && r.when(c) }));

export const COMPETITIVE_RULES = [
  ...DIRECT_OVERCall_RULES,
  ...ADVANCE_OVERCall_RULES,
  ...ADVANCE_DOUBLE_RULES,
  ...RESPONSE_TO_OVERCALL_RULES,
  ...RESPONSE_TO_DOUBLE_RULES,
  ...OPENER_REBID_AFTER_OVERCall_RULES,
  ...OVERCALLER_REBID_RULES,
];
