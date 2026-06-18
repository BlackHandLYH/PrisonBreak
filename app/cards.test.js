import test from "node:test";
import assert from "node:assert/strict";
import {
  CARD_TAGS,
  CARD_TAG_VISUALS,
  CARD_RARITIES,
  CARD_RARITY_VISUALS,
  CARD_DEFINITIONS,
  compareCardTagSequences,
  compareCardsByTagOrder,
  BIG_STRIDE_CHARGE,
  SPRINT_MAX_STEPS,
  BASE_ROOM_CARD_CHANCE,
  MAX_NIMBLE_HANDS_LAYERS,
  GAMBLE_LIFE_OUTCOMES,
  INNATE_CARD_IDS,
  ORDINARY_CARD_IDS,
  SETUP_INNATE_CARD_IDS,
  createRoomCardAssignments,
  drawUnlimitedCard,
  drawCardByTag,
  effectiveCardCost,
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
  "navigationScout",
  "rest",
  "bigStride",
  "emergencyEvade",
  "oracleNetwork",
  "displacementBeacon",
  "displacementTeleport",
  "hiddenPocket",
  "creativeMode",
  "neverEmpty",
  "clearGoal",
  "perseverance",
  "loadedDice",
  "cardMaster",
  "wallSpoon",
  "dashScout",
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
  "gambleLife",
  "flashBomb",
  "chargedLeap",
  "dragonDrill",
  "reforger",
  "cardboardBox",
  "buildJail",
  "lastingCompass",
  "antiGravity",
  "photonArchitect",
  "cheatTime",
  "wisdomEye"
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
    "perseverance",
    "cardMaster"
  ]);
  assert.deepEqual(INNATE_CARD_IDS, [
    "rest",
    "bigStride",
    "emergencyEvade",
    "oracleNetwork",
    "displacementBeacon",
    "displacementTeleport",
    "hiddenPocket",
    "creativeMode",
    "neverEmpty",
    "clearGoal",
    "perseverance",
    "loadedDice",
    "cardMaster"
  ]);
  assert.equal(ORDINARY_CARD_IDS.includes("backpackExpansion"), true);
  assert.equal(CARD_DEFINITIONS.hiddenTunnel.uniqueRoomCard, true);
  assert.equal(CARD_DEFINITIONS.gambleLife.generatedOnly, true);
  assert.equal(CARD_DEFINITIONS.artificialSun.cost, 6);
  assert.equal(CARD_DEFINITIONS.vipPassage.cost, 5);
  assert.equal(CARD_DEFINITIONS.starMap.cost, 2);
  assert.equal(CARD_DEFINITIONS.undergroundNetwork.target, "anyRevealedJail");
  assert.equal(CARD_DEFINITIONS.emergencyEvade.target, "passive");
  assert.equal(CARD_DEFINITIONS.oracleNetwork.target, "anyRevealedJail");
  assert.equal(CARD_DEFINITIONS.displacementTeleport.cost, 0);
  assert.equal(CARD_DEFINITIONS.displacementTeleport.name, "传送就绪");
  assert.match(CARD_DEFINITIONS.displacementBeacon.description, /真眼/);
  assert.match(CARD_DEFINITIONS.displacementTeleport.description, /新一天开始/);
  assert.equal(CARD_DEFINITIONS.jumpJoker.weight, 6);
  assert.equal(CARD_DEFINITIONS.chisel.weight, 14);
  assert.equal(CARD_DEFINITIONS.dashScout.name, "精准弹幕");
  assert.match(CARD_DEFINITIONS.dashScout.nameSource, /伊泽瑞尔/);
  assert.equal(CARD_DEFINITIONS.chargedLeap.weight, 4);
  assert.equal(CARD_DEFINITIONS.dragonDrill.cost, 5);
  assert.equal(CARD_DEFINITIONS.reforger.uses, 3);
  assert.equal(CARD_DEFINITIONS.cardboardBox.weight, 2);
  assert.equal(CARD_DEFINITIONS.buildJail.target, "revealedFourOpen");
  assert.equal(CARD_DEFINITIONS.creativeMode.target, "withinFiveAny");
  assert.equal(CARD_DEFINITIONS.loadedDice.passive, true);
  assert.equal(CARD_DEFINITIONS.lastingCompass.weight, 2);
  assert.equal(CARD_DEFINITIONS.antiGravity.weight, 4);
  assert.equal(CARD_DEFINITIONS.photonArchitect.weight, 2);
  assert.equal(CARD_DEFINITIONS.cheatTime.weight, 6);
  assert.equal(CARD_DEFINITIONS.wisdomEye.weight, 3);
  assert.equal(SPRINT_MAX_STEPS, 5);
  assert.match(CARD_DEFINITIONS.sprint.description, /至多移动 5 格/);
  assert.equal(CARD_DEFINITIONS.reassemble.cost, 0);
  assert.equal(CARD_DEFINITIONS.rest.setupSelectable, undefined);
  assert.equal(CARD_DEFINITIONS.bigStride.setupSelectable, true);
});

