import {
  SIDES,
  DIRECTIONS,
  createBoard,
  chooseStartingJail,
  cellKey,
  hexDistance,
  neighborOf,
  groupForSide,
  allOpenSides,
  hasDeadEndPassage,
  edgeDistance,
  nearestEdgeSides,
  isCellInDirection,
  cellsWithinDistance,
  cellsBetweenDistanceTwo,
  findSmallestCycleInDirection,
  twoSegmentStraightRoutes
} from "./engine.js";
import {
  CARD_DEFINITIONS,
  SPRINT_MAX_STEPS,
  MAX_NIMBLE_HANDS_LAYERS,
  SETUP_INNATE_CARD_IDS,
  drawUnlimitedCard,
  drawCardByTag,
  effectiveCardCost,
  gambleLifeOutcome,
  roomCardFindChance,
  advanceBigStrideCharge,
  resolveCaughtHand
} from "./cards.js";

const INITIAL_MAX_DAYS = 10;
const INITIAL_HAND_LIMIT = 5;
const MAXIMUM_HAND_LIMIT = 8;
const ROUNDS_PER_DAY = 12;
const MAX_ACTIONS = 3000;
const DIRECTION_INDEX = Object.fromEntries(SIDES.map((side, index) => [side, index]));

function increment(record, key, amount = 1) {
  record[key] = (record[key] ?? 0) + amount;
}

export function mixSeed(seed, salt) {
  let value = (Number(seed) ^ Number(salt) ^ 0x9e3779b9) >>> 0;
  value = Math.imul(value ^ (value >>> 16), 0x21f0aaad);
  value = Math.imul(value ^ (value >>> 15), 0x735a2d97);
  return (value ^ (value >>> 15)) >>> 0;
}

