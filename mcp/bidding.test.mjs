import test from "node:test";
import assert from "node:assert/strict";

import {
  PASS,
  bid,
  buildContext,
  callToString,
  evaluateHand,
  legalCalls,
  parseCall,
  parseHand,
  replayAuction,
} from "./biddingCore.js";
import { chooseCall, suggestCall, formatSuggestion } from "./biddingSuggest.js";

function suggest(input) {
  return suggestCall({ dealer: "N", vul: "None", ...input });
}

function assertLegalSuggestion(input) {
  const result = suggest(input);
  const calls = result.auction.calls.map(parseCall);
  const state = replayAuction(result.dealer, calls);
  const legal = legalCalls(state).map(callToString);
  assert.ok(
    legal.includes(result.call),
    `chosen call ${result.call} must be legal; legal: ${legal.join(", ")}`
  );
  assert.ok(result.rule, "rule id is present");
  assert.ok(result.explanation, "explanation is present");
  return result;
}

test("parseHand accepts 10 as T and rejects bad input", () => {
  const hand = parseHand("AKQ32.K4.QJ5.982");
  assert.deepEqual(hand.S, ["A", "K", "Q", "3", "2"]);
  assert.deepEqual(hand.H, ["K", "4"]);
  assert.equal(parseHand("AKQ32.K4.QJ5.T98").C[0], "10");
  assert.throws(() => parseHand("AKQ32.K4.QJ5.98"), /12 cards/);
  assert.throws(() => parseHand("AKQ32.K4.QJ5.98Z"), /Invalid rank/);
  assert.throws(() => parseHand("AKQ32.K4.QJ5.9872"), /expected 13/);
});

test("evaluateHand counts HCP, shape and balance", () => {
  const f = evaluateHand(parseHand("AKQ32.K4.QJ5.982"));
  assert.equal(f.hcp, 15);
  assert.equal(f.shapeText, "5-2-3-3");
  assert.equal(f.balanced, true);
  assert.equal(f.longest, 5);
});

test("legalCalls offers doubles and redoubles correctly", () => {
  let state = replayAuction("N", []);
  let legal = legalCalls(state).map(callToString);
  assert.ok(legal.includes("Pass"));
  assert.ok(legal.includes("1C"));
  assert.ok(!legal.includes("X"), "no double at the opening call");

  state = replayAuction("N", [parseCall("1S")]);
  legal = legalCalls(state).map(callToString);
  assert.ok(legal.includes("X"), "opponents may double a bid");
  assert.ok(!legal.includes("1S"), "cannot repeat 1S");
  assert.ok(!legal.includes("1H"), "cannot bid below 1S");

  state = replayAuction("N", [parseCall("1S"), parseCall("X")]);
  legal = legalCalls(state).map(callToString);
  assert.ok(legal.includes("XX"), "opening side may redouble");
});

test("replayAuction rejects illegal and closed auctions", () => {
  assert.throws(() => replayAuction("N", [parseCall("1S"), parseCall("Pass"), parseCall("1H")]), /Illegal/);
  assert.throws(
    () => replayAuction("N", [parseCall("1S"), parseCall("Pass"), parseCall("Pass"), parseCall("Pass"), parseCall("Pass")]),
    /closed/
  );
});

test("opening rules: 1NT, 1S, 2C, weak two and pass", () => {
  assert.equal(assertLegalSuggestion({ hand: "AKQ32.K4.QJ5.982", auction: [] }).rule, "open-1nt");
  assert.equal(assertLegalSuggestion({ hand: "AKQJ2.K4.QJ54.98", auction: [] }).rule, "open-1s");
  assert.equal(assertLegalSuggestion({ hand: "AKQJ2.K4.AQ5.KQ2", auction: [] }).rule, "open-2c");
  assert.equal(assertLegalSuggestion({ hand: "KQJ982.4.QJ5.982", auction: [] }).rule, "open-2s-weak");
  assert.equal(assertLegalSuggestion({ hand: "Q32.J4.987.98654", auction: [] }).call, "Pass");
});

