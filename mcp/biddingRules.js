// SAYC-lite rules for uncontested auctions: openings, responses, responder
// continuations and opener rebids. Competitive rules live in
// biddingCompetitive.js; biddingSuggest.js combines both tables.

import {
  PASS, SUITS, bid, bidAtLevel, cheapestBid, lengthOf, rule,
} from "./biddingCore.js";

const has4Major = (f) => f.shape[0] >= 4 || f.shape[1] >= 4;
const support = (f, suit) => lengthOf(f, suit);
const isSuit = (s) => !!s && s !== "NT";
const isMajor = (s) => s === "H" || s === "S";
const isMinor = (s) => s === "C" || s === "D";
const isWeakTwoStrain = (s) => s === "D" || s === "H" || s === "S";
const partnerIs = (c, level, strain) =>
  c.partnerLastBid?.call.kind === "bid" &&
  c.partnerLastBid.call.level === level &&
  c.partnerLastBid.call.strain === strain;
const partnerBidLevel = (c) => c.partnerLastBid?.call.level;
const partnerBidStrain = (c) => c.partnerLastBid?.call.strain;

function newSuit(ctx, exclude = []) {
  const rank = { C: 0, D: 1, H: 2, S: 3 };
  const candidates = SUITS
    .filter((s) => s !== ctx.partnerSuit && !exclude.includes(s))
    .map((s) => ({ s, len: lengthOf(ctx.f, s) }))
    .filter((x) => x.len >= 5)
    .sort((a, b) => b.len - a.len || rank[b.s] - rank[a.s]);
  return candidates[0]?.s ?? null;
}

// ---------------------------------------------------------------------------
// Openings
// ---------------------------------------------------------------------------

export const OPENING_RULES = [
  rule("open-2c", (c) => c.opening && c.f.hcp >= 22, () => bid(2, "C"),
    "22+ HCP，强开叫 2♣"),
  rule("open-2nt", (c) => c.opening && c.f.balanced && c.f.hcp >= 20 && c.f.hcp <= 21,
    () => bid(2, "NT"), "20-21 HCP 均型，开叫 2NT"),
  rule("open-1nt", (c) => c.opening && c.f.balanced && c.f.hcp >= 15 && c.f.hcp <= 17,
    () => bid(1, "NT"), "15-17 HCP 均型，开叫 1NT"),
  rule("open-1s", (c) => c.opening && c.f.shape[0] >= 5 && c.f.hcp >= 12,
    () => bid(1, "S"), "5+ 黑桃，12+ HCP，开叫 1♠"),
  rule("open-1h", (c) => c.opening && c.f.shape[1] >= 5 && c.f.hcp >= 12,
    () => bid(1, "H"), "5+ 红心，12+ HCP，开叫 1♥"),
  rule("open-1d", (c) => c.opening && c.f.shape[2] >= 4 && c.f.hcp >= 12,
    () => bid(1, "D"), "4+ 方块，12+ HCP，开叫 1♦"),
  rule("open-1c", (c) => c.opening && c.f.shape[3] >= 3 && c.f.hcp >= 12,
    () => bid(1, "C"), "3+ 梅花，12+ HCP，开叫 1♣"),
  rule("open-2s-weak", (c) => c.opening && c.f.shape[0] === 6 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(2, "S"), "6 张黑桃，5-10 HCP，弱二开叫"),
  rule("open-2h-weak", (c) => c.opening && c.f.shape[1] === 6 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(2, "H"), "6 张红心，5-10 HCP，弱二开叫"),
  rule("open-2d-weak", (c) => c.opening && c.f.shape[2] === 6 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(2, "D"), "6 张方块，5-10 HCP，弱二开叫"),
  rule("open-3s", (c) => c.opening && c.f.shape[0] >= 7 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(3, "S"), "7+ 黑桃，5-10 HCP，三阶阻击"),
  rule("open-3h", (c) => c.opening && c.f.shape[1] >= 7 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(3, "H"), "7+ 红心，5-10 HCP，三阶阻击"),
  rule("open-3d", (c) => c.opening && c.f.shape[2] >= 7 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(3, "D"), "7+ 方块，5-10 HCP，三阶阻击"),
  rule("open-3c", (c) => c.opening && c.f.shape[3] >= 7 && c.f.hcp >= 5 && c.f.hcp <= 10,
    () => bid(3, "C"), "7+ 梅花，5-10 HCP，三阶阻击"),
];

// ---------------------------------------------------------------------------
// Responses to partner's opening, opponents silent
// ---------------------------------------------------------------------------

const isUncontestedResponse = (c) =>
  !c.iHaveBid && c.partnerOpened && c.lastIsPartnerBid && c.oppBids.length === 0;