export function createRng(seed) {
  let value = Number(seed) >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function hashText(seed, text) {
  let hash = seed >>> 0;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return mixSeed(hash, text.length);
}

function randomItem(values, random) {
  return values.length ? values[Math.floor(random() * values.length)] : null;
}

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function createBoardTemplates({
  count = 16,
  seed = 20260615,
  sideLength = 50,
  jailRatio = 0.1
} = {}) {
  const templates = [];
  for (let index = 0; index < count; index += 1) {
    const boardSeed = mixSeed(seed, index + 1);
    const board = createBoard(sideLength, jailRatio, createRng(boardSeed));
    const keys = [...board.cells.keys()];
    templates.push({
      id: index,
      seed: boardSeed,
      board,
      keys,
      jailKeySet: new Set(board.jailKeys)
    });
  }
  return templates;
}

function baseRoom(state, key) {
  return state.template.board.cells.get(key);
}

function roomAt(state, key) {
  return state.roomOverrides.get(key) ?? baseRoom(state, key);
}

function mutableRoom(state, key) {
  if (!state.roomOverrides.has(key)) {
    const source = baseRoom(state, key);
    state.roomOverrides.set(key, {
      q: source.q,
      r: source.r,
      roomType: source.roomType,
      groups: source.groups.map((group) => [...group])
    });
  }
  return state.roomOverrides.get(key);
}

function isJail(state, key) {
  return roomAt(state, key).roomType === "jail";
}

function openSides(state, key) {
  return [...new Set(roomAt(state, key).groups.flat())];
}

function traverseState(state, key, accessibleSides, side) {
  const room = roomAt(state, key);
  if (!accessibleSides.has(side) || groupForSide(room, side) === -1) return null;
  const neighbor = neighborOf(room, side);
  const targetKey = cellKey(neighbor.q, neighbor.r);
  if (!state.template.board.cells.has(targetKey)) return { escaped: true, side };
  const target = roomAt(state, targetKey);
  const entrySide = DIRECTIONS[side].opposite;
  const targetGroup = groupForSide(target, entrySide);
  if (targetGroup === -1) return null;
  return {
    escaped: false,
    side,
    targetKey,
    entrySide,
    accessibleSides: new Set(target.groups[targetGroup])
  };
}

function arrivalSides(state, targetKey, sourceKey) {
  const target = roomAt(state, targetKey);
  if (targetKey === sourceKey) return new Set(state.accessibleSides);
  const source = roomAt(state, sourceKey);
  const sourceSide = SIDES.find((side) => {
    const neighbor = neighborOf(target, side);
    return neighbor.q === source.q && neighbor.r === source.r;
  });
  const groupIndex = sourceSide ? groupForSide(target, sourceSide) : -1;
  if (groupIndex !== -1) return new Set(target.groups[groupIndex]);
  const groups = target.groups;
  if (!groups.length) return new Set();
  const fallback = groups[Math.floor(state.random() * groups.length)];
  return new Set(fallback);
}

function markRevealed(state, key) {
  state.revealed.add(key);
  checkInnateTaskCompletion(state);
}

function revealedJailProgress(state) {
  let progress = 0;
  for (const key of state.template.board.jailKeys) {
    if (!state.revealed.has(key)) continue;
    progress += state.entered.has(key) ? 2 : 1;
  }
  return progress;
}

function gamblingMissionActive(state) {
  return state.innateCardId === "perseverance" || state.innateCardId === "loadedDice";
}

function applyGambleStartOfDay(state) {
  if (!gamblingMissionActive(state)) return;
  const count = state.innateCardId === "loadedDice" ? state.handLimit : state.hand.length;
  state.stats.cardsDiscarded += state.hand.length;
  state.hand = [];
  for (let index = 0; index < count; index += 1) addCard(state, "gambleLife", "generated");
}

function checkInnateTaskCompletion(state) {
  if (!state.taskStats) return;
  if (state.innateCardId === "emergencyEvade" && revealedJailProgress(state) >= 8) {
    state.innateCardId = "oracleNetwork";
    for (const key of state.template.board.jailKeys) state.revealed.add(key);
  } else if (state.innateCardId === "hiddenPocket" && state.taskStats.modifiedRooms >= 10) {
    state.innateCardId = "creativeMode";
    state.taskStats.creativeModeCharge = 2;
  } else if (state.innateCardId === "perseverance" && state.taskStats.gamblingCardsUsed >= 10) {
    state.innateCardId = "loadedDice";
  }
}

function revealWisdomEyeRooms(state) {
  if (!state.wisdomEyeActive) return;
  let revealed = 0;
  for (const key of nearbyKeys(state, 2, (candidate) =>
    !state.revealed.has(candidate) && hasDeadEndPassage(roomAt(state, candidate))
  )) {
    markRevealed(state, key);
    revealed += 1;
  }
  state.wisdomEyeRevealed += revealed;
  if (state.wisdomEyeRevealed >= 10) state.wisdomEyeActive = false;
}

function extendVisionFrom(state, key) {
  const origin = baseRoom(state, key);
  const extendedSide = state.innateCardId === "clearGoal" ? state.hopeExitSide : null;
  const radius = extendedSide ? 5 : 4;
  for (const cell of cellsWithinDistance(state.template.board, origin, radius)) {
    const distance = hexDistance(origin, cell);
    if (distance <= 4 || (distance === 5 && isCellInDirection(origin, cell, extendedSide))) {
      state.visible.add(cellKey(cell.q, cell.r));
    }
  }
}

function rebuildVision(state) {
  state.visible.clear();
  for (const key of state.entered) extendVisionFrom(state, key);
}

function assignedRoomCard(state, key) {
  if (key === state.hiddenTunnelKey) return "hiddenTunnel";
  const roll = hashText(state.cardSeed, key) / 4294967296;
  return drawUnlimitedCard(() => roll);
}

function recordAcquire(state, cardId, source) {
  increment(state.stats.acquired, cardId);
  increment(state.stats.acquiredBySource[source], cardId);
  if (state.trace) state.trace.push(`D${state.day}.${state.turn} 获得 ${CARD_DEFINITIONS[cardId].name}（${source}）`);
}

function addCard(state, cardId, source = "generated") {
  if (state.hand.length >= state.handLimit) return false;
  state.hand.push(cardId);
  recordAcquire(state, cardId, source);
  state.stats.peakHand = Math.max(state.stats.peakHand, state.hand.length);
  return true;
}

function collectRoomCard(state, key) {
  if (state.pendingCards.has(key)) {
    if (state.hand.length >= state.handLimit) return null;
    const cardId = assignedRoomCard(state, key);
    state.pendingCards.delete(key);
    addCard(state, cardId, "room");
    return cardId;
  }
  if (state.searched.has(key)) return null;

  state.searched.add(key);
  state.stats.searchAttempts += 1;
  const chance = roomCardFindChance(
    state.nimbleHandsPermanentLayers + state.nimbleHandsTemporaryLayers
  );
  if (state.random() >= chance) {
    state.stats.searchMisses += 1;
    return null;
  }

  state.stats.searchSuccesses += 1;
  const cardId = assignedRoomCard(state, key);
  if (state.hand.length >= state.handLimit) {
    state.pendingCards.add(key);
    state.stats.pendingCreated += 1;
    return null;
  }
  addCard(state, cardId, "room");
  return cardId;
}

function enterRoom(state, targetKey, accessibleSides, { collect = true, movement = false } = {}) {
  const firstEntry = !state.entered.has(targetKey);
  state.positionKey = targetKey;
  state.accessibleSides = new Set(accessibleSides);
  state.revealed.add(targetKey);
  state.entered.add(targetKey);
  increment(state.visitCounts, targetKey);
  if (isJail(state, targetKey)) state.vestActive = false;
  if (state.compassActive) {
    const nearest = nearestEdgeSides(state.template.board, baseRoom(state, targetKey));
    if (!nearest.includes(state.hopeExitSide)) state.hopeExitSide = nearest[0];
  }
  extendVisionFrom(state, targetKey);
  if (movement) revealWisdomEyeRooms(state);

  if (firstEntry && collect) return collectRoomCard(state, targetKey);
  if (firstEntry && !collect) state.searched.add(targetKey);
  if (!firstEntry && collect && state.pendingCards.has(targetKey)) return collectRoomCard(state, targetKey);
  return null;
}

function enterByCard(state, cardId, targetKey, { collect = true } = {}) {
  const sourceKey = state.positionKey;
  const sides = CARD_DEFINITIONS[cardId].tags.includes("移动")
    ? arrivalSides(state, targetKey, sourceKey)
    : new Set(openSides(state, targetKey));
  state.stats.cardMoves += sourceKey === targetKey ? 0 : 1;
  return enterRoom(state, targetKey, sides, { collect, movement: true });
}

function collectPendingCurrent(state) {
  if (state.pendingCards.has(state.positionKey) && state.hand.length < state.handLimit) {
    collectRoomCard(state, state.positionKey);
  }
}

function nearestJailKey(state, fromKey, { revealedOnly = false, maximumDistance = Infinity } = {}) {
  const from = baseRoom(state, fromKey);
  let bestDistance = Infinity;
  let candidates = [];
  for (const key of state.template.board.jailKeys) {
    if (!isJail(state, key) || (revealedOnly && !state.revealed.has(key))) continue;
    const distance = hexDistance(from, baseRoom(state, key));
    if (distance > maximumDistance) continue;
    if (distance < bestDistance) {
      bestDistance = distance;
      candidates = [key];
    } else if (distance === bestDistance) {
      candidates.push(key);
    }
  }
  return randomItem(candidates, state.random);
}

function nearestUnrevealedJailKey(state) {
  const from = baseRoom(state, state.positionKey);
  let bestDistance = Infinity;
  let candidates = [];
  for (const key of state.template.board.jailKeys) {
    if (!isJail(state, key) || state.revealed.has(key)) continue;
    const distance = hexDistance(from, baseRoom(state, key));
    if (distance < bestDistance) {
      bestDistance = distance;
      candidates = [key];
    } else if (distance === bestDistance) {
      candidates.push(key);
    }
  }
  return randomItem(candidates, state.random);
}

function nearestUnrevealedRoomKey(state) {
  const origin = baseRoom(state, state.positionKey);
  const maximum = state.template.board.radius * 2;
  for (let distance = 1; distance <= maximum; distance += 1) {
    const candidates = [];
    for (let dq = -distance; dq <= distance; dq += 1) {
      const drValues = new Set([
        -distance,
        distance,
        -dq - distance,
        -dq + distance
      ]);
      for (const dr of drValues) {
        const cell = state.template.board.cells.get(cellKey(origin.q + dq, origin.r + dr));
        if (!cell || hexDistance(origin, cell) !== distance) continue;
        const key = cellKey(cell.q, cell.r);
        if (!state.revealed.has(key)) candidates.push(key);
      }
    }
    if (candidates.length) return randomItem(candidates, state.random);
  }
  return null;
}

function triggerCardMaster(state) {
  if (state.innateCardId !== "cardMaster") return;
  const targetKey = nearestUnrevealedRoomKey(state);
  if (targetKey) markRevealed(state, targetKey);
}

function activateHopeExit(state) {
  const sides = nearestEdgeSides(state.template.board, baseRoom(state, state.positionKey));
  state.hopeExitSide = randomItem(sides, state.random);
}

function applyStartOfDayInnateEffects(state) {
  applyGambleStartOfDay(state);
}

function cardIndex(state, cardId) {
  return state.hand.indexOf(cardId);
}

function removeCard(state, index, cardId) {
  state.hand.splice(index, 1);
  if (!CARD_DEFINITIONS[cardId].tags.includes("移动")) collectPendingCurrent(state);
}

function recordUse(state, cardId, innate = false) {
  if (innate) {
    increment(state.stats.innateUses, cardId);
  } else {
    increment(state.stats.used, cardId);
  }
  if (state.trace) state.trace.push(`D${state.day}.${state.turn} 使用 ${CARD_DEFINITIONS[cardId].name}`);
}

function currentHeading(state) {
  return state.hopeExitSide ?? state.explorationSide;
}

function sideAlignment(side, heading) {
  const difference = Math.abs(DIRECTION_INDEX[side] - DIRECTION_INDEX[heading]);
  const circular = Math.min(difference, 6 - difference);
  return circular === 0 ? 12 : circular === 1 ? 5 : circular === 2 ? -2 : -9;
}

function targetProgressScore(state, targetKey) {
  const current = baseRoom(state, state.positionKey);
  const target = baseRoom(state, targetKey);
  const heading = currentHeading(state);
  let score = isCellInDirection(current, target, heading) ? 9 : -3;
  if (!state.entered.has(targetKey)) score += 8;
  if (!state.revealed.has(targetKey)) score += 4;
  score -= (state.visitCounts[targetKey] ?? 0) * 4;
  if (state.turn >= 10 && state.revealed.has(targetKey) && isJail(state, targetKey)) score += 24;
  return score + state.random() * 2;
}

function bestTarget(state, keys) {
  let best = null;
  let bestScore = -Infinity;
  for (const key of keys) {
    if (!key || key === state.positionKey) continue;
    const score = targetProgressScore(state, key);
    if (score > bestScore) {
      best = key;
      bestScore = score;
    }
  }
  return best;
}

function nearbyKeys(state, maximumDistance, predicate = () => true) {
  const origin = baseRoom(state, state.positionKey);
  return cellsWithinDistance(state.template.board, origin, maximumDistance)
    .map((cell) => cellKey(cell.q, cell.r))
    .filter((key) => key !== state.positionKey && predicate(key));
}

function legalMoves(state) {
  return SIDES
    .map((side) => ({ side, result: traverseState(state, state.positionKey, state.accessibleSides, side) }))
    .filter(({ result }) => result);
}

function bestMove(state) {
  const moves = legalMoves(state);
  const escape = moves.find(({ result }) => result.escaped);
  if (escape) return escape;
  let best = null;
  let bestScore = -Infinity;
  for (const move of moves) {
    const score = sideAlignment(move.side, currentHeading(state))
      + targetProgressScore(state, move.result.targetKey);
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}

function sprintLength(state, side) {
  let key = state.positionKey;
  let accessible = state.accessibleSides;
  let count = 0;
  while (count < SPRINT_MAX_STEPS) {
    const result = traverseState(state, key, accessible, side);
    if (!result) break;
    count += 1;
    if (result.escaped) return { count, escaped: true };
    key = result.targetKey;
    accessible = result.accessibleSides;
  }
  return { count, escaped: false };
}

function shortestPath(state, targetKey, maximumStates = 500) {
  const startRoom = roomAt(state, state.positionKey);
  const queue = [];
  const parent = new Map();
  const visited = new Set();
  for (let groupIndex = 0; groupIndex < startRoom.groups.length; groupIndex += 1) {
    if (!startRoom.groups[groupIndex].some((side) => state.accessibleSides.has(side))) continue;
    const stateKey = `${state.positionKey}|${groupIndex}`;
    queue.push(stateKey);
    visited.add(stateKey);
    parent.set(stateKey, null);
  }

  for (let cursor = 0; cursor < queue.length && cursor < maximumStates; cursor += 1) {
    const routeState = queue[cursor];
    const divider = routeState.lastIndexOf("|");
    const key = routeState.slice(0, divider);
    const groupIndex = Number(routeState.slice(divider + 1));
    if (key === targetKey) {
      const path = [];
      let current = routeState;
      while (current) {
        path.push(current.slice(0, current.lastIndexOf("|")));
        current = parent.get(current);
      }
      return [...new Set(path.reverse())];
    }
    const room = roomAt(state, key);
    for (const side of room.groups[groupIndex]) {
      const result = traverseState(state, key, new Set(room.groups[groupIndex]), side);
      if (!result || result.escaped) continue;
      const targetRoom = roomAt(state, result.targetKey);
      const nextGroup = groupForSide(targetRoom, result.entrySide);
      const nextState = `${result.targetKey}|${nextGroup}`;
      if (visited.has(nextState)) continue;
      visited.add(nextState);
      parent.set(nextState, routeState);
      queue.push(nextState);
    }
  }
  return null;
}

function randomRevealedKey(state, predicate = () => true) {
  return randomItem([...state.revealed].filter((key) => key !== state.positionKey && predicate(key)), state.random);
}

function actionForCard(state, cardId, index) {
  const pressure = state.hand.length >= state.handLimit ? 24 : state.hand.length >= state.handLimit - 1 ? 10 : 0;
  const costPenalty = simulationCardCost(state, cardId, true) * 3;
  const baseScore = 35 + pressure - costPenalty + state.random() * 5;
  const currentIsJail = isJail(state, state.positionKey);

  if (cardId === "gambleLife") return { type: "card", cardId, index, score: 1000 };
  if (cardId === "hiddenTunnel") {
    return state.turn === 1 ? { type: "card", cardId, index, score: 1000 } : null;
  }
  if (cardId === "insideOutside") {
    if (!state.hopeExitSide) return { type: "card", cardId, index, score: 92 };
    const targetKey = bestTarget(
      state,
      [...state.revealed].filter((key) =>
        key !== state.positionKey
        && isCellInDirection(baseRoom(state, state.positionKey), baseRoom(state, key), state.hopeExitSide)
      )
    );
    return targetKey ? { type: "card", cardId, index, targetKey, score: 62 + pressure } : null;
  }
  if (cardId === "chisel") {
    const keys = nearbyKeys(state, 1, (key) => !state.revealed.has(key));
    const targetKey = bestTarget(state, keys);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 48 + pressure } : null;
  }
  if (cardId === "conjure") {
    return state.hand.length <= state.handLimit - 2
      ? { type: "card", cardId, index, score: 67 }
      : null;
  }
  if (cardId === "hack") {
    const candidates = [...state.revealed].filter((key) =>
      roomAt(state, key).roomType === "passage" && openSides(state, key).length < 6
    );
    const targetKey = legalMoves(state).length <= 1 && candidates.includes(state.positionKey)
      ? state.positionKey
      : bestTarget(state, candidates);
    return targetKey ? { type: "card", cardId, index, targetKey, score: baseScore + 4 } : null;
  }
  if (cardId === "excavate") {
    const candidates = [...state.revealed].filter((key) => roomAt(state, key).groups.length > 1);
    const targetKey = candidates.includes(state.positionKey) ? state.positionKey : bestTarget(state, candidates);
    return targetKey ? { type: "card", cardId, index, targetKey, score: baseScore + 5 } : null;
  }
  if (cardId === "homeNavigation") {
    const targetKey = nearestUnrevealedJailKey(state);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 45 + pressure } : null;
  }
  if (cardId === "directedTeleport") {
    const targetKey = bestTarget(state, [...state.revealed]);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 55 + pressure } : null;
  }
  if (cardId === "boldLeap") {
    const targetKey = bestTarget(state, nearbyKeys(state, 4, (key) => !state.revealed.has(key)));
    return targetKey ? { type: "card", cardId, index, targetKey, score: 61 + pressure } : null;
  }
  if (cardId === "sprint") {
    let best = null;
    for (const { side } of legalMoves(state)) {
      const length = sprintLength(state, side);
      const score = 49 + length.count * 6 + (length.escaped ? 500 : 0)
        + sideAlignment(side, currentHeading(state));
      if (!best || score > best.score) best = { type: "card", cardId, index, side, score };
    }
    return best;
  }
  if (cardId === "cloak") {
    return !currentIsJail && !state.grassActive && state.turn >= 8
      ? { type: "card", cardId, index, score: 88 }
      : { type: "card", cardId, index, score: 25 + pressure };
  }
  if (cardId === "lightAll") {
    const unrevealed = nearbyKeys(state, 2, (key) => !state.revealed.has(key)).length;
    return unrevealed >= 4 ? { type: "card", cardId, index, score: 43 + unrevealed / 2 + pressure } : null;
  }
  if (cardId === "navigationScout") {
    const targetKey = bestTarget(state, nearbyKeys(state, 4, (key) => !state.revealed.has(key)));
    return targetKey ? { type: "card", cardId, index, targetKey, score: 43 + pressure } : null;
  }
  if (cardId === "wallSpoon" || cardId === "notDeadEnd") {
    if (cardId === "notDeadEnd" && legalMoves(state).length !== 1) return null;
    const targetKey = bestTarget(state, nearbyKeys(state, 1));
    const stuckBonus = legalMoves(state).length <= 1 ? 30 : 0;
    return targetKey ? { type: "card", cardId, index, targetKey, score: 47 + stuckBonus + pressure } : null;
  }
  if (cardId === "dashScout") {
    const move = bestMove(state);
    return move ? { type: "card", cardId, index, side: move.side, score: 42 + pressure } : null;
  }
  if (cardId === "spinScout") {
    return { type: "card", cardId, index, side: currentHeading(state), score: 39 + pressure };
  }
  if (cardId === "jumpJoker") {
    const targetKey = bestTarget(
      state,
      nearbyKeys(state, 2, (key) =>
        hexDistance(baseRoom(state, state.positionKey), baseRoom(state, key)) === 2
        && state.revealed.has(key)
      )
    );
    return targetKey ? { type: "card", cardId, index, targetKey, score: 54 + pressure } : null;
  }
  if (cardId === "undergroundNetwork") {
    if (!currentIsJail) return null;
    const targetKey = bestTarget(
      state,
      [...state.revealed].filter((key) => key !== state.positionKey && isJail(state, key))
    );
    return targetKey ? { type: "card", cardId, index, targetKey, score: 46 + pressure } : null;
  }
  if (cardId === "vipPassage") {
    const targetKey = bestTarget(state, [...state.visible]);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 52 + pressure } : null;
  }
  if (cardId === "wonderJourney") {
    return { type: "card", cardId, index, score: state.day >= 7 ? 66 : 35 + pressure };
  }
  if (cardId === "artificialSun") {
    const unrevealed = [...state.visible].filter((key) => !state.revealed.has(key)).length;
    return unrevealed >= 20
      ? { type: "card", cardId, index, score: 45 + Math.min(20, unrevealed / 5) + pressure }
      : null;
  }
  if (cardId === "inversion") {
    const current = baseRoom(state, state.positionKey);
    const targetKey = cellKey(-current.q, -current.r);
    return state.template.board.cells.has(targetKey)
      ? { type: "card", cardId, index, targetKey, score: state.day >= 5 ? 58 : 38 + pressure }
      : null;
  }
  if (cardId === "reassemble") {
    const candidates = [...state.revealed].filter((key) => openSides(state, key).length > 1);
    const targetKey = randomItem(candidates, state.random);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 26 + pressure } : null;
  }
  if (cardId === "vacuum") {
    const searchable = nearbyKeys(state, 2, (key) =>
      state.revealed.has(key) && (!state.searched.has(key) || state.pendingCards.has(key))
    ).length;
    return searchable >= 2 ? { type: "card", cardId, index, score: 48 + searchable * 3 + pressure } : null;
  }
  if (cardId === "goodBehavior") {
    return currentIsJail && state.hand.length === 1
      ? { type: "card", cardId, index, score: 76 + pressure }
      : null;
  }
  if (cardId === "surrender") {
    return !currentIsJail && state.turn >= 9
      ? { type: "card", cardId, index, score: 120 }
      : { type: "card", cardId, index, score: 30 + pressure };
  }
  if (cardId === "backpackExpansion") {
    return state.handLimit < MAXIMUM_HAND_LIMIT
      ? { type: "card", cardId, index, score: 65 + pressure }
      : null;
  }
  if (cardId === "desperateSprint") {
    const targetKey = bestTarget(state, nearbyKeys(state, Math.max(1, state.hand.length)));
    return targetKey ? { type: "card", cardId, index, targetKey, score: 54 + state.hand.length * 2 } : null;
  }
  if (cardId === "starMap") {
    const candidates = [...state.visible].filter((key) => !state.revealed.has(key)).length;
    return candidates >= 5 ? { type: "card", cardId, index, score: 42 + pressure } : null;
  }
  if (cardId === "searchTechnique") {
    const layers = state.nimbleHandsPermanentLayers + state.nimbleHandsTemporaryLayers;
    return state.turn <= 7 && layers < MAX_NIMBLE_HANDS_LAYERS
      ? { type: "card", cardId, index, score: 64 + pressure }
      : null;
  }
  if (cardId === "disguiseQueen") {
    return { type: "card", cardId, index, score: 22 + pressure + state.random() * 25 };
  }
  if (cardId === "balanceThis") {
    return state.hand.length >= 3
      ? { type: "card", cardId, index, score: 31 + pressure + state.random() * 15 }
      : null;
  }
  if (cardId === "gamblingAbyss") {
    return state.hand.length >= 2 && state.random() < 0.22
      ? { type: "card", cardId, index, score: 58 + pressure }
      : null;
  }
  if (cardId === "flashBomb") {
    return state.hand.length >= 3
      ? { type: "card", cardId, index, score: 51 + state.hand.length * 2 }
      : null;
  }
  if (cardId === "chargedLeap") {
    if (state.chargedLeapCharge <= 0) return null;
    const targetKey = bestTarget(state, nearbyKeys(state, state.chargedLeapCharge));
    return targetKey
      ? { type: "card", cardId, index, targetKey, score: 55 + state.chargedLeapCharge * 5 + pressure }
      : null;
  }
  if (cardId === "dragonDrill") {
    return { type: "card", cardId, index, score: 58 + pressure };
  }
  if (cardId === "reforger") {
    const targetKey = randomItem(nearbyKeys(state, 1), state.random);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 28 + pressure } : null;
  }
  if (cardId === "cardboardBox") {
    return !currentIsJail && state.turn >= 7
      ? { type: "card", cardId, index, score: 78 + pressure }
      : { type: "card", cardId, index, score: 24 + pressure };
  }
  if (cardId === "buildJail") {
    const candidates = [...state.revealed].filter((key) => openSides(state, key).length >= 4);
    const targetKey = candidates.includes(state.positionKey)
      ? state.positionKey
      : bestTarget(state, candidates);
    return targetKey ? { type: "card", cardId, index, targetKey, score: 62 + pressure } : null;
  }
  if (cardId === "lastingCompass") {
    return state.compassActive ? null : { type: "card", cardId, index, score: 70 + pressure };
  }
  if (cardId === "antiGravity") {
    return state.antiGravityActive
      ? null
      : { type: "card", cardId, index, score: 62 + pressure };
  }
  if (cardId === "photonArchitect") {
    return state.photonArchitectActive
      ? null
      : { type: "card", cardId, index, score: 58 + pressure };
  }
  if (cardId === "cheatTime") {
    return { type: "card", cardId, index, score: 45 + pressure };
  }
  if (cardId === "wisdomEye") {
    return state.wisdomEyeActive
      ? null
      : { type: "card", cardId, index, score: 52 + pressure };
  }
  return null;
}