test("uncontested responses: transfers, Stayman, raises and 2/1", () => {
  let r = assertLegalSuggestion({ dealer: "S", seat: "N", hand: "32.KJ852.765.984", auction: ["1NT", "Pass"] });
  assert.equal(r.call, "2D");
  assert.equal(r.rule, "nt-transfer-hearts");

  r = assertLegalSuggestion({ dealer: "S", seat: "N", hand: "KJ852.32.765.984", auction: ["1NT", "Pass"] });
  assert.equal(r.call, "2H");
  assert.equal(r.rule, "nt-transfer-spades");

  r = assertLegalSuggestion({ dealer: "S", seat: "N", hand: "Q32.KJ85.QJ5.987", auction: ["1NT", "Pass"] });
  assert.equal(r.call, "2C");
  assert.equal(r.rule, "nt-stayman");

  r = assertLegalSuggestion({ dealer: "W", seat: "E", hand: "Q32.K4.QJ5.98765", auction: ["1S", "Pass"] });
  assert.equal(r.call, "2S");
  assert.equal(r.rule, "major-simple-raise");

  r = assertLegalSuggestion({ dealer: "N", seat: "S", hand: "Q2.KQJ85.AJ5.982", auction: ["1S", "Pass"] });
  assert.equal(r.call, "2H");
  assert.equal(r.rule, "major-2over1");
});

test("opener continuations: Stayman answer and transfer acceptance", () => {
  let r = assertLegalSuggestion({
    dealer: "S", seat: "S", hand: "Q32.KJ4.QJ5.9872",
    auction: ["1NT", "Pass", "2C", "Pass"],
  });
  assert.equal(r.call, "2D");
  assert.equal(r.rule, "rebid-1nt-stayman-none");

  r = assertLegalSuggestion({
    dealer: "S", seat: "S", hand: "Q32.KJ4.QJ5.9872",
    auction: ["1NT", "Pass", "2D", "Pass"],
  });
  assert.equal(r.call, "2H");
  assert.equal(r.rule, "rebid-1nt-transfer-hearts");

  r = assertLegalSuggestion({
    dealer: "S", seat: "N", hand: "Q32.KJ85.QJ5.987",
    auction: ["1NT", "Pass", "2C", "Pass", "2H", "Pass"],
  });
  assert.equal(r.call, "Pass");
  assert.equal(r.rule, "stayman-pass");
});

test("competitive rules: overcall, takeout double and negative double", () => {
  let r = assertLegalSuggestion({ dealer: "W", seat: "N", hand: "AQJ32.K4.QJ5.982", auction: ["1H"] });
  assert.equal(r.call, "1S");
  assert.equal(r.rule, "overcall-suit");

  r = assertLegalSuggestion({ dealer: "W", seat: "N", hand: "AQ32.4.KQJ5.A982", auction: ["1H"] });
  assert.equal(r.call, "X");
  assert.equal(r.rule, "overcall-double");

  r = assertLegalSuggestion({ dealer: "N", seat: "S", hand: "Q32.KJ85.AJ.9876", auction: ["1D", "1S"] });
  assert.equal(r.call, "X");
  assert.equal(r.rule, "respond-overcall-negative-double");

  r = assertLegalSuggestion({ dealer: "W", seat: "S", hand: "Q32.KJ4.QJ5.9872", auction: ["1H", "1S", "Pass"] });
  assert.equal(r.call, "2S");
  assert.equal(r.rule, "advance-overcall-raise2");
});

test("suggestCall validates dealer, seat and auction", () => {
  assert.throws(() => suggest({ hand: "AKQ32.K4.QJ5.982", dealer: "X" }), /dealer/);
  assert.throws(() => suggest({ hand: "AKQ32.K4.QJ5.982", dealer: "N", seat: "E", auction: [] }), /turn/);
  assert.throws(
    () => suggest({ hand: "AKQ32.K4.QJ5.982", auction: ["1S", "Pass", "Pass", "Pass"] }),
    /already closed/
  );
  assert.throws(() => suggest({ hand: "AKQ32.K4.QJ5.982", auction: ["1S", "?", "1H"] }), /trailing/);
});

test("chooseCall only returns legal calls", () => {
  const hand = parseHand("AQJ32.K4.QJ5.982");
  const features = evaluateHand(hand);
  const state = replayAuction("W", [parseCall("1H")]);
  const ctx = buildContext(hand, features, state, "N");
  const decision = chooseCall(ctx);
  const legal = legalCalls(state).map(callToString);
  assert.ok(legal.includes(callToString(decision.call)));
  assert.ok(decision.alternatives.every((alt) => legal.includes(alt.call)));
});

test("formatSuggestion renders a readable summary", () => {
  const r = suggest({ hand: "AKQ32.K4.QJ5.982", auction: [] });
  const text = formatSuggestion(r);
  assert.match(text, /Recommended call: 1NT/);
  assert.match(text, /Why:/);
  assert.match(text, /Alternatives:/);
});