const NT_RESPONSES = [
  rule("nt-transfer-hearts", (c) => partnerIs(c, 1, "NT") && c.f.shape[1] >= 5,
    () => bid(2, "D"), "5+ 红心，Jacoby 转移叫，同伴叫 2♥"),
  rule("nt-transfer-spades", (c) => partnerIs(c, 1, "NT") && c.f.shape[0] >= 5,
    () => bid(2, "H"), "5+ 黑桃，Jacoby 转移叫，同伴叫 2♠"),
  rule("nt-stayman", (c) => partnerIs(c, 1, "NT") && c.f.hcp >= 8 && has4Major(c.f),
    () => bid(2, "C"), "8+ HCP 且有一门 4 张高花，Stayman 问高花"),
  rule("nt-invite", (c) => partnerIs(c, 1, "NT") && c.f.hcp >= 8 && c.f.hcp <= 9 &&
    c.f.balanced && c.f.shape[0] < 4 && c.f.shape[1] < 4,
    () => bid(2, "NT"), "8-9 HCP 均型，无 4 张高花，邀请 3NT"),
  rule("nt-game", (c) => partnerIs(c, 1, "NT") && c.f.hcp >= 10 && c.f.hcp <= 15 && c.f.balanced,
    () => bid(3, "NT"), "10-15 HCP 均型，封局 3NT"),
  rule("nt-quant-4nt", (c) => partnerIs(c, 1, "NT") && c.f.hcp >= 16 && c.f.hcp <= 17 && c.f.balanced,
    () => bid(4, "NT"), "16-17 HCP 均型，4NT 定量邀请"),
  rule("nt-quant-6nt", (c) => partnerIs(c, 1, "NT") && c.f.hcp >= 18 && c.f.balanced,
    () => bid(6, "NT"), "18+ HCP 均型，直接 6NT"),
];

const NT2_RESPONSES = [
  rule("nt2-transfer-hearts", (c) => partnerIs(c, 2, "NT") && c.f.shape[1] >= 5,
    () => bid(3, "D"), "5+ 红心，转移叫，同伴叫 3♥"),
  rule("nt2-transfer-spades", (c) => partnerIs(c, 2, "NT") && c.f.shape[0] >= 5,
    () => bid(3, "H"), "5+ 黑桃，转移叫，同伴叫 3♠"),
  rule("nt2-stayman", (c) => partnerIs(c, 2, "NT") && c.f.hcp >= 4 && has4Major(c.f),
    () => bid(3, "C"), "有 4 张高花，Stayman 问高花"),
  rule("nt2-game", (c) => partnerIs(c, 2, "NT") && c.f.hcp >= 4 && c.f.hcp <= 10 &&
    c.f.balanced && c.f.shape[0] < 4 && c.f.shape[1] < 4,
    () => bid(3, "NT"), "4-10 HCP 均型，封局 3NT"),
  rule("nt2-quant", (c) => partnerIs(c, 2, "NT") && c.f.hcp >= 11 && c.f.hcp <= 12 && c.f.balanced,
    () => bid(4, "NT"), "11-12 HCP 均型，4NT 定量邀请"),
  rule("nt2-slam", (c) => partnerIs(c, 2, "NT") && c.f.hcp >= 13 && c.f.balanced,
    () => bid(6, "NT"), "13+ HCP 均型，6NT"),
];

const MAJOR_RESPONSES = [
  rule("major-jacoby-2nt", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 4 && c.f.hcp >= 13,
    () => bid(2, "NT"), "4+ 将牌支持，13+ HCP，Jacoby 2NT"),
  rule("major-limit-raise", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 3 &&
    c.f.hcp >= 10 && c.f.hcp <= 12,
    (c) => bid(3, partnerBidStrain(c)), "3+ 将牌支持，10-12 HCP，限制性加叫"),
  rule("major-simple-raise", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 3 &&
    c.f.hcp >= 6 && c.f.hcp <= 9,
    (c) => bid(2, partnerBidStrain(c)), "3+ 将牌支持，6-9 HCP，简单加叫"),
  rule("major-preempt-raise", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 5 &&
    c.f.hcp <= 5,
    (c) => bid(4, partnerBidStrain(c)), "5+ 将牌支持，弱牌，4M 阻击加叫"),
  rule("major-1s-over-1h", (c) => partnerIs(c, 1, "H") && c.f.shape[0] >= 4 && c.f.hcp >= 6,
    () => bid(1, "S"), "4+ 黑桃，6+ HCP，一阶应叫 1♠"),
  rule("major-1nt", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) < 3 &&
    c.f.hcp >= 6 && c.f.hcp <= 12,
    () => bid(1, "NT"), "6-12 HCP，将牌支持不足 3 张，1NT（逼叫）"),
  rule("major-2over1", (c) => isSuit(partnerBidStrain(c)) && c.f.hcp >= 13 &&
    newSuit(c, partnerBidStrain(c) === "H" ? ["S"] : []) !== null,
    (c) => bid(2, newSuit(c, partnerBidStrain(c) === "H" ? ["S"] : [])),
    "13+ HCP，5+ 新花色，二盖一逼局"),
  rule("major-3nt", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) < 3 &&
    c.f.hcp >= 13 && c.f.hcp <= 17 && c.f.balanced,
    () => bid(3, "NT"), "13-17 HCP 均型，将牌支持不足 3 张，3NT"),
];