function safetyAction(state) {
  if (state.turn < 10 || isJail(state, state.positionKey)) return null;

  const adjacentJailMove = legalMoves(state).find(({ result }) =>
    !result.escaped && state.revealed.has(result.targetKey) && isJail(state, result.targetKey)
  );
  if (adjacentJailMove) return { type: "move", side: adjacentJailMove.side, score: 900 };

  if (state.innateCardId === "oracleNetwork") {
    const targetKey = bestTarget(
      state,
      [...state.revealed].filter((key) => key !== state.positionKey && isJail(state, key))
    );
    if (targetKey) return { type: "innate", cardId: "oracleNetwork", targetKey, score: 880 };
  }
  if (state.innateCardId === "displacementTeleport" && state.beaconKey && isJail(state, state.beaconKey)) {
    return { type: "innate", cardId: "displacementTeleport", score: 870 };
  }

  const priorities = ["surrender", "directedTeleport", "vipPassage", "cloak"];
  for (const cardId of priorities) {
    const index = cardIndex(state, cardId);
    if (index === -1) continue;
    if (cardId === "surrender") return { type: "card", cardId, index, score: 860 };
    if (cardId === "cloak" && !state.grassActive && !state.vestActive) {
      return { type: "card", cardId, index, score: 820 };
    }
    const pool = cardId === "vipPassage" ? [...state.visible] : [...state.revealed];
    const targetKey = bestTarget(state, pool.filter((key) => isJail(state, key)));
    if (targetKey) return { type: "card", cardId, index, targetKey, score: 850 };
  }
  return null;
}

