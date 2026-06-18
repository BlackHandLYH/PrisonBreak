import test from "node:test";
import assert from "node:assert/strict";
import {
  CARD_DEFINITIONS,
  createDeck,
  drawDeckCard,
  drawUnlimitedCard
} from "./cards.js";

const EXPECTED_CARDS = [
  "chisel",
  "conjure",
  "insideOutside",
  "hack",
  "excavate",
  "homeNavigation",
  "directedTeleport",
  "boldLeap",
  "sprint",
  "cloak",
  "lightAll",
  "autoCruise"
];

test("the rebuilt card pool contains exactly the twelve requested cards", () => {
  assert.deepEqual(Object.keys(CARD_DEFINITIONS), EXPECTED_CARDS);
  assert.equal(CARD_DEFINITIONS.chisel.cost, 0);
  assert.equal(CARD_DEFINITIONS.hack.cost, 1);
  assert.equal(CARD_DEFINITIONS.directedTeleport.cost, 2);
  assert.equal(CARD_DEFINITIONS.autoCruise.cost, 2);
});

test("the finite room deck contains the configured number of every card", () => {
  const deck = createDeck(() => 0.5);
  const expectedSize = Object.values(CARD_DEFINITIONS)
    .reduce((total, card) => total + card.deckCopies, 0);
  assert.equal(deck.length, expectedSize);

  const counts = Object.fromEntries(EXPECTED_CARDS.map((cardId) => [cardId, 0]));
  for (const cardId of deck) counts[cardId] += 1;
  for (const cardId of EXPECTED_CARDS) {
    assert.equal(counts[cardId], CARD_DEFINITIONS[cardId].deckCopies);
  }
});

test("ordinary room draws exhaust the finite deck", () => {
  const deck = createDeck(() => 0.25);
  const size = deck.length;
  for (let index = 0; index < size; index += 1) {
    assert.ok(drawDeckCard(deck));
  }
  assert.equal(drawDeckCard(deck), null);
});

test("unlimited draws remain available without a deck", () => {
  for (let index = 0; index < 100; index += 1) {
    assert.ok(EXPECTED_CARDS.includes(drawUnlimitedCard(() => index / 100)));
  }
});