const MINOR_RESPONSES = [
  rule("minor-1h", (c) => isSuit(partnerBidStrain(c)) && c.f.shape[1] >= 4 && c.f.hcp >= 6,
    () => bid(1, "H"), "4+ 红心，6+ HCP，一阶应叫 1♥"),
  rule("minor-1s", (c) => isSuit(partnerBidStrain(c)) && c.f.shape[0] >= 4 && c.f.hcp >= 6,
    () => bid(1, "S"), "4+ 黑桃，6+ HCP，一阶应叫 1♠"),
  rule("minor-2c-over-1d", (c) => partnerIs(c, 1, "D") && c.f.shape[3] >= 5 && c.f.hcp >= 13,
    () => bid(2, "C"), "5+ 梅花，13+ HCP，二盖一逼局"),
  rule("minor-2d-over-1c", (c) => partnerIs(c, 1, "C") && c.f.shape[2] >= 5 && c.f.hcp >= 13,
    () => bid(2, "D"), "5+ 方块，13+ HCP，二盖一逼局"),
  rule("minor-inverted", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 5 &&
    c.f.hcp >= 13,
    (c) => bid(2, partnerBidStrain(c)), "5+ 低花支持，13+ HCP，反式低花加叫（逼局）"),
  rule("minor-limit-raise", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 5 &&
    c.f.hcp >= 10 && c.f.hcp <= 12,
    (c) => bid(3, partnerBidStrain(c)), "5+ 低花支持，10-12 HCP，限制性加叫"),
  rule("minor-simple-raise", (c) => isSuit(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 5 &&
    c.f.hcp >= 6 && c.f.hcp <= 9,
    (c) => bid(2, partnerBidStrain(c)), "5+ 低花支持，6-9 HCP，简单加叫"),
  rule("minor-1nt", (c) => isSuit(partnerBidStrain(c)) && c.f.hcp >= 6 && c.f.hcp <= 10 &&
    c.f.balanced && c.f.shape[0] < 4 && c.f.shape[1] < 4,
    () => bid(1, "NT"), "6-10 HCP 均型，无 4 张高花，1NT"),
  rule("minor-2nt", (c) => isSuit(partnerBidStrain(c)) && c.f.hcp >= 11 && c.f.hcp <= 12 &&
    c.f.balanced && c.f.shape[0] < 4 && c.f.shape[1] < 4,
    () => bid(2, "NT"), "11-12 HCP 均型，无 4 张高花，2NT 邀请"),
  rule("minor-3nt", (c) => isSuit(partnerBidStrain(c)) && c.f.hcp >= 13 && c.f.hcp <= 15 &&
    c.f.balanced && c.f.shape[0] < 4 && c.f.shape[1] < 4,
    () => bid(3, "NT"), "13-15 HCP 均型，无 4 张高花，3NT"),
];

const STRONG_CLUB_RESPONSES = [
  rule("2c-positive-hearts", (c) => partnerIs(c, 2, "C") && c.f.shape[1] >= 5 && c.f.hcp >= 8,
    () => bid(2, "H"), "5+ 红心，8+ HCP，正应叫"),
  rule("2c-positive-spades", (c) => partnerIs(c, 2, "C") && c.f.shape[0] >= 5 && c.f.hcp >= 8,
    () => bid(2, "S"), "5+ 黑桃，8+ HCP，正应叫"),
  rule("2c-positive-clubs", (c) => partnerIs(c, 2, "C") && c.f.shape[3] >= 5 && c.f.hcp >= 8,
    () => bid(3, "C"), "5+ 梅花，8+ HCP，正应叫"),
  rule("2c-positive-diamonds", (c) => partnerIs(c, 2, "C") && c.f.shape[2] >= 5 && c.f.hcp >= 8,
    () => bid(3, "D"), "5+ 方块，8+ HCP，正应叫"),
  rule("2c-2nt", (c) => partnerIs(c, 2, "C") && c.f.hcp >= 8 && c.f.hcp <= 10 && c.f.balanced,
    () => bid(2, "NT"), "8-10 HCP 均型，2NT 正应叫"),
  rule("2c-3nt", (c) => partnerIs(c, 2, "C") && c.f.hcp >= 11 && c.f.hcp <= 13 && c.f.balanced,
    () => bid(3, "NT"), "11-13 HCP 均型，3NT"),
  rule("2c-3nt-strong", (c) => partnerIs(c, 2, "C") && c.f.hcp >= 14 && c.f.balanced,
    () => bid(3, "NT"), "14+ HCP 均型，3NT"),
  rule("2c-waiting", (c) => partnerIs(c, 2, "C"),
    () => bid(2, "D"), "2♦ 等待叫（2♣ 是逼叫）"),
];

const WEAK_TWO_RESPONSES = [
  rule("weak2-game-raise", (c) => partnerBidLevel(c) === 2 && isWeakTwoStrain(partnerBidStrain(c)) &&
    support(c.f, partnerBidStrain(c)) >= 3 && c.f.hcp >= 13,
    (c) => bid(4, partnerBidStrain(c)), "3+ 将牌支持，13+ HCP，封局 4M"),
  rule("weak2-raise", (c) => partnerBidLevel(c) === 2 && isWeakTwoStrain(partnerBidStrain(c)) &&
    support(c.f, partnerBidStrain(c)) >= 3 && c.f.hcp <= 12,
    (c) => bid(3, partnerBidStrain(c)), "3+ 将牌支持，加叫到 3M（阻击）"),
  rule("weak2-new-suit", (c) => partnerBidLevel(c) === 2 && isSuit(partnerBidStrain(c)) &&
    newSuit(c) !== null && c.f.hcp >= 12,
    (c) => cheapestBid(c.state, newSuit(c), 3), "12+ HCP，5+ 新花色，自然逼叫"),
];

export const RESPONSE_RULES = [
  ...NT_RESPONSES,
  ...NT2_RESPONSES,
  ...MAJOR_RESPONSES.map((r) => ({
    ...r,
    when: (c) => isMajor(partnerBidStrain(c)) && r.when(c),
  })),
  ...MINOR_RESPONSES.map((r) => ({
    ...r,
    when: (c) => isMinor(partnerBidStrain(c)) && r.when(c),
  })),
  ...STRONG_CLUB_RESPONSES,
  ...WEAK_TWO_RESPONSES.map((r) => ({
    ...r,
    when: (c) => partnerBidLevel(c) === 2 && isWeakTwoStrain(partnerBidStrain(c)) && r.when(c),
  })),
].map((r) => ({ ...r, when: (c) => isUncontestedResponse(c) && r.when(c) }));

// ---------------------------------------------------------------------------
// Responder's continuation after Stayman / transfers
// ---------------------------------------------------------------------------

const isContinuation = (c) =>
  c.iHaveBid && c.partnerHasBid && c.lastIsPartnerBid && c.oppBids.length === 0;

const wasNT = (c, level) =>
  c.bidBeforeMyLast?.call.kind === "bid" &&
  c.bidBeforeMyLast.call.strain === "NT" &&
  c.bidBeforeMyLast.call.level === level;

const CONTINUATION_RULES = [
  rule("stayman-fit-major", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && isMajor(partnerBidStrain(c)) &&
    support(c.f, partnerBidStrain(c)) >= 4 && c.f.hcp >= 10,
    (c) => bid(4, partnerBidStrain(c)), "Stayman 找到 4-4 高花配合，10+ HCP，封局 4M"),
  rule("stayman-pass", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && isMajor(partnerBidStrain(c)) &&
    support(c.f, partnerBidStrain(c)) >= 4 && c.f.hcp >= 8 && c.f.hcp <= 9,
    () => PASS, "Stayman 找到 4-4 高花配合，8-9 HCP，Pass"),
  rule("stayman-2nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 8 && c.f.hcp <= 9,
    () => bid(2, "NT"), "Stayman 后 8-9 HCP，无高花配合，2NT 邀请"),
  rule("stayman-3nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 10 && c.f.hcp <= 15 && c.f.balanced,
    () => bid(3, "NT"), "Stayman 后 10-15 HCP 均型，3NT"),
  rule("stayman-4nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 16 && c.f.hcp <= 17 && c.f.balanced,
    () => bid(4, "NT"), "Stayman 后 16-17 HCP 均型，4NT 定量邀请"),
  rule("stayman-6nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 18 && c.f.balanced,
    () => bid(6, "NT"), "Stayman 后 18+ HCP 均型，6NT"),

  rule("transfer-hearts-pass", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "D" && c.f.hcp < 8,
    () => PASS, "转移红心后弱牌，接受转移"),
  rule("transfer-hearts-invite", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "D" && c.f.hcp >= 8 && c.f.hcp <= 9,
    () => bid(2, "NT"), "转移红心后 8-9 HCP，2NT 邀请"),
  rule("transfer-hearts-game", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "D" && c.f.hcp >= 10 && c.f.shape[1] >= 6,
    () => bid(4, "H"), "转移红心后 10+ HCP 且 6+ 红心，4♥"),
  rule("transfer-hearts-3nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "D" && c.f.hcp >= 10,
    () => bid(3, "NT"), "转移红心后 10+ HCP，3NT"),

  rule("transfer-spades-pass", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "H" && c.f.hcp < 8,
    () => PASS, "转移黑桃后弱牌，接受转移"),
  rule("transfer-spades-invite", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "H" && c.f.hcp >= 8 && c.f.hcp <= 9,
    () => bid(2, "NT"), "转移黑桃后 8-9 HCP，2NT 邀请"),
  rule("transfer-spades-game", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "H" && c.f.hcp >= 10 && c.f.shape[0] >= 6,
    () => bid(4, "S"), "转移黑桃后 10+ HCP 且 6+ 黑桃，4♠"),
  rule("transfer-spades-3nt", (c) => wasNT(c, 1) && c.myLastBid?.call.level === 2 &&
    c.myLastBid.call.strain === "H" && c.f.hcp >= 10,
    () => bid(3, "NT"), "转移黑桃后 10+ HCP，3NT"),

  rule("stayman2-fit-major", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "C" && isMajor(partnerBidStrain(c)) &&
    support(c.f, partnerBidStrain(c)) >= 4 && c.f.hcp >= 4,
    (c) => bid(4, partnerBidStrain(c)), "Stayman 找到高花配合，封局 4M"),
  rule("stayman2-4nt", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 11 && c.f.hcp <= 12 && c.f.balanced,
    () => bid(4, "NT"), "Stayman 后 11-12 HCP 均型，4NT 定量邀请"),
  rule("stayman2-6nt", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 13 && c.f.balanced,
    () => bid(6, "NT"), "Stayman 后 13+ HCP 均型，6NT"),
  rule("stayman2-3nt", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "C" && c.f.hcp >= 4,
    () => bid(3, "NT"), "Stayman 后无高花配合，3NT"),

  rule("transfer2-hearts-pass", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "D" && c.f.hcp < 11,
    () => PASS, "转移红心后弱牌，接受转移"),
  rule("transfer2-hearts-game", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "D" && c.f.hcp >= 11 && c.f.shape[1] >= 6,
    () => bid(4, "H"), "转移红心后 11+ HCP 且 6+ 红心，4♥"),
  rule("transfer2-hearts-3nt", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "D" && c.f.hcp >= 11,
    () => bid(3, "NT"), "转移红心后 11+ HCP，3NT"),
  rule("transfer2-spades-pass", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "H" && c.f.hcp < 11,
    () => PASS, "转移黑桃后弱牌，接受转移"),
  rule("transfer2-spades-game", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "H" && c.f.hcp >= 11 && c.f.shape[0] >= 6,
    () => bid(4, "S"), "转移黑桃后 11+ HCP 且 6+ 黑桃，4♠"),
  rule("transfer2-spades-3nt", (c) => wasNT(c, 2) && c.myLastBid?.call.level === 3 &&
    c.myLastBid.call.strain === "H" && c.f.hcp >= 11,
    () => bid(3, "NT"), "转移黑桃后 11+ HCP，3NT"),
].map((r) => ({ ...r, when: (c) => isContinuation(c) && r.when(c) }));

// ---------------------------------------------------------------------------
// Opener's rebid after partner's response, opponents silent
// ---------------------------------------------------------------------------

const isOpenerRebid = (c) =>
  c.iHaveBid && c.myBids.length === 1 && c.firstBid?.seat === c.seat &&
  c.partnerHasBid && c.lastIsPartnerBid && c.oppBids.length === 0;

const myBidIs = (c, level, strain) =>
  c.myLastBid?.call.kind === "bid" &&
  c.myLastBid.call.level === level &&
  c.myLastBid.call.strain === strain;

const OPENER_REBID_RULES = [
  rule("rebid-1nt-stayman-hearts", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "C") && c.f.shape[1] >= 4,
    () => bid(2, "H"), "Stayman 回答：有 4 张红心，叫 2♥"),
  rule("rebid-1nt-stayman-spades", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "C") && c.f.shape[0] >= 4,
    () => bid(2, "S"), "Stayman 回答：有 4 张黑桃，叫 2♠"),
  rule("rebid-1nt-stayman-none", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "C"),
    () => bid(2, "D"), "Stayman 回答：无 4 张高花，叫 2♦"),
  rule("rebid-1nt-transfer-hearts", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "D"),
    () => bid(2, "H"), "接受红心转移，叫 2♥"),
  rule("rebid-1nt-transfer-spades", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "H"),
    () => bid(2, "S"), "接受黑桃转移，叫 2♠"),
  rule("rebid-1nt-invite", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 2, "NT"),
    (c) => (c.f.hcp >= 17 ? bid(3, "NT") : PASS), "同伴 2NT 邀请：17 HCP 接受，否则 Pass"),
  rule("rebid-1nt-4nt", (c) => myBidIs(c, 1, "NT") && partnerIs(c, 4, "NT"),
    (c) => (c.f.hcp >= 17 ? bid(6, "NT") : PASS), "同伴 4NT 定量邀请：17 HCP 接受 6NT"),

  rule("rebid-2nt-stayman-hearts", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 3, "C") && c.f.shape[1] >= 4,
    () => bid(3, "H"), "Stayman 回答：4 张红心，3♥"),
  rule("rebid-2nt-stayman-spades", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 3, "C") && c.f.shape[0] >= 4,
    () => bid(3, "S"), "Stayman 回答：4 张黑桃，3♠"),
  rule("rebid-2nt-stayman-none", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 3, "C"),
    () => bid(3, "D"), "Stayman 回答：无 4 张高花，3♦"),
  rule("rebid-2nt-transfer-hearts", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 3, "D"),
    () => bid(3, "H"), "接受红心转移，3♥"),
  rule("rebid-2nt-transfer-spades", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 3, "H"),
    () => bid(3, "S"), "接受黑桃转移，3♠"),
  rule("rebid-2nt-4nt", (c) => myBidIs(c, 2, "NT") && partnerIs(c, 4, "NT"),
    (c) => (c.f.hcp >= 21 ? bid(6, "NT") : PASS), "同伴 4NT 定量邀请：21 HCP 接受 6NT"),

  rule("rebid-major-raise-pass", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)) && c.f.hcp <= 15,
    () => PASS, "同伴简单加叫，低限 Pass"),
  rule("rebid-major-raise-invite", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)) && c.f.hcp >= 16 && c.f.hcp <= 18,
    (c) => bid(3, myBidStrain(c)), "同伴简单加叫，16-18 HCP，邀请 3M"),
  rule("rebid-major-raise-game", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)) && c.f.hcp >= 19,
    (c) => bid(4, myBidStrain(c)), "同伴简单加叫，19+ HCP，封局 4M"),
  rule("rebid-major-limit-pass", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 3, myBidStrain(c)) && c.f.hcp <= 13,
    () => PASS, "同伴限制性加叫，低限 Pass"),
  rule("rebid-major-limit-game", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 3, myBidStrain(c)) && c.f.hcp >= 14,
    (c) => bid(4, myBidStrain(c)), "同伴限制性加叫，14+ HCP，封局 4M"),

  rule("rebid-major-1nt-3nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 1, "NT") && c.f.hcp >= 18 && c.f.hcp <= 19 && c.f.balanced,
    () => bid(3, "NT"), "同伴 1NT 逼叫，18-19 HCP 均型，3NT"),
  rule("rebid-major-1nt-rebid", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 1, "NT"),
    (c) => bid(2, myBidStrain(c)), "同伴 1NT 逼叫，再叫 2M（5+ 张）"),
  rule("rebid-major-jacoby", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, "NT"),
    (c) => bid(4, myBidStrain(c)), "同伴 Jacoby 2NT，封局 4M"),

  rule("rebid-major-1level-raise", (c) => isMajor(myBidStrain(c)) && myBidLevel(c) === 1 &&
    isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    partnerBidLevel(c) === 1 && support(c.f, partnerBidStrain(c)) >= 4,
    (c) => bid(2, partnerBidStrain(c)), "同伴一阶新花，4+ 支持，加叫 2M"),
  rule("rebid-major-1level-1nt", (c) => isMajor(myBidStrain(c)) && myBidLevel(c) === 1 &&
    isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    partnerBidLevel(c) === 1 && c.f.balanced && c.f.hcp >= 12 && c.f.hcp <= 14,
    () => bid(1, "NT"), "同伴一阶新花，12-14 HCP 均型，1NT"),
  rule("rebid-major-1level-rebid", (c) => isMajor(myBidStrain(c)) && myBidLevel(c) === 1 &&
    isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    partnerBidLevel(c) === 1 && lengthOf(c.f, myBidStrain(c)) >= 6,
    (c) => cheapestBid(c.state, myBidStrain(c), 2), "同伴一阶新花，6+ 原花色，再叫 2M"),
  rule("rebid-major-1level-2nt", (c) => isMajor(myBidStrain(c)) && myBidLevel(c) === 1 &&
    isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    partnerBidLevel(c) === 1 && c.f.balanced && c.f.hcp >= 18 && c.f.hcp <= 19,
    () => bid(2, "NT"), "同伴一阶新花，18-19 HCP 均型，2NT"),

  rule("rebid-major-2over1-support", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    isMajor(partnerBidStrain(c)) && support(c.f, partnerBidStrain(c)) >= 3 && c.f.hcp >= 19,
    (c) => bid(4, partnerBidStrain(c)), "二盖一后 3+ 高花支持且 19+ HCP，封局 4M"),
  rule("rebid-major-2over1-support-min", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    support(c.f, partnerBidStrain(c)) >= 3,
    (c) => bidAtLevel(c.state, 3, partnerBidStrain(c)), "二盖一后 3+ 支持，加叫同伴花色"),
  rule("rebid-major-2over1-3nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    c.f.hcp >= 18 && c.f.hcp <= 19 && c.f.balanced,
    () => bid(3, "NT"), "二盖一后 18-19 HCP 均型，3NT"),
  rule("rebid-major-2over1-2nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    c.f.hcp >= 12 && c.f.hcp <= 14 && c.f.balanced,
    () => bid(2, "NT"), "二盖一后 12-14 HCP 均型，2NT"),
  rule("rebid-major-2over1-rebid", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c),
    (c) => bid(2, myBidStrain(c)), "二盖一后无配合，再叫 2M"),

  rule("rebid-minor-1major-raise", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    (partnerIs(c, 1, "H") || partnerIs(c, 1, "S")) && c.f.hcp >= 16 &&
    support(c.f, partnerBidStrain(c)) >= 4,
    (c) => bid(3, partnerBidStrain(c)), "4 张高花支持，16+ HCP，跳加叫 3M"),
  rule("rebid-minor-1major-raise-min", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    (partnerIs(c, 1, "H") || partnerIs(c, 1, "S")) &&
    support(c.f, partnerBidStrain(c)) >= 4,
    (c) => bid(2, partnerBidStrain(c)), "4 张高花支持，加叫 2M"),
  rule("rebid-minor-1major-2nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    (partnerIs(c, 1, "H") || partnerIs(c, 1, "S")) &&
    c.f.hcp >= 18 && c.f.hcp <= 19 && c.f.balanced,
    () => bid(2, "NT"), "18-19 HCP 均型，2NT"),
  rule("rebid-minor-1major-2m", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    (partnerIs(c, 1, "H") || partnerIs(c, 1, "S")) && lengthOf(c.f, myBidStrain(c)) >= 6,
    (c) => bid(2, myBidStrain(c)), "6+ 低花，再叫 2m"),
  rule("rebid-minor-1major-1nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    (partnerIs(c, 1, "H") || partnerIs(c, 1, "S")) && c.f.hcp >= 12 && c.f.hcp <= 15,
    () => bid(1, "NT"), "12-15 HCP，再叫 1NT"),

  rule("rebid-minor-1nt-2nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 1, "NT") && c.f.hcp >= 18 && c.f.hcp <= 19,
    () => bid(2, "NT"), "同伴 1NT，18-19 HCP，2NT"),
  rule("rebid-minor-1nt-2m", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 1, "NT") && lengthOf(c.f, myBidStrain(c)) >= 6,
    (c) => bid(2, myBidStrain(c)), "同伴 1NT，6+ 低花，再叫 2m"),
  rule("rebid-minor-1nt-pass", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 1, "NT") && c.f.hcp <= 17,
    () => PASS, "同伴 1NT，低限 Pass"),

  rule("rebid-minor-2nt-pass", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, "NT") && c.f.hcp <= 13,
    () => PASS, "同伴 2NT 邀请，低限 Pass"),
  rule("rebid-minor-2nt-game", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, "NT") && c.f.hcp >= 14,
    () => bid(3, "NT"), "同伴 2NT 邀请，14+ HCP，3NT"),

  rule("rebid-minor-inverted-3nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)) && c.f.hcp >= 18 && c.f.hcp <= 19 && c.f.balanced,
    () => bid(3, "NT"), "反式低花加叫后，18-19 HCP 均型，3NT"),
  rule("rebid-minor-inverted-2nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)) && c.f.hcp >= 12 && c.f.hcp <= 14 && c.f.balanced,
    () => bid(2, "NT"), "反式低花加叫后，12-14 HCP 均型，2NT"),
  rule("rebid-minor-inverted-3m", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerIs(c, 2, myBidStrain(c)),
    (c) => bid(3, myBidStrain(c)), "反式低花加叫后，再叫 3m"),
  rule("rebid-minor-2over1-support", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    support(c.f, partnerBidStrain(c)) >= 3,
    (c) => bidAtLevel(c.state, 3, partnerBidStrain(c)), "二盖一后 3+ 支持，加叫同伴花色"),
  rule("rebid-minor-2over1-3nt", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c) &&
    c.f.hcp >= 18 && c.f.hcp <= 19 && c.f.balanced,
    () => bid(3, "NT"), "二盖一后 18-19 HCP 均型，3NT"),
  rule("rebid-minor-2over1-rebid", (c) => isSuit(myBidStrain(c)) && myBidLevel(c) === 1 &&
    partnerBidLevel(c) >= 2 && isSuit(partnerBidStrain(c)) && partnerBidStrain(c) !== myBidStrain(c),
    (c) => bid(2, myBidStrain(c)), "二盖一后无配合，再叫 2m"),

  rule("rebid-2c-2d-hearts", (c) => myBidIs(c, 2, "C") && partnerIs(c, 2, "D") && c.f.shape[1] >= 5,
    () => bid(2, "H"), "2♣ 强开叫后，5+ 红心，2♥"),
  rule("rebid-2c-2d-spades", (c) => myBidIs(c, 2, "C") && partnerIs(c, 2, "D") && c.f.shape[0] >= 5,
    () => bid(2, "S"), "2♣ 强开叫后，5+ 黑桃，2♠"),
  rule("rebid-2c-2d-clubs", (c) => myBidIs(c, 2, "C") && partnerIs(c, 2, "D") && c.f.shape[3] >= 6,
    () => bid(3, "C"), "2♣ 强开叫后，6+ 梅花，3♣"),
  rule("rebid-2c-2d-2nt", (c) => myBidIs(c, 2, "C") && partnerIs(c, 2, "D") &&
    c.f.balanced && c.f.hcp >= 22 && c.f.hcp <= 24,
    () => bid(2, "NT"), "2♣ 强开叫后，22-24 HCP 均型，2NT"),
  rule("rebid-2c-2d-3nt", (c) => myBidIs(c, 2, "C") && partnerIs(c, 2, "D"),
    () => bid(3, "NT"), "2♣ 强开叫后，3NT"),
  rule("rebid-2c-positive-major", (c) => myBidIs(c, 2, "C") && isSuit(partnerBidStrain(c)) &&
    (partnerBidStrain(c) === "H" || partnerBidStrain(c) === "S") &&
    support(c.f, partnerBidStrain(c)) >= 3,
    (c) => bid(4, partnerBidStrain(c)), "2♣ 后同伴正应叫高花，3+ 支持，4M"),
  rule("rebid-2c-positive-3nt", (c) => myBidIs(c, 2, "C") && isSuit(partnerBidStrain(c)),
    () => bid(3, "NT"), "2♣ 后同伴正应叫，3NT"),

  // Safety-net rebids so a live auction does not silently fall back to Pass.
  rule("rebid-default-raise-partner", (c) => isSuit(partnerBidStrain(c)) &&
    partnerBidStrain(c) !== myBidStrain(c) && support(c.f, partnerBidStrain(c)) >= 3,
    (c) => cheapestBid(c.state, partnerBidStrain(c), 2), "默认：3+ 支持同伴花色，平加叫"),
  rule("rebid-default-rebid-suit", (c) => isSuit(myBidStrain(c)) &&
    lengthOf(c.f, myBidStrain(c)) >= 5,
    (c) => cheapestBid(c.state, myBidStrain(c), 2), "默认：再叫原花色"),
  rule("rebid-default-1nt", (c) => c.f.balanced,
    (c) => bidAtLevel(c.state, 1, "NT"), "默认：均型，1NT"),
].map((r) => {
  const gate = r.id.startsWith("rebid-major-")
    ? isMajor
    : r.id.startsWith("rebid-minor-") ? isMinor : null;
  return {
    ...r,
    when: (c) => isOpenerRebid(c) && (!gate || gate(myBidStrain(c))) && r.when(c),
  };
});

function myBidLevel(c) {
  return c.myLastBid?.call.level;
}

function myBidStrain(c) {
  return c.myLastBid?.call.strain;
}

export const UNCONTESTED_RULES = [
  ...OPENING_RULES,
  ...RESPONSE_RULES,
  ...CONTINUATION_RULES,
  ...OPENER_REBID_RULES,
];