function innateAction(state) {
  if (state.innateCardId === "bigStride" && state.bigStrideReady) {
    const move = bestMove(state);
    if (move) return { type: "innate", cardId: "bigStride", side: move.side, score: 72 };
  }
  if (state.innateCardId === "oracleNetwork") {
    const targetKey = bestTarget(
      state,
      [...state.revealed].filter((key) => key !== state.positionKey && isJail(state, key))
    );
    if (targetKey) return { type: "innate", cardId: "oracleNetwork", targetKey, score: 60 };
  }
  if (state.innateCardId === "creativeMode" && state.taskStats.creativeModeCharge >= 2) {
    const targetKey = bestTarget(state, nearbyKeys(state, 5));
    if (targetKey) return { type: "innate", cardId: "creativeMode", targetKey, score: 58 };
  }
  if (state.innateCardId === "displacementBeacon" && !state.beaconKey) {
    if (
      isJail(state, state.positionKey)
      || (
        state.hopeExitSide
        && edgeDistance(state.template.board, baseRoom(state, state.positionKey)) <= 12
      )
    ) {
      return { type: "innate", cardId: "displacementBeacon", score: 55 };
    }
  }
  return null;
}

function chooseAction(state) {
  const gambleIndex = cardIndex(state, "gambleLife");
  if (gambleIndex !== -1) return { type: "card", cardId: "gambleLife", index: gambleIndex, score: 1000 };

  const escapeMove = legalMoves(state).find(({ result }) => result.escaped);
  if (escapeMove) return { type: "move", side: escapeMove.side, score: 1000 };

  const safety = safetyAction(state);
  if (safety) return safety;

  if (state.turn === ROUNDS_PER_DAY && isJail(state, state.positionKey)) {
    return { type: "innate", cardId: "rest", score: 950 };
  }

  const candidates = [];
  const innate = innateAction(state);
  if (innate) candidates.push(innate);
  for (let index = 0; index < state.hand.length; index += 1) {
    const action = actionForCard(state, state.hand[index], index);
    if (action) candidates.push(action);
  }

  const move = bestMove(state);
  if (move) {
    candidates.push({
      type: "move",
      side: move.side,
      score: 55 + sideAlignment(move.side, currentHeading(state))
    });
  }
  const shouldChargeLeap = state.hand.includes("chargedLeap") && state.chargedLeapCharge === 0;
  candidates.push({
    type: "innate",
    cardId: "rest",
    score: shouldChargeLeap ? 64 : isJail(state, state.positionKey) ? 20 : 5
  });
  candidates.sort((first, second) => second.score - first.score);
  return candidates[0];
}

