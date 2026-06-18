import test from "node:test";
import assert from "node:assert/strict";
import {
  CARD_TAGS,
  CARD_DEFINITIONS,
  BASE_ROOM_CARD_CHANCE,
  GAMBLE_LIFE_OUTCOMES,
  INNATE_CARD_IDS,
  ORDINARY_CARD_IDS,
  SETUP_INNATE_CARD_IDS,
  createRoomCardAssignments,
  drawUnlimitedCard,
  gambleLifeOutcome,
  roomCardFindChance,
  advanceBigStrideCharge,
  resolveCaughtHand,
  resolveRoomCardPickup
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
  "autoCruise",
  "rest",
  "bigStride",
  "emergencyEvade",
  "displacementBeacon",
  "displacementTeleport",
  "hiddenPocket",
  "neverEmpty",
  "clearGoal",
  "mightyMiracle",
  "cardMaster",
  "wallSpoon",
  "spinScout",
  "jumpJoker",
  "undergroundNetwork",
  "vipPassage",
  "hiddenTunnel",
  "wonderJourney",
  "artificialSun",
  "inversion",
  "reassemble",
  "notDeadEnd",
  "vacuum",
  "goodBehavior",
  "surrender",
  "backpackExpansion",
  "desperateSprint",
  "starMap",
  "searchTechnique",
  "disguiseQueen",
  "balanceThis",
  "gamblingAbyss",
  "gambleLife"
];

test("the card pool contains every requested card", () => {
  assert.deepEqual(Object.keys(CARD_DEFINITIONS), EXPECTED_CARDS);
  assert.equal(CARD_DEFINITIONS.rest.reusable, true);
  assert.deepEqual(SETUP_INNATE_CARD_IDS, [
    "bigStride",
    "emergencyEvade",
    "displacementBeacon",
    "hiddenPocket",
    "neverEmpty",
    "clearGoal",
    "mightyMiracle",
    "cardMaster"
  ]);
  assert.deepEqual(INNATE_CARD_IDS, [
    "rest",
    "bigStride",
    "emergencyEvade",
    "displacementBeacon",
    "displacementTeleport",
    "hiddenPocket",
    "neverEmpty",
    "clearGoal",
    "mightyMiracle",
    "cardMaster"
  ]);
  assert.equal(ORDINARY_CARD_IDS.includes("backpackExpansion"), true);
  assert.equal(CARD_DEFINITIONS.hiddenTunnel.uniqueRoomCard, true);
  assert.equal(CARD_DEFINITIONS.gambleLife.generatedOnly, true);
  assert.equal(CARD_DEFINITIONS.artificialSun.cost, 6);
  assert.equal(CARD_DEFINITIONS.vipPassage.cost, 5);
  assert.equal(CARD_DEFINITIONS.rest.setupSelectable, undefined);
  assert.equal(CARD_DEFINITIONS.bigStride.setupSelectable, true);
});

test("every card has one or more recognized function tags", () => {
  for (const [cardId, card] of Object.entries(CARD_DEFINITIONS)) {
    assert.ok(card.tags.length > 0, `${cardId} should have at least one tag`);
    for (const tag of card.tags) {
      assert.ok(CARD_TAGS.includes(tag), `${cardId} has unknown tag ${tag}`);
    }
  }

  assert.ok(CARD_DEFINITIONS.wallSpoon.tags.includes("移动"));
  assert.ok(CARD_DEFINITIONS.artificialSun.tags.includes("揭示"));
  assert.ok(CARD_DEFINITIONS.reassemble.tags.includes("改造"));
  assert.ok(CARD_DEFINITIONS.goodBehavior.tags.includes("时间"));
  assert.ok(CARD_DEFINITIONS.balanceThis.tags.includes("手牌"));
});

test("room card chance combines passive and temporary bonuses up to one hundred percent", () => {
  assert.equal(BASE_ROOM_CARD_CHANCE, 0.5);
  assert.equal(roomCardFindChance("rest"), 0.5);
  assert.equal(roomCardFindChance("neverEmpty"), 0.75);
  assert.equal(roomCardFindChance("neverEmpty", 0.25), 1);
  assert.equal(roomCardFindChance("rest", 0.75), 1);
});

