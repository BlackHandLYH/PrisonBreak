import test from "node:test";
import assert from "node:assert/strict";
import {
  CARD_DEFINITIONS,
  SETUP_INNATE_CARD_IDS
} from "./cards.js";
import {
  createBoardTemplates,
  simulateGame
} from "./simulation-core.js";

const template = createBoardTemplates({ count: 1, seed: 13579 })[0];

test("headless simulation is deterministic for the same board, seed, and innate card", () => {
  const first = simulateGame(template, {
    seed: 24680,
    innateCardId: "bigStride",
    trace: true
  });
  const second = simulateGame(template, {
    seed: 24680,
    innateCardId: "bigStride",
    trace: true
  });
  assert.deepEqual(second, first);
});

test("every selectable innate card can complete multiple simulated games", () => {
  let seed = 30000;
  for (const innateCardId of SETUP_INNATE_CARD_IDS) {
    for (let repeat = 0; repeat < 3; repeat += 1) {
      const game = simulateGame(template, {
        seed: seed += 1,
        innateCardId
      });
      assert.equal(game.innateCardId, innateCardId);
      assert.equal(game.won || game.resultMethod !== null, true);
      assert.ok(game.actions > 0 && game.actions < 3000);
      assert.ok(game.day >= 1);
      assert.ok(game.roomsEntered >= 1);
      for (const cardId of [
        ...Object.keys(game.acquired),
        ...Object.keys(game.used)
      ]) {
        assert.ok(CARD_DEFINITIONS[cardId], `unknown simulated card ${cardId}`);
      }
    }
  }
});

test("simulation accounting keeps search and hand metrics non-negative", () => {
  const game = simulateGame(template, {
    seed: 97531,
    innateCardId: "neverEmpty"
  });
  assert.ok(game.searchAttempts >= game.searchSuccesses);
  assert.ok(game.searchAttempts >= game.searchMisses);
  assert.ok(game.cardsLostToCapture >= 0);
  assert.ok(game.endHand >= 0);
  assert.ok(game.peakHandLimit >= 5 && game.peakHandLimit <= 8);
});