function applyHack(state, targetKey) {
  const target = mutableRoom(state, targetKey);
  target.groups = [SIDES.slice()];
  for (const side of SIDES) {
    const neighbor = neighborOf(target, side);
    const neighborKey = cellKey(neighbor.q, neighbor.r);
    if (!state.template.board.cells.has(neighborKey)) continue;
    const neighborRoom = mutableRoom(state, neighborKey);
    const opposite = DIRECTIONS[side].opposite;
    if (groupForSide(neighborRoom, opposite) === -1) neighborRoom.groups.push([opposite]);
  }
  if (targetKey === state.positionKey) state.accessibleSides = new Set(SIDES);
  state.taskStats.modifiedRooms += 1;
  checkInnateTaskCompletion(state);
}

function applyExcavate(state, targetKey) {
  const target = mutableRoom(state, targetKey);
  const sides = allOpenSides(target);
  if (sides.length) target.groups = [sides];
  if (targetKey === state.positionKey) state.accessibleSides = new Set(sides);
  state.taskStats.modifiedRooms += 1;
  checkInnateTaskCompletion(state);
}

function applyReassemble(state, targetKey) {
  const target = mutableRoom(state, targetKey);
  target.groups = allOpenSides(target).map((side) => [side]);
  target.roomType = "passage";
  if (targetKey === state.positionKey) {
    const occupied = SIDES.find((side) => state.accessibleSides.has(side));
    state.accessibleSides = occupied ? new Set([occupied]) : new Set();
  }
  state.taskStats.modifiedRooms += 1;
  checkInnateTaskCompletion(state);
}

function win(state, method) {
  state.won = true;
  state.resultMethod = method;
  state.stats.winDay = state.day;
  state.stats.winTurn = state.turn;
}

function lose(state, reason) {
  state.lost = true;
  state.resultMethod = reason;
}

function activeStatusCount(state) {
  return [
    state.grassActive,
    state.vestActive,
    state.compassActive,
    state.antiGravityActive,
    state.photonArchitectActive,
    state.cardDiscountStacks > 0,
    state.wisdomEyeActive,
    state.nimbleHandsPermanentLayers + state.nimbleHandsTemporaryLayers > 0
  ].filter(Boolean).length;
}

function clearAllStatuses(state) {
  state.grassActive = false;
  state.vestActive = false;
  state.compassActive = false;
  state.antiGravityActive = false;
  state.antiGravityNonMoveUses = 0;
  state.photonArchitectActive = false;
  state.photonArchitectSkipGeneration = false;
  state.cardDiscountStacks = 0;
  state.wisdomEyeActive = false;
  state.wisdomEyeRevealed = 0;
  state.nimbleHandsPermanentLayers = 0;
  state.nimbleHandsTemporaryLayers = 0;
}

function simulationCardCost(state, cardId, ordinaryHand) {
  const card = CARD_DEFINITIONS[cardId];
  const baseCard = cardId === "insideOutside" && state.hopeExitSide
    ? { ...card, cost: 1 }
    : card;
  return effectiveCardCost(baseCard, {
    antiGravity: state.antiGravityActive,
    photonArchitect: state.photonArchitectActive,
    ordinaryHandDiscount: state.cardDiscountStacks,
    isOrdinaryHand: ordinaryHand
  });
}

