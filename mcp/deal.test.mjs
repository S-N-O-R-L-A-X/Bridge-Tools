import test from "node:test";
import assert from "node:assert/strict";
import { dealHands } from "./dealCore.js";

const SUITS = ["S", "H", "D", "C"];

function normalizeHand(hand) {
  return SUITS.map((suit) =>
    hand.hand[suit]
      .map((rank) => (rank === "10" ? "T" : rank))
      .sort()
      .join("")
  ).join(".");
}

function pbnGroups(pbn) {
  return pbn
    .replace(/^N:/, "")
    .split(" ")
    .map((group) =>
      group
        .split(".")
        .map((ranks) => ranks.split("").sort().join(""))
        .join(".")
    );
}

test("deal_hands PBN lists hands clockwise N,E,S,W", () => {
  const [board] = dealHands(1, {});
  assert.deepEqual(
    pbnGroups(board.pbn),
    [board.N, board.E, board.S, board.W].map(normalizeHand)
  );
});

test("deal_hands honors South HCP and heart length constraints", () => {
  const boards = dealHands(20, {
    S: {
      points: [12, 37],
      ambiguousShape: [[0, 13], [2, 13], [0, 13], [0, 13]],
    },
  });

  for (const board of boards) {
    assert.ok(board.S.points >= 12, `South has ${board.S.points} HCP`);
    assert.ok(board.S.shape.H >= 2, `South has ${board.S.shape.H} hearts`);
  }
});