test("big stride recharges after three successful regular moves", () => {
  assert.deepEqual(advanceBigStrideCharge(false, 0), { ready: false, progress: 1 });
  assert.deepEqual(advanceBigStrideCharge(false, 1), { ready: false, progress: 2 });
  assert.deepEqual(advanceBigStrideCharge(false, 2), { ready: true, progress: 0 });
  assert.deepEqual(advanceBigStrideCharge(true, 2), { ready: true, progress: 0 });
});

test("inspection only retains old cards when hidden pocket is the selected innate card", () => {
  const hand = ["chisel", "hack", "cloak"];
  assert.deepEqual(resolveCaughtHand(hand, "bigStride", () => 0), {
    hand: [],
    retainedCount: 0
  });
  assert.deepEqual(resolveCaughtHand(hand, "hiddenPocket", () => 0), {
    hand: ["hack", "cloak"],
    retainedCount: 2
  });
  assert.deepEqual(hand, ["chisel", "hack", "cloak"]);
});

test("a found room card remains pending when the hand is full and can be collected later", () => {
  const cell = {
    cardId: "chisel",
    cardCollected: false,
    cardAvailable: false
  };

  assert.deepEqual(
    resolveRoomCardPickup(cell, { hasSpace: false, findChance: 1, random: () => 0 }),
    { status: "pending", cardId: "chisel", wasPending: false }
  );
  assert.equal(cell.cardCollected, true);
  assert.equal(cell.cardAvailable, true);
  assert.deepEqual(
    resolveRoomCardPickup(cell, { hasSpace: false }),
    { status: "pending", cardId: "chisel", wasPending: true }
  );
  assert.deepEqual(
    resolveRoomCardPickup(cell, { hasSpace: true }),
    { status: "collected", cardId: "chisel", wasPending: true }
  );
  assert.equal(cell.cardAvailable, false);
  assert.deepEqual(
    resolveRoomCardPickup(cell, { hasSpace: true }),
    { status: "resolved", cardId: null }
  );
});

test("a failed room search cannot be retried later", () => {
  const cell = {
    cardId: "chisel",
    cardCollected: false,
    cardAvailable: false
  };

  assert.deepEqual(
    resolveRoomCardPickup(cell, { hasSpace: true, findChance: 0, random: () => 0.5 }),
    { status: "missed", cardId: null }
  );
  assert.equal(cell.cardAvailable, false);
  assert.equal(resolveRoomCardPickup(cell, { hasSpace: true }).status, "resolved");
});

test("gamble life uses ten equal common outcomes and one one-percent jackpot", () => {
  for (let index = 0; index < 10; index += 1) {
    assert.equal(
      gambleLifeOutcome(() => index * 0.099 + 0.001),
      GAMBLE_LIFE_OUTCOMES[index]
    );
  }
  assert.equal(gambleLifeOutcome(() => 0.995), "gainHiddenTunnel");
});

test("room cards are fixed at setup with exactly one hidden tunnel", () => {
  const cards = createRoomCardAssignments(7351, () => 0.42);
  assert.equal(cards.length, 7351);
  assert.equal(cards.filter((cardId) => cardId === "hiddenTunnel").length, 1);
  assert.equal(cards.some((cardId) => INNATE_CARD_IDS.includes(cardId)), false);
  assert.equal(cards.includes("gambleLife"), false);
});

test("unlimited random cards exclude setup-only and unique cards", () => {
  for (let index = 0; index < 100; index += 1) {
    const cardId = drawUnlimitedCard(() => index / 100);
    assert.ok(EXPECTED_CARDS.includes(cardId));
    assert.equal(ORDINARY_CARD_IDS.includes(cardId), true);
    assert.notEqual(cardId, "hiddenTunnel");
    assert.notEqual(cardId, "gambleLife");
  }
});