function finishCardUse(state, cardId) {
  const card = CARD_DEFINITIONS[cardId];
  if (card.tags.includes("赌博")) {
    state.taskStats.gamblingCardsUsed += 1;
  }
  if (
    state.innateCardId === "creativeMode"
    && cardId !== "creativeMode"
    && card.tags.includes("改造")
    && state.taskStats.creativeModeCharge < 2
  ) {
    state.taskStats.creativeModeCharge += 1;
  }
  if (state.antiGravityActive && !card.tags.includes("移动")) {
    state.antiGravityNonMoveUses += 1;
    if (state.antiGravityNonMoveUses >= 2) {
      state.antiGravityActive = false;
      state.antiGravityNonMoveUses = 0;
    }
  }
  if (state.photonArchitectActive && card.tags.includes("改造")) {
    if (state.photonArchitectSkipGeneration) {
      state.photonArchitectSkipGeneration = false;
    } else {
      const generatedCardId = drawCardByTag("改造", state.random);
      if (generatedCardId) addCard(state, generatedCardId, "generated");
    }
  }
  checkInnateTaskCompletion(state);
}

function endDay(state) {
  state.stats.inspections += 1;
  state.chargedLeapCharge = 0;
  const safeInJail = isJail(state, state.positionKey);
  const protectedByStatus = !safeInJail && (state.vestActive || state.grassActive);
  if (protectedByStatus) state.stats.cloakEscapes += 1;
  if (!safeInJail && !protectedByStatus) {
    state.stats.captures += 1;
    const oldHandCount = state.hand.length;
    const caught = resolveCaughtHand(state.hand, state.innateCardId, state.random);
    state.hand = caught.hand;
    state.compassActive = false;
    state.photonArchitectActive = false;
    state.photonArchitectSkipGeneration = false;
    state.stats.cardsLostToCapture += oldHandCount - caught.retainedCount;
    const jailKey = randomItem(
      state.template.board.jailKeys.filter((key) => isJail(state, key) && key !== state.positionKey),
      state.random
    ) ?? nearestJailKey(state, state.positionKey);
    enterRoom(state, jailKey, new Set(openSides(state, jailKey)), { collect: true });
  }

  if (state.day >= state.maximumDays) {
    lose(state, "execution");
    return;
  }
  state.day += 1;
  state.turn = 1;
  state.nimbleHandsTemporaryLayers = 0;
  state.grassActive = false;
  if (state.innateCardId === "displacementTeleport") {
    state.beaconKey = null;
    state.innateCardId = "displacementBeacon";
  }
  applyStartOfDayInnateEffects(state);
}

function spendRounds(state, cost) {
  collectPendingCurrent(state);
  if (state.won || state.lost || cost <= 0) return;
  state.stats.roundCost += Math.min(cost, ROUNDS_PER_DAY - state.turn + 1);
  if (state.turn + cost <= ROUNDS_PER_DAY) {
    state.turn += cost;
    return;
  }
  endDay(state);
}

function regularMove(state, side, cost = 1, countsForCharge = true) {
  const result = traverseState(state, state.positionKey, state.accessibleSides, side);
  if (!result) return false;
  if (result.escaped) {
    win(state, cost === 0 ? "bigStrideExit" : "edgeExit");
    return true;
  }
  enterRoom(state, result.targetKey, result.accessibleSides, { collect: true, movement: true });
  state.stats.regularMoves += 1;
  if (countsForCharge && state.innateCardId === "bigStride" && !state.bigStrideReady) {
    const charge = advanceBigStrideCharge(state.bigStrideReady, state.bigStrideMoveProgress);
    state.bigStrideReady = charge.ready;
    state.bigStrideMoveProgress = charge.progress;
  }
  spendRounds(state, cost);
  return true;
}

function resolveGamble(state) {
  const outcome = gambleLifeOutcome(state.random, state.innateCardId === "loadedDice");
  increment(state.stats.gambleOutcomes, outcome);
  if (outcome === "randomRoom") {
    enterByCard(state, "gambleLife", randomItem(state.template.keys, state.random), { collect: true });
  } else if (outcome === "fillHand") {
    while (state.hand.length < state.handLimit) addCard(state, drawUnlimitedCard(state.random), "generated");
  } else if (outcome === "discardHand") {
    state.stats.cardsDiscarded += state.hand.length;
    state.hand = [];
  } else if (outcome === "addDay") {
    state.maximumDays += 1;
    state.stats.daysExtended += 1;
  } else if (outcome === "loseDay") {
    if (state.maximumDays <= state.day) lose(state, "gambleTime");
    else {
      state.maximumDays -= 1;
      state.stats.daysLost += 1;
    }
  } else if (outcome === "turnOne") {
    state.turn = 1;
  } else if (outcome === "turnTwelve") {
    state.turn = ROUNDS_PER_DAY;
  } else if (outcome === "gainJourney") {
    addCard(state, "wonderJourney", "generated");
  } else if (outcome === "gainGambles") {
    addCard(state, "gambleLife", "generated");
    addCard(state, "gambleLife", "generated");
  } else if (outcome === "revealNearby") {
    for (const cell of cellsWithinDistance(state.template.board, baseRoom(state, state.positionKey), 2)) {
      markRevealed(state, cellKey(cell.q, cell.r));
    }
  } else if (outcome === "transformHand") {
    const count = state.hand.length;
    state.stats.cardsDiscarded += count;
    state.hand = [];
    for (let index = 0; index < count; index += 1) addCard(state, drawUnlimitedCard(state.random), "generated");
  } else if (outcome === "gainHiddenTunnel") {
    addCard(state, "hiddenTunnel", "generated");
  }
}

