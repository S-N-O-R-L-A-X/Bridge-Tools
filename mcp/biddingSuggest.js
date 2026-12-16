// Combines the SAYC-lite rule tables, validates the auction and returns one
// recommended call plus alternatives. This is the entry point used by the MCP
// server's suggest_call tool.

import {
  PASS, buildContext, callToString, evaluateHand, legalCalls, parseCall,
  parseHand, replayAuction, rule,
} from "./biddingCore.js";
import { UNCONTESTED_RULES } from "./biddingRules.js";
import { COMPETITIVE_RULES } from "./biddingCompetitive.js";

const FALLBACK_RULE = rule(
  "fallback-pass",
  () => true,
  () => ({ ...PASS }),
  "没有匹配的约定叫品，选择 Pass"
);

const RULES = [...UNCONTESTED_RULES, ...COMPETITIVE_RULES, FALLBACK_RULE];
const VULS = new Set(["None", "NS", "EW", "Both"]);

function normalizeVul(vul) {
  if (vul == null) return "None";
  const s = String(vul).trim();
  const map = { none: "None", ns: "NS", ew: "EW", both: "Both" };
  const normalized = map[s.toLowerCase()] ?? s;
  if (!VULS.has(normalized)) {
    throw new Error('vul must be one of "None", "NS", "EW" or "Both".');
  }
  return normalized;
}

function normalizeDealer(dealer) {
  if (dealer == null) return "N";
  const s = String(dealer).trim().toUpperCase();
  if (!["N", "E", "S", "W"].includes(s)) throw new Error("dealer must be N, E, S or W.");
  return s;
}

function normalizeAuction(auction) {
  if (auction == null) return [];
  const tokens = Array.isArray(auction)
    ? [...auction]
    : String(auction).trim().split(/[\s,]+/).filter(Boolean);
  while (tokens.length && ["?", "...", "…"].includes(String(tokens[tokens.length - 1]).trim())) {
    tokens.pop();
  }
  if (tokens.some((t) => ["?", "...", "…"].includes(String(t).trim()))) {
    throw new Error('Only a trailing "?" placeholder is allowed in auction.');
  }
  return tokens.map((t) => parseCall(String(t)));
}

export function chooseCall(ctx) {
  const legal = legalCalls(ctx.state);
  const legalKeys = new Set(legal.map(callToString));
  const matches = [];

  for (const r of RULES) {
    if (!r.when(ctx)) continue;
    let call;
    try {
      call = r.call(ctx);
    } catch {
      continue;
    }
    if (!call) continue;
    if (!legalKeys.has(callToString(call))) continue;
    matches.push({
      call,
      rule: r.id,
      why: typeof r.why === "function" ? r.why(ctx) : r.why,
    });
  }

  const seen = new Set();
  const unique = matches.filter((m) => {
    const key = callToString(m.call);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  if (!unique.length) {
    return {
      call: { ...PASS },
      rule: "fallback-pass",
      why: "没有可用的合法叫品，选择 Pass",
      alternatives: [],
    };
  }

  return {
    call: unique[0].call,
    rule: unique[0].rule,
    why: unique[0].why,
    alternatives: unique
      .filter((m) => m.rule !== "fallback-pass")
      .slice(1, 4)
      .map((m) => ({
        call: callToString(m.call),
        rule: m.rule,
        explanation: m.why,
      })),
  };
}

export function suggestCall(input) {
  const {
    dealer = "N",
    vul = "None",
    seat = null,
    hand,
    auction = [],
    system = "sayc-lite",
  } = input ?? {};

  if (!hand) throw new Error("hand is required, e.g. \"AKQ32.K4.QJ5.982\".");
  const sys = String(system ?? "sayc-lite").trim().toLowerCase();
  if (!["sayc-lite", "sayc"].includes(sys)) {
    throw new Error('Only "sayc-lite" is supported for now.');
  }

  const d = normalizeDealer(dealer);
  const v = normalizeVul(vul);
  const parsedHand = typeof hand === "string" ? parseHand(hand) : hand;
  const features = evaluateHand(parsedHand);
  const calls = normalizeAuction(auction);
  const state = replayAuction(d, calls);

  if (state.closed) {
    throw new Error(
      "Auction is already closed (three passes after a bid, or four initial passes); there is no call to make."
    );
  }

  const currentSeat = state.turn;
  if (seat != null) {
    const s = String(seat).trim().toUpperCase();
    if (!["N", "E", "S", "W"].includes(s)) throw new Error("seat must be N, E, S or W.");
    if (s !== currentSeat) {
      throw new Error(`It is ${currentSeat}'s turn, not ${s}'s. Check dealer and auction order.`);
    }
  }

  const ctx = buildContext(parsedHand, features, state, currentSeat);
  const decision = chooseCall(ctx);

  return {
    seat: currentSeat,
    dealer: d,
    vul: v,
    turn: currentSeat,
    hand: {
      hcp: features.hcp,
      controls: features.controls,
      shape: features.shape,
      shapeText: features.shapeText,
      balanced: features.balanced,
    },
    auction: {
      dealer: d,
      calls: state.calls.map(callToString),
      turn: currentSeat,
      closed: false,
    },
    call: callToString(decision.call),
    rule: decision.rule,
    explanation: decision.why,
    alternatives: decision.alternatives ?? [],
  };
}

export function formatSuggestion(result) {
  const lines = [
    `Seat ${result.seat} | dealer ${result.dealer} | vul ${result.vul}`,
    `Hand: ${result.hand.shapeText} (${result.hand.hcp} HCP${result.hand.balanced ? ", balanced" : ""})`,
    `Recommended call: ${result.call}`,
    `Rule: ${result.rule}`,
    `Why: ${result.explanation}`,
  ];
  if (result.alternatives.length) {
    lines.push("Alternatives:");
    for (const alt of result.alternatives) {
      lines.push(`  ${alt.call} — ${alt.explanation} [${alt.rule}]`);
    }
  }
  return lines.join("\n");
}