test("every card has one or more recognized function tags", () => {
  for (const [cardId, card] of Object.entries(CARD_DEFINITIONS)) {
    assert.ok(card.tags.length > 0, `${cardId} should have at least one tag`);
    assert.equal(card.tags[0], card.primaryTag, `${cardId} should list its primary tag first`);
    assert.ok(CARD_TAG_VISUALS[card.primaryTag], `${cardId} should have primary tag visuals`);
    assert.ok(card.nameSource?.length > 0, `${cardId} should document its name source`);
    assert.match(
      card.nameSource,
      /《(?:英雄联盟|守望先锋|我的世界|炉石传说)》/,
      `${cardId} should use a popular game reference`
    );
    for (const tag of card.tags) {
      assert.ok(CARD_TAGS.includes(tag), `${cardId} has unknown tag ${tag}`);
    }
    if (card.innate) {
      assert.equal(card.primaryTag, "固有");
      assert.ok(card.tags.includes("固有"));
    }
  }

  assert.ok(CARD_DEFINITIONS.wallSpoon.tags.includes("移动"));
  assert.ok(CARD_DEFINITIONS.artificialSun.tags.includes("揭示"));
  assert.ok(CARD_DEFINITIONS.reassemble.tags.includes("改造"));
  assert.ok(CARD_DEFINITIONS.goodBehavior.tags.includes("时间"));
  assert.ok(CARD_DEFINITIONS.balanceThis.tags.includes("手牌"));
  assert.ok(CARD_DEFINITIONS.homeNavigation.tags.includes("避险"));
  assert.ok(CARD_DEFINITIONS.inversion.tags.includes("定位"));
  assert.ok(CARD_DEFINITIONS.gambleLife.tags.includes("赌博"));
  assert.deepEqual(CARD_DEFINITIONS.gambleLife.tags, ["赌博"]);
  assert.deepEqual(CARD_DEFINITIONS.dragonDrill.tags, ["揭示", "改造", "定位"]);
  assert.deepEqual(CARD_DEFINITIONS.antiGravity.tags, ["移动", "时间"]);
  assert.deepEqual(CARD_DEFINITIONS.photonArchitect.tags, ["改造", "手牌", "时间"]);
  assert.ok(CARD_DEFINITIONS.wonderJourney.tags.includes("赌博"));
  assert.ok(CARD_DEFINITIONS.sprint.tags.includes("赌博"));
  assert.ok(CARD_DEFINITIONS.dashScout.tags.includes("赌博"));
  assert.ok(CARD_DEFINITIONS.reforger.tags.includes("赌博"));
});

test("card rarity follows weight bands with explicit legendary overrides", () => {
  assert.deepEqual(CARD_RARITIES, ["常见", "稀有", "传奇"]);
  assert.equal(Object.keys(CARD_RARITY_VISUALS).length, 3);
  assert.equal(CARD_DEFINITIONS.chisel.rarity, "常见");
  assert.equal(CARD_DEFINITIONS.conjure.rarity, "稀有");
  assert.equal(CARD_DEFINITIONS.vipPassage.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.hiddenTunnel.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.gambleLife.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.wallSpoon.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.chargedLeap.rarity, "稀有");
  assert.equal(CARD_DEFINITIONS.dragonDrill.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.reforger.rarity, "常见");
  assert.equal(CARD_DEFINITIONS.cardboardBox.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.buildJail.rarity, "稀有");
  assert.equal(CARD_DEFINITIONS.lastingCompass.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.antiGravity.rarity, "稀有");
  assert.equal(CARD_DEFINITIONS.photonArchitect.rarity, "传奇");
  assert.equal(CARD_DEFINITIONS.cheatTime.rarity, "常见");
  assert.equal(CARD_DEFINITIONS.wisdomEye.rarity, "稀有");
  for (const card of Object.values(CARD_DEFINITIONS).filter((candidate) => candidate.innate)) {
    assert.equal(card.rarity, "传奇");
  }
});