function executeCard(state, action, innate = false) {
  const { cardId } = action;
  const card = CARD_DEFINITIONS[cardId];
  const cost = simulationCardCost(state, cardId, !innate);
  const handCountBeforeUse = state.hand.length;
  if (!innate && state.cardDiscountStacks > 0) state.cardDiscountStacks = 0;
  const keepReforger = cardId === "reforger" && state.reforgerUses < 2;
  if (!innate && !keepReforger) {
    removeCard(state, action.index, cardId);
  }
  if (cardId === "reforger") {
    state.reforgerUses = keepReforger ? state.reforgerUses + 1 : 0;
  }
  recordUse(state, cardId, innate);
  triggerCardMaster(state);

  if (cardId === "rest") {
    if (state.hand.includes("chargedLeap")) state.chargedLeapCharge += 1;
    finishCardUse(state, cardId);
    spendRounds(state, cost);
    return;
  }
  if (cardId === "bigStride") {
    state.bigStrideReady = false;
    state.bigStrideMoveProgress = 0;
    finishCardUse(state, cardId);
    regularMove(state, action.side, cost, false);
    return;
  }
  if (cardId === "displacementBeacon") {
    state.beaconKey = state.positionKey;
    state.innateCardId = "displacementTeleport";
    finishCardUse(state, cardId);
    spendRounds(state, cost);
    return;
  }
  if (cardId === "displacementTeleport") {
    if (state.beaconKey) enterByCard(state, cardId, state.beaconKey, { collect: true });
    state.beaconKey = null;
    state.innateCardId = "displacementBeacon";
    finishCardUse(state, cardId);
    spendRounds(state, cost);
    return;
  }
  if (cardId === "chisel") {
    markRevealed(state, action.targetKey);
  } else if (cardId === "conjure") {
    addCard(state, drawUnlimitedCard(state.random), "generated");
    addCard(state, drawUnlimitedCard(state.random), "generated");
  } else if (cardId === "insideOutside") {
    if (!state.hopeExitSide) {
      activateHopeExit(state);
    } else if (action.targetKey) {
      enterByCard(state, cardId, action.targetKey, { collect: true });
    }
  } else if (cardId === "hack") {
    applyHack(state, action.targetKey);
  } else if (cardId === "excavate") {
    applyExcavate(state, action.targetKey);
  } else if (cardId === "homeNavigation") {
    if (action.targetKey) markRevealed(state, action.targetKey);
  } else if (["directedTeleport", "boldLeap", "jumpJoker", "vipPassage", "undergroundNetwork", "oracleNetwork"].includes(cardId)) {
    const crossedHidden = cardId === "jumpJoker"
      && cellsBetweenDistanceTwo(
        state.template.board,
        baseRoom(state, state.positionKey),
        baseRoom(state, action.targetKey)
      ).some((cell) => !state.revealed.has(cellKey(cell.q, cell.r)));
    if (cardId === "boldLeap") markRevealed(state, action.targetKey);
    enterByCard(state, cardId, action.targetKey, { collect: true });
    if (crossedHidden) addCard(state, "jumpJoker", "generated");
  } else if (cardId === "sprint") {
    let key = state.positionKey;
    let accessible = state.accessibleSides;
    let steps = 0;
    while (steps < SPRINT_MAX_STEPS) {
      const result = traverseState(state, key, accessible, action.side);
      if (!result) break;
      steps += 1;
      if (result.escaped) {
        win(state, "sprintExit");
        break;
      }
      enterRoom(state, result.targetKey, result.accessibleSides, { collect: true, movement: true });
      key = result.targetKey;
      accessible = result.accessibleSides;
      state.stats.cardMoves += 1;
    }
  } else if (cardId === "cloak") {
    state.grassActive = true;
  } else if (cardId === "lightAll") {
    for (const cell of cellsWithinDistance(state.template.board, baseRoom(state, state.positionKey), 2)) {
      markRevealed(state, cellKey(cell.q, cell.r));
    }
  } else if (cardId === "navigationScout") {
    const path = shortestPath(state, action.targetKey);
    if (!path) {
      finishCardUse(state, cardId);
      spendRounds(state, 0);
      return;
    }
    for (const key of path) markRevealed(state, key);
  } else if (cardId === "wallSpoon" || cardId === "notDeadEnd") {
    enterByCard(state, cardId, action.targetKey, { collect: true });
  } else if (cardId === "dashScout") {
    let key = state.positionKey;
    let accessible = state.accessibleSides;
    while (true) {
      const result = traverseState(state, key, accessible, action.side);
      if (!result || result.escaped) break;
      markRevealed(state, result.targetKey);
      key = result.targetKey;
      accessible = result.accessibleSides;
    }
  } else if (cardId === "spinScout") {
    const cycle = state.roomOverrides.size
      ? null
      : findSmallestCycleInDirection(
        state.template.board,
        baseRoom(state, state.positionKey),
        state.accessibleSides,
        action.side
      );
    if (cycle) {
      for (const key of cycle) markRevealed(state, key);
    } else {
      const candidates = nearbyKeys(state, 4, (key) =>
        isCellInDirection(baseRoom(state, state.positionKey), baseRoom(state, key), action.side)
      ).sort((first, second) =>
        hexDistance(baseRoom(state, state.positionKey), baseRoom(state, first))
        - hexDistance(baseRoom(state, state.positionKey), baseRoom(state, second))
      );
      for (const key of candidates.slice(0, 3)) markRevealed(state, key);
    }
  } else if (cardId === "hiddenTunnel") {
    win(state, "hiddenTunnel");
  } else if (cardId === "wonderJourney") {
    const roll = state.random();
    if (roll >= 0.99) {
      win(state, "wonderJourney");
    } else {
      const targetKey = roll >= 0.9
        ? state.startingKey
        : randomItem(state.template.keys, state.random);
      enterByCard(state, cardId, targetKey, { collect: true });
    }
  } else if (cardId === "artificialSun") {
    for (const key of state.visible) markRevealed(state, key);
  } else if (cardId === "inversion") {
    enterByCard(state, cardId, action.targetKey, { collect: true });
  } else if (cardId === "reassemble") {
    applyReassemble(state, action.targetKey);
    addCard(state, "hack", "generated");
  } else if (cardId === "vacuum") {
    for (const cell of cellsWithinDistance(state.template.board, baseRoom(state, state.positionKey), 2)) {
      const key = cellKey(cell.q, cell.r);
      if (state.revealed.has(key) && (!state.searched.has(key) || state.pendingCards.has(key))) {
        collectRoomCard(state, key);
      }
    }
  } else if (cardId === "goodBehavior") {
    state.maximumDays += 1;
    state.stats.daysExtended += 1;
  } else if (cardId === "surrender") {
    const discarded = Math.max(0, handCountBeforeUse - 1);
    const removedStatuses = activeStatusCount(state);
    state.stats.cardsDiscarded += state.hand.length;
    state.hand = [];
    clearAllStatuses(state);
    if (discarded + removedStatuses >= 3) {
      state.maximumDays += 1;
      state.stats.daysExtended += 1;
    }
    const jailKey = nearestJailKey(state, state.positionKey);
    enterByCard(state, cardId, jailKey, { collect: true });
  } else if (cardId === "backpackExpansion") {
    state.handLimit = Math.min(MAXIMUM_HAND_LIMIT, state.handLimit + 1);
    state.stats.peakHandLimit = Math.max(state.stats.peakHandLimit, state.handLimit);
  } else if (cardId === "desperateSprint") {
    enterByCard(state, cardId, action.targetKey, { collect: true });
    state.stats.cardsDiscarded += state.hand.length;
    state.hand = [];
  } else if (cardId === "starMap") {
    const candidates = shuffled(
      [...state.visible].filter((key) => !state.revealed.has(key)),
      state.random
    );
    const revealCount = Math.min(
      candidates.length,
      Math.max(candidates.length ? 3 : 0, Math.ceil(candidates.length * 0.25))
    );
    for (const key of candidates.slice(0, revealCount)) markRevealed(state, key);
  } else if (cardId === "searchTechnique") {
    const layers = state.nimbleHandsPermanentLayers + state.nimbleHandsTemporaryLayers;
    if (layers < MAX_NIMBLE_HANDS_LAYERS) state.nimbleHandsTemporaryLayers += 1;
  } else if (cardId === "disguiseQueen") {
    const currentBase = state.innateCardId === "displacementTeleport"
      ? "displacementBeacon"
      : state.innateCardId;
    const choices = SETUP_INNATE_CARD_IDS.filter((candidate) => candidate !== currentBase);
    state.innateCardId = randomItem(choices, state.random);
    state.beaconKey = null;
    state.bigStrideReady = true;
    state.bigStrideMoveProgress = 0;
    if (state.innateCardId === "clearGoal" && !state.hopeExitSide) activateHopeExit(state);
    rebuildVision(state);
  } else if (cardId === "balanceThis") {
    const count = state.hand.length;
    state.stats.cardsDiscarded += count;
    state.hand = [];
    for (let countIndex = 0; countIndex < count; countIndex += 1) {
      addCard(state, drawUnlimitedCard(state.random), "generated");
    }
  } else if (cardId === "gamblingAbyss") {
    const count = handCountBeforeUse;
    state.stats.cardsDiscarded += state.hand.length;
    state.hand = [];
    for (let countIndex = 0; countIndex < count; countIndex += 1) {
      addCard(state, "gambleLife", "generated");
    }
  } else if (cardId === "gambleLife") {
    resolveGamble(state);
  } else if (cardId === "flashBomb") {
    for (const cell of cellsWithinDistance(
      state.template.board,
      baseRoom(state, state.positionKey),
      handCountBeforeUse
    )) {
      markRevealed(state, cellKey(cell.q, cell.r));
    }
    state.stats.cardsDiscarded += state.hand.length;
    state.hand = [];
  } else if (cardId === "chargedLeap") {
    enterByCard(state, cardId, action.targetKey, { collect: true });
  } else if (cardId === "dragonDrill") {
    const center = baseRoom(state, cellKey(0, 0));
    const routes = twoSegmentStraightRoutes(
      state.template.board,
      baseRoom(state, state.positionKey),
      center
    );
    const route = randomItem(routes, state.random) ?? [];
    for (const key of route) markRevealed(state, key);
    state.taskStats.modifiedRooms += route.length;
    checkInnateTaskCompletion(state);
  } else if (cardId === "reforger") {
    const target = mutableRoom(state, action.targetKey);
    const sides = shuffled(openSides(state, action.targetKey), state.random);
    target.groups = sides.map((side) => [side]);
    state.taskStats.modifiedRooms += 1;
    checkInnateTaskCompletion(state);
  } else if (cardId === "cardboardBox") {
    state.handLimit = 2;
    state.vestActive = true;
  } else if (cardId === "buildJail") {
    const target = mutableRoom(state, action.targetKey);
    target.groups = [openSides(state, action.targetKey)];
    target.roomType = "jail";
    if (action.targetKey === state.positionKey) {
      state.accessibleSides = new Set(target.groups[0]);
    }
    state.taskStats.modifiedRooms += 1;
    checkInnateTaskCompletion(state);
  } else if (cardId === "creativeMode") {
    for (const cell of cellsWithinDistance(state.template.board, baseRoom(state, action.targetKey), 2)) {
      const key = cellKey(cell.q, cell.r);
      applyHack(state, key);
      markRevealed(state, key);
    }
    state.taskStats.creativeModeCharge = 0;
  } else if (cardId === "lastingCompass") {
    state.compassActive = true;
    const nearest = nearestEdgeSides(state.template.board, baseRoom(state, state.positionKey));
    state.hopeExitSide = nearest[0];
  } else if (cardId === "antiGravity") {
    state.antiGravityActive = true;
    state.antiGravityNonMoveUses = 0;
  } else if (cardId === "photonArchitect") {
    if (!state.photonArchitectActive) {
      state.photonArchitectActive = true;
      state.photonArchitectSkipGeneration = true;
    }
  } else if (cardId === "cheatTime") {
    state.cardDiscountStacks += 1;
  } else if (cardId === "wisdomEye") {
    state.wisdomEyeActive = true;
    state.wisdomEyeRevealed = 0;
  }

  finishCardUse(state, cardId);
  spendRounds(state, cost);
}

function executeAction(state, action) {
  state.stats.actions += 1;
  if (action.type === "move") {
    regularMove(state, action.side, 1, true);
  } else if (action.type === "innate") {
    executeCard(state, action, true);
  } else {
    executeCard(state, action, false);
  }
}

function createGameState(template, {
  seed,
  innateCardId,
  trace = false
}) {
  const random = createRng(seed);
  const startingRoom = chooseStartingJail(template.board, 15, random);
  const startingKey = cellKey(startingRoom.q, startingRoom.r);
  const hiddenCandidates = template.keys.filter((key) => key !== startingKey);
  const hiddenTunnelKey = randomItem(hiddenCandidates, random);
  const state = {
    template,
    random,
    cardSeed: mixSeed(seed, 0xc4a5),
    hiddenTunnelKey,
    startingKey,
    positionKey: startingKey,
    accessibleSides: new Set(allOpenSides(startingRoom)),
    roomOverrides: new Map(),
    revealed: new Set(),
    visible: new Set(),
    entered: new Set(),
    searched: new Set(),
    pendingCards: new Set(),
    visitCounts: {},
    day: 1,
    turn: 1,
    maximumDays: INITIAL_MAX_DAYS,
    hand: [],
    handLimit: INITIAL_HAND_LIMIT,
    initialInnateCardId: innateCardId,
    innateCardId,
    bigStrideReady: true,
    bigStrideMoveProgress: 0,
    beaconKey: null,
    nimbleHandsPermanentLayers: innateCardId === "neverEmpty" ? 1 : 0,
    nimbleHandsTemporaryLayers: 0,
    hopeExitSide: null,
    explorationSide: randomItem(SIDES, random),
    grassActive: false,
    vestActive: false,
    compassActive: false,
    antiGravityActive: false,
    antiGravityNonMoveUses: 0,
    photonArchitectActive: false,
    photonArchitectSkipGeneration: false,
    cardDiscountStacks: 0,
    wisdomEyeActive: false,
    wisdomEyeRevealed: 0,
    chargedLeapCharge: 0,
    reforgerUses: 0,
    taskStats: {
      modifiedRooms: 0,
      gamblingCardsUsed: 0,
      creativeModeCharge: 2
    },
    won: false,
    lost: false,
    resultMethod: null,
    trace: trace ? [] : null,
    stats: {
      acquired: {},
      acquiredBySource: { start: {}, room: {}, generated: {} },
      used: {},
      innateUses: {},
      gambleOutcomes: {},
      actions: 0,
      roundCost: 0,
      regularMoves: 0,
      cardMoves: 0,
      inspections: 0,
      captures: 0,
      cardsLostToCapture: 0,
      cloakEscapes: 0,
      searchAttempts: 0,
      searchSuccesses: 0,
      searchMisses: 0,
      pendingCreated: 0,
      cardsDiscarded: 0,
      daysExtended: 0,
      daysLost: 0,
      peakHand: 0,
      peakHandLimit: INITIAL_HAND_LIMIT,
      winDay: null,
      winTurn: null
    }
  };

  enterRoom(state, startingKey, new Set(allOpenSides(startingRoom)), { collect: false });
  addCard(state, drawUnlimitedCard(random), "start");
  addCard(state, drawUnlimitedCard(random), "start");
  if (innateCardId === "clearGoal") activateHopeExit(state);
  applyStartOfDayInnateEffects(state);
  return state;
}

export function simulateGame(template, {
  seed,
  innateCardId,
  trace = false
}) {
  const state = createGameState(template, { seed, innateCardId, trace });
  while (!state.won && !state.lost && state.stats.actions < MAX_ACTIONS) {
    const action = chooseAction(state);
    if (!action) {
      lose(state, "noAction");
      break;
    }
    executeAction(state, action);
  }
  if (!state.won && !state.lost) lose(state, "actionLimit");

  return {
    seed,
    boardId: template.id,
    innateCardId: state.initialInnateCardId,
    finalInnateCardId: state.innateCardId,
    won: state.won,
    resultMethod: state.resultMethod,
    day: state.day,
    turn: state.turn,
    maximumDays: state.maximumDays,
    roomsEntered: state.entered.size,
    roomsRevealed: state.revealed.size,
    pendingCards: state.pendingCards.size,
    endHand: state.hand.length,
    ...state.stats,
    trace: state.trace
  };
}