test("card tag ordering prioritizes primary matches and then compares later tags", () => {
  assert.ok(compareCardTagSequences(["固有"], ["移动"]) < 0);
  assert.ok(compareCardTagSequences(["移动"], ["揭示"]) < 0);
  assert.ok(compareCardTagSequences(["揭示"], ["改造"]) < 0);

  const primaryMove = { primaryTag: "移动", tags: ["移动", "手牌"] };
  const secondaryMove = { primaryTag: "定位", tags: ["定位", "移动"] };
  assert.ok(compareCardsByTagOrder(primaryMove, secondaryMove, "移动") < 0);

  const moveReveal = { primaryTag: "移动", tags: ["移动", "揭示"] };
  const moveHand = { primaryTag: "移动", tags: ["移动", "手牌"] };
  assert.ok(compareCardsByTagOrder(moveReveal, moveHand, "all") < 0);
  assert.ok(compareCardsByTagOrder(moveReveal, moveHand, "移动") < 0);
});

test("nimble hands adds fifteen percent per layer and caps at three layers", () => {
  assert.equal(BASE_ROOM_CARD_CHANCE, 0.5);
  assert.equal(MAX_NIMBLE_HANDS_LAYERS, 3);
  assert.equal(roomCardFindChance(0), 0.5);
  assert.equal(roomCardFindChance(1), 0.65);
  assert.equal(roomCardFindChance(2), 0.8);
  assert.equal(roomCardFindChance(3), 0.95);
  assert.equal(roomCardFindChance(9), 0.95);
  assert.equal(roomCardFindChance(-1), 0.5);
});

test("dynamic card costs follow movement inversion, construction discount, and hand discount", () => {
  assert.equal(
    effectiveCardCost(CARD_DEFINITIONS.directedTeleport, { antiGravity: true }),
    0
  );
  assert.equal(
    effectiveCardCost(CARD_DEFINITIONS.insideOutside, { antiGravity: true }),
    1
  );
  assert.equal(
    effectiveCardCost(CARD_DEFINITIONS.buildJail, { photonArchitect: true }),
    1
  );
  assert.equal(
    effectiveCardCost(CARD_DEFINITIONS.buildJail, {
      photonArchitect: true,
      ordinaryHandDiscount: 1,
      isOrdinaryHand: true
    }),
    0
  );
  assert.equal(
    effectiveCardCost(CARD_DEFINITIONS.rest, {
      ordinaryHandDiscount: 1,
      isOrdinaryHand: false
    }),
    1
  );
});

test("tag-specific generation only returns eligible room cards", () => {
  for (let index = 0; index < 20; index += 1) {
    const cardId = drawCardByTag("改造", () => index / 20);
    assert.ok(CARD_DEFINITIONS[cardId].tags.includes("改造"));
    assert.ok(CARD_DEFINITIONS[cardId].weight > 0);
    assert.equal(CARD_DEFINITIONS[cardId].innate, undefined);
  }
});

test("big stride recharges after five successful regular moves", () => {
  assert.equal(BIG_STRIDE_CHARGE, 5);
  assert.deepEqual(advanceBigStrideCharge(false, 0), { ready: false, progress: 1 });
  assert.deepEqual(advanceBigStrideCharge(false, 1), { ready: false, progress: 2 });
  assert.deepEqual(advanceBigStrideCharge(false, 2), { ready: false, progress: 3 });
  assert.deepEqual(advanceBigStrideCharge(false, 3), { ready: false, progress: 4 });
  assert.deepEqual(advanceBigStrideCharge(false, 4), { ready: true, progress: 0 });
  assert.deepEqual(advanceBigStrideCharge(true, 2), { ready: true, progress: 0 });
});

test("inspection capture always discards ordinary hand under the current innate set", () => {
  const hand = ["chisel", "hack", "cloak"];
  assert.deepEqual(resolveCaughtHand(hand, "bigStride", () => 0), {
    hand: [],
    retainedCount: 0
  });
  assert.deepEqual(resolveCaughtHand(hand, "hiddenPocket", () => 0), {
    hand: [],
    retainedCount: 0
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

test("gamble life uses equal common outcomes and one one-percent jackpot", () => {
  const commonOutcomes = GAMBLE_LIFE_OUTCOMES.slice(0, -1);
  const commonChance = 0.99 / commonOutcomes.length;
  for (let index = 0; index < commonOutcomes.length; index += 1) {
    assert.equal(
      gambleLifeOutcome(() => index * commonChance + commonChance / 2),
      commonOutcomes[index]
    );
  }
  assert.equal(gambleLifeOutcome(() => 0.995), "gainHiddenTunnel");
  assert.equal(gambleLifeOutcome(() => 0.01, true), "fillHand");
  assert.equal(gambleLifeOutcome(() => 0.94, true), "revealNearby");
  assert.equal(gambleLifeOutcome(() => 0.96, true), "gainHiddenTunnel");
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

test("all player-facing card names are unique game-meme style names", () => {
  const names = Object.values(CARD_DEFINITIONS).map((card) => card.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(names.every((name) => name.length >= 2));
});
