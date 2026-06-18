import {
  SIDES,
  DIRECTIONS,
  createBoard,
  chooseStartingJail,
  chooseRandomJail,
  cellKey,
  hexDistance,
  neighborOf,
  patternLabel,
  allOpenSides,
  bridgeRoom,
  makeRoomFullyOpen,
  isolateRoomPassages,
  arrivalSidesFromSource,
  traverse,
  outsideExitSides,
  nearestEdgeSides,
  nearestUnrevealedJail,
  nearestJail,
  cellsWithinDistance,
  cellsBetweenDistanceTwo,
  isCellInDirection,
  computeVisibility,
  findShortestPath,
  findSmallestCycleInDirection,
  advanceClock,
  resolveInspection
} from "./engine.js";
import {
  CARD_TAGS,
  CARD_DEFINITIONS,
  BIG_STRIDE_CHARGE,
  SPRINT_MAX_STEPS,
  SETUP_INNATE_CARD_IDS,
  createRoomCardAssignments,
  drawUnlimitedCard,
  gambleLifeOutcome,
  roomCardFindChance,
  advanceBigStrideCharge,
  resolveCaughtHand,
  resolveRoomCardPickup
} from "./cards.js";

const INITIAL_MAX_DAYS = 10;
const INITIAL_HAND_LIMIT = 5;
const MAXIMUM_HAND_LIMIT = 8;
const ROUNDS_PER_DAY = 12;
const MAX_LOGS = 9;
const INSPECTION_SEARCH_DURATION = 1000;
const INSPECTION_RESULT_DURATION = 1100;

const state = {
  board: null,
  position: null,
  accessibleSides: new Set(),
  day: 1,
  turn: 1,
  maximumDays: INITIAL_MAX_DAYS,
  hand: [],
  handLimit: INITIAL_HAND_LIMIT,
  innateCardId: "bigStride",
  emergencyUsedDay: null,
  bigStrideReady: true,
  bigStrideMoveProgress: 0,
  beaconKey: null,
  searchBonus: 0,
  selectedCardIndex: null,
  targetKeys: new Set(),
  trailKeys: new Set(),
  pinnedKeys: new Set(),
  hopeExitSide: null,
  homeHintKey: null,
  cloakCharges: 0,
  gameOver: false,
  inspectionInProgress: false,
  inspectionTransitionId: 0,
  zoom: 1,
  logs: [],
  focusKey: null,
  startingKey: null
};

const elements = {
  board: document.querySelector("#board"),
  boardViewport: document.querySelector("#boardViewport"),
  dayLabel: document.querySelector("#dayLabel"),
  turnLabel: document.querySelector("#turnLabel"),
  countdownLabel: document.querySelector("#countdownLabel"),
  actionsLeft: document.querySelector("#actionsLeft"),
  turnProgress: document.querySelector("#turnProgress"),
  inspectionWarning: document.querySelector("#inspectionWarning"),
  roomCoordinate: document.querySelector("#roomCoordinate"),
  roomPattern: document.querySelector("#roomPattern"),
  accessibleText: document.querySelector("#accessibleText"),
  statusTitle: document.querySelector("#statusTitle"),
  hand: document.querySelector("#hand"),
  handCount: document.querySelector("#handCount"),
  handLimit: document.querySelector("#handLimit"),
  innateHand: document.querySelector("#innateHand"),
  activeCardName: document.querySelector("#activeCardName"),
  activeCardDescription: document.querySelector("#activeCardDescription"),
  activeCardTags: document.querySelector("#activeCardTags"),
  actionBadge: document.querySelector("#actionBadge"),
  cancelCard: document.querySelector("#cancelCard"),
  gameLog: document.querySelector("#gameLog"),
  setupModal: document.querySelector("#setupModal"),
  rulesModal: document.querySelector("#rulesModal"),
  resultModal: document.querySelector("#resultModal"),
  inspectionModal: document.querySelector("#inspectionModal"),
  inspectionKicker: document.querySelector("#inspectionKicker"),
  inspectionTitle: document.querySelector("#inspectionTitle"),
  inspectionText: document.querySelector("#inspectionText"),
  boardSize: document.querySelector("#boardSize"),
  sizeOutput: document.querySelector("#sizeOutput"),
  jailRatio: document.querySelector("#jailRatio"),
  jailRatioOutput: document.querySelector("#jailRatioOutput"),
  boardCellCount: document.querySelector("#boardCellCount"),
  startButton: document.querySelector("#startButton"),
  restartButton: document.querySelector("#restartButton"),
  rulesButton: document.querySelector("#rulesButton"),
  playAgainButton: document.querySelector("#playAgainButton"),
  resultSeal: document.querySelector("#resultSeal"),
  resultKicker: document.querySelector("#resultKicker"),
  resultTitle: document.querySelector("#resultTitle"),
  resultText: document.querySelector("#resultText"),
  toast: document.querySelector("#toast"),
  zoomLabel: document.querySelector("#zoomLabel"),
  boardStage: document.querySelector(".board-stage"),
  hopeExitGlow: document.querySelector("#hopeExitGlow"),
  cardTagLegend: document.querySelector("#cardTagLegend")
};

function currentCell() {
  return state.board.cells.get(cellKey(state.position.q, state.position.r));
}

function cardTagsMarkup(tags, extraClass = "") {
  return `
    <span class="card-tags ${extraClass}">
      ${tags.map((tag) => `<span class="card-tag" data-card-tag="${tag}">${tag}</span>`).join("")}
    </span>
  `;
}

function addLog(message, type = "normal") {
  state.logs.unshift({ message, type, day: state.day, turn: state.turn });
  state.logs = state.logs.slice(0, MAX_LOGS);
}

let toastTimer;
function showToast(message, kind = "info") {
  elements.toast.textContent = message;
  elements.toast.className = `toast visible ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => elements.toast.classList.remove("visible"), 2800);
}

function showModal(modal) {
  modal.classList.add("visible");
}

function hideModal(modal) {
  modal.classList.remove("visible");
}

function selectedCardId() {
  if (state.selectedCardIndex === null) return null;
  if (state.selectedCardIndex === -2) return "rest";
  if (state.selectedCardIndex === -1) return state.innateCardId;
  return state.hand[state.selectedCardIndex];
}

function clearCardSelection() {
  state.selectedCardIndex = null;
  state.targetKeys.clear();
}

function addOrdinaryCard(cardId) {
  if (state.hand.length >= state.handLimit) return false;
  state.hand.push(cardId);
  return true;
}

function hasGambleLife() {
  return state.hand.includes("gambleLife");
}

function triggerCardMaster() {
  if (state.innateCardId !== "cardMaster") return;
  let minimumDistance = Infinity;
  const nearest = [];
  for (const cell of state.board.cells.values()) {
    if (cell.revealed) continue;
    const distance = hexDistance(currentCell(), cell);
    if (distance < minimumDistance) {
      minimumDistance = distance;
      nearest.length = 0;
      nearest.push(cell);
    } else if (distance === minimumDistance) {
      nearest.push(cell);
    }
  }
  if (!nearest.length) return;
  const target = nearest[Math.floor(Math.random() * nearest.length)];
  target.revealed = true;
  state.pinnedKeys.add(cellKey(target.q, target.r));
  addLog(`「相信卡组的羁绊」揭示了一个距离 ${minimumDistance} 格的房间。`, "card");
}

function collectRoomCard(cell, { guaranteed = false } = {}) {
  const result = resolveRoomCardPickup(cell, {
    hasSpace: state.hand.length < state.handLimit,
    guaranteed,
    findChance: roomCardFindChance(state.innateCardId, state.searchBonus)
  });
  if (result.status === "resolved") return null;
  if (result.status === "empty") {
    addLog("这个房间中没有留下卡牌。", "system");
    return null;
  }
  if (result.status === "missed") {
    addLog("你搜查了这个新房间，但没有找到卡牌。", "system");
    return null;
  }
  if (result.status === "pending") {
    if (!result.wasPending) {
      addLog(`你找到了「${CARD_DEFINITIONS[result.cardId].name}」，但普通手牌已满，卡牌留在了房间中。`, "danger");
      showToast("手牌已满，卡牌已留在当前房间。", "warning");
    }
    return null;
  }
  state.hand.push(result.cardId);
  addLog(
    result.wasPending
      ? `你捡起了留在房间中的「${CARD_DEFINITIONS[result.cardId].name}」。`
      : `在新房间中找到「${CARD_DEFINITIONS[result.cardId].name}」。`,
    "card"
  );
  if (result.wasPending) showToast(`捡起「${CARD_DEFINITIONS[result.cardId].name}」。`, "success");
  return result.cardId;
}

function enterRoom(cell, accessibleSides, { collect = true, center = true } = {}) {
  const firstEntry = !cell.entered;
  let foundCard = null;
  cell.revealed = true;
  cell.entered = true;
  state.position = cell;
  state.accessibleSides = new Set(accessibleSides);
  const key = cellKey(cell.q, cell.r);
  state.trailKeys.add(key);
  state.homeHintKey = null;
  if (firstEntry && collect) {
    foundCard = collectRoomCard(cell);
  } else if (firstEntry && !collect) {
    cell.cardCollected = true;
  } else if (collect && cell.cardAvailable) {
    foundCard = collectRoomCard(cell);
  }
  if (center) state.focusKey = key;
  return foundCard;
}

function movementCardArrivalSides(cardId, targetCell, sourceCell = currentCell()) {
  if (!CARD_DEFINITIONS[cardId].tags.includes("移动")) return allOpenSides(targetCell);
  if (cellKey(sourceCell.q, sourceCell.r) === cellKey(targetCell.q, targetCell.r)) {
    return [...state.accessibleSides];
  }
  return arrivalSidesFromSource(targetCell, sourceCell);
}

function enterRoomByMovementCard(cardId, targetCell, options = {}) {
  const sourceCell = currentCell();
  return enterRoom(
    targetCell,
    movementCardArrivalSides(cardId, targetCell, sourceCell),
    options
  );
}

function collectPendingCardInCurrentRoom() {
  if (!state.gameOver && currentCell().cardAvailable && state.hand.length < state.handLimit) {
    return collectRoomCard(currentCell());
  }
  return null;
}

function grantPerseveranceSpoon() {
  if (state.innateCardId !== "perseverance") return;
  if (addOrdinaryCard("wallSpoon")) {
    addLog(`「${CARD_DEFINITIONS.perseverance.name}」带来了一张「${CARD_DEFINITIONS.wallSpoon.name}」。`, "card");
  } else {
    addLog(`「${CARD_DEFINITIONS.perseverance.name}」带来了「${CARD_DEFINITIONS.wallSpoon.name}」，但普通手牌已满。`, "danger");
  }
}

function visibilityExtensionSide() {
  return state.innateCardId === "clearGoal" ? state.hopeExitSide : null;
}

function startGame() {
  const sideLength = Number(elements.boardSize.value);
  const jailRatio = Number(elements.jailRatio.value) / 100;
  elements.startButton.disabled = true;
  elements.startButton.textContent = "正在生成监狱…";

  requestAnimationFrame(() => {
    state.board = createBoard(sideLength, jailRatio);
    const roomCards = createRoomCardAssignments(state.board.cells.size);
    [...state.board.cells.values()].forEach((cell, index) => {
      cell.cardId = roomCards[index];
    });
    state.day = 1;
    state.turn = 1;
    state.maximumDays = INITIAL_MAX_DAYS;
    state.hand = [drawUnlimitedCard(), drawUnlimitedCard()];
    state.handLimit = INITIAL_HAND_LIMIT;
    state.innateCardId = document.querySelector(
      'input[name="innateCard"]:checked'
    )?.value ?? SETUP_INNATE_CARD_IDS[0];
    state.emergencyUsedDay = null;
    state.bigStrideReady = true;
    state.bigStrideMoveProgress = 0;
    state.beaconKey = null;
    state.searchBonus = 0;
    state.selectedCardIndex = null;
    state.targetKeys = new Set();
    state.trailKeys = new Set();
    state.pinnedKeys = new Set();
    state.hopeExitSide = null;
    state.homeHintKey = null;
    state.cloakCharges = 0;
    state.gameOver = false;
    state.inspectionInProgress = false;
    state.inspectionTransitionId += 1;
    hideModal(elements.inspectionModal);
    state.logs = [];
    state.zoom = 1;

    const startingJail = chooseStartingJail(state.board, 15);
    if (startingJail.cardId === "hiddenTunnel") {
      const replacement = [...state.board.cells.values()].find((cell) =>
        cell !== startingJail && cell.cardId !== "hiddenTunnel"
      );
      [startingJail.cardId, replacement.cardId] = [replacement.cardId, startingJail.cardId];
    }
    state.startingKey = cellKey(startingJail.q, startingJail.r);
    enterRoom(startingJail, allOpenSides(startingJail), { collect: false });
    if (state.innateCardId === "clearGoal") activateInsideOutside("「主线目标已锁定」自动提供了情报");
    grantPerseveranceSpoon();
    addLog(
      `你带着两张普通卡牌、固有卡牌「篝火旁坐一下」和「${CARD_DEFINITIONS[state.innateCardId].name}」在陌生的监牢房中醒来。`,
      "system"
    );

    elements.startButton.disabled = false;
    elements.startButton.textContent = "带上固有卡牌，开始越狱";
    hideModal(elements.setupModal);
    hideModal(elements.resultModal);
    render();
  });
}

function visibleTrailKeys() {
  const currentKey = cellKey(state.position.q, state.position.r);
  return computeVisibility(
    state.board,
    state.trailKeys,
    currentKey,
    new Set(),
    visibilityExtensionSide()
  );
}

function regularMoveCount() {
  return SIDES.filter((side) =>
    traverse(state.board, currentCell(), state.accessibleSides, side)
  ).length;
}

function activateInsideOutside(source = "里应传来消息") {
  const nearest = nearestEdgeSides(state.board, currentCell());
  state.hopeExitSide = nearest[Math.floor(Math.random() * nearest.length)];
  addLog(`${source}：${DIRECTIONS[state.hopeExitSide].label}方向被标记为「希望的出口」。`, "card");
  showToast(`希望的出口：${DIRECTIONS[state.hopeExitSide].label}方向。`, "success");
}

function activeCardDefinition(cardId) {
  const card = CARD_DEFINITIONS[cardId];
  if (cardId === "insideOutside" && state.hopeExitSide) {
    return {
      ...card,
      cost: 1,
      target: "hopeDirectionRevealed",
      description: `移动至希望的出口（${DIRECTIONS[state.hopeExitSide].label}）方向上的任意已揭示房间。`
    };
  }
  if (cardId === "emergencyEvade" && state.emergencyUsedDay === state.day) {
    return {
      ...card,
      description: "今天已经使用过。下一天开始后可再次使用。"
    };
  }
  if (cardId === "bigStride" && !state.bigStrideReady) {
    const remaining = BIG_STRIDE_CHARGE - state.bigStrideMoveProgress;
    return {
      ...card,
      description: `尚未充能。再进行 ${remaining} 次常规移动后可再次使用。`
    };
  }
  return card;
}

function targetRuleMatches(cell, rule, visibleKeys = null) {
  const distance = hexDistance(state.position, cell);
  if (rule === "adjacentUnrevealed") return distance === 1 && !cell.revealed;
  if (rule === "revealedPassage") return cell.revealed && cell.roomType === "passage";
  if (rule === "revealedMultiple") return cell.revealed && cell.groups.length > 1;
  if (rule === "anyRevealed") return cell.revealed && distance > 0;
  if (rule === "anyRevealedIncludingCurrent") return cell.revealed;
  if (rule === "nearbyUnrevealed") return distance > 0 && distance <= 4 && !cell.revealed;
  if (rule === "nearbyAny") return distance > 0 && distance <= 4;
  if (rule === "adjacentAny") return distance === 1;
  if (rule === "distanceTwoRevealed") return distance === 2 && cell.revealed;
  if (rule === "visibleAny") {
    return distance > 0 && visibleKeys.has(cellKey(cell.q, cell.r));
  }
  if (rule === "hopeDirectionRevealed") {
    return cell.revealed
      && distance > 0
      && isCellInDirection(state.position, cell, state.hopeExitSide);
  }
  if (rule === "nearbyRevealedAny") {
    return distance > 0
      && distance <= 2
      && cell.revealed;
  }
  if (rule === "anyRevealedJail") {
    return distance > 0 && cell.revealed && cell.roomType === "jail";
  }
  if (rule === "handRangeAny") {
    return distance > 0 && distance <= state.hand.length;
  }
  return false;
}

function selectCard(index) {
  if (state.gameOver || state.inspectionInProgress) return;
  if (state.selectedCardIndex === index) {
    cancelCardSelection();
    return;
  }

  const cardId = index === -2 ? "rest" : index === -1 ? state.innateCardId : state.hand[index];
  const card = activeCardDefinition(cardId);
  if (hasGambleLife() && cardId !== "gambleLife") {
    showToast("手牌中有「这次到底歪不歪」时，只能使用「这次到底歪不歪」。", "warning");
    return;
  }
  if (cardId === "hiddenTunnel" && state.turn !== 1) {
    showToast("「墙后真的有路」只能在每天的第 1 回合使用。", "warning");
    return;
  }
  if (cardId === "goodBehavior" && currentCell().roomType !== "jail") {
    showToast("「NPC好感度满了」只能在监牢房中使用。", "warning");
    return;
  }
  if (cardId === "undergroundNetwork" && currentCell().roomType !== "jail") {
    showToast("「下水道传送点」只能在监牢房中使用。", "warning");
    return;
  }
  if (cardId === "notDeadEnd" && regularMoveCount() !== 1) {
    showToast("当前不只有一种常规移动选项。", "warning");
    return;
  }
  if (cardId === "emergencyEvade" && state.emergencyUsedDay === state.day) {
    showToast("「翻滚有无敌帧」今天已经使用过。", "warning");
    return;
  }
  if (cardId === "bigStride" && !state.bigStrideReady) {
    showToast(`「${CARD_DEFINITIONS.bigStride.name}」尚未充能，还需 ${BIG_STRIDE_CHARGE - state.bigStrideMoveProgress} 次常规移动。`, "warning");
    return;
  }
  if (cardId === "backpackExpansion" && state.handLimit >= MAXIMUM_HAND_LIMIT) {
    showToast("普通手牌上限已经达到 8。", "warning");
    return;
  }
  if (card.passive) {
    showToast("被动固有卡牌会持续生效，不能主动使用。");
    return;
  }
  if (card.target === "instant") {
    useInstantCard(cardId, index);
    return;
  }

  state.selectedCardIndex = index;
  state.targetKeys.clear();
  if (card.target === "direction") {
    for (const side of SIDES) {
      if (
        (cardId === "sprint" || cardId === "bigStride" || cardId === "dashScout")
        && !traverse(state.board, currentCell(), state.accessibleSides, side)
      ) continue;
      const neighbor = neighborOf(state.position, side);
      const key = cellKey(neighbor.q, neighbor.r);
      if (state.board.cells.has(key)) state.targetKeys.add(key);
    }
  } else {
    const visibleKeys = card.target === "visibleAny" ? visibleTrailKeys() : null;
    for (const cell of state.board.cells.values()) {
      if (targetRuleMatches(cell, card.target, visibleKeys)) {
        state.targetKeys.add(cellKey(cell.q, cell.r));
      }
    }
    if (!state.targetKeys.size) {
      showToast("当前没有符合条件的目标。", "warning");
      cancelCardSelection();
      return;
    }
  }
  render();
}

function cancelCardSelection() {
  clearCardSelection();
  render();
}

function consumeCardAt(index) {
  const cardId = selectedCardId();
  if (index < 0) {
    clearCardSelection();
    return;
  }
  state.hand.splice(index, 1);
  clearCardSelection();
  if (cardId && !CARD_DEFINITIONS[cardId].tags.includes("移动")) {
    collectPendingCardInCurrentRoom();
  }
}

function resolveGambleLife() {
  const outcome = gambleLifeOutcome();
  if (outcome === "randomRoom") {
    const cells = [...state.board.cells.values()];
    const target = cells[Math.floor(Math.random() * cells.length)];
    enterRoomByMovementCard("gambleLife", target, { collect: true });
    addLog("「这次到底歪不歪」把你移动到了一个随机房间。", "card");
    showToast("这次到底歪不歪结果：移动到随机房间。", "warning");
  } else if (outcome === "fillHand") {
    let gained = 0;
    while (state.hand.length < state.handLimit) {
      state.hand.push(drawUnlimitedCard());
      gained += 1;
    }
    addLog(`「这次到底歪不歪」补充了 ${gained} 张随机手牌，直至达到上限。`, "card");
    showToast("这次到底歪不歪结果：手牌补满。", "success");
  } else if (outcome === "discardHand") {
    const discarded = state.hand.length;
    state.hand = [];
    addLog(`「这次到底歪不歪」弃掉了剩余的 ${discarded} 张普通手牌。`, "danger");
    showToast("这次到底歪不歪结果：弃掉所有手牌。", "warning");
  } else if (outcome === "nothing") {
    addLog("「这次到底歪不歪」什么也没有发生。", "system");
    showToast("这次到底歪不歪结果：无事发生。");
  } else if (outcome === "addDay") {
    state.maximumDays += 1;
    addLog("「这次到底歪不歪」使处刑期限延后了 1 天。", "card");
    showToast("这次到底歪不歪结果：剩余天数 +1。", "success");
  } else if (outcome === "loseDay") {
    if (state.maximumDays <= state.day) {
      endGame(false, "「这次到底歪不歪」耗尽了最后的剩余时间");
      return;
    }
    state.maximumDays -= 1;
    addLog("「这次到底歪不歪」使处刑期限提前了 1 天。", "danger");
    showToast("这次到底歪不歪结果：剩余天数 -1。", "warning");
  } else if (outcome === "turnOne") {
    state.turn = 1;
    addLog("「这次到底歪不歪」将今天的回合数重置为第 1 回合。", "card");
    showToast("这次到底歪不歪结果：回到第 1 回合。", "success");
  } else if (outcome === "turnTwelve") {
    state.turn = 12;
    addLog("「这次到底歪不歪」将今天的回合数设置为第 12 回合。", "danger");
    showToast("这次到底歪不歪结果：来到第 12 回合。", "warning");
  } else if (outcome === "gainJourney") {
    const gained = addOrdinaryCard("wonderJourney");
    addLog(
      gained ? "「这次到底歪不歪」带来了一张「传送点选错了」。" : "「这次到底歪不歪」带来了「传送点选错了」，但手牌已满。",
      gained ? "card" : "danger"
    );
    showToast(gained ? "获得「传送点选错了」。" : "手牌已满。", gained ? "success" : "warning");
  } else if (outcome === "gainGambles") {
    let gained = 0;
    for (let count = 0; count < 2; count += 1) {
      if (addOrdinaryCard("gambleLife")) gained += 1;
    }
    addLog(`「这次到底歪不歪」又带来了 ${gained} 张「这次到底歪不歪」。`, gained ? "card" : "danger");
    showToast(`获得 ${gained} 张「这次到底歪不歪」。`, gained ? "warning" : "info");
  } else if (outcome === "revealNearby") {
    const cells = cellsWithinDistance(state.board, currentCell(), 2);
    cells.forEach((cell) => { cell.revealed = true; });
    addLog("「这次到底歪不歪」照亮了当前位置周围 2 格内的房间。", "card");
    showToast("这次到底歪不歪结果：揭示周围房间。", "success");
  } else if (outcome === "transformHand") {
    state.hand = state.hand.map(() => drawUnlimitedCard());
    addLog("「这次到底歪不歪」将剩余手牌全部变化为了随机卡牌。", "card");
    showToast("这次到底歪不歪结果：剩余手牌全部变化。", "warning");
  } else if (outcome === "gainHiddenTunnel") {
    const gained = addOrdinaryCard("hiddenTunnel");
    addLog(
      gained ? "「这次到底歪不歪」触发了极小概率奇迹：获得「墙后真的有路」。" : "奇迹出现了，但手牌已满。",
      gained ? "card" : "danger"
    );
    showToast(gained ? "获得「墙后真的有路」！" : "手牌已满。", gained ? "success" : "warning");
  }
}

function useInstantCard(cardId, index) {
  const card = activeCardDefinition(cardId);
  const handCountBeforeUse = state.hand.length;
  if (card.reusable) {
    clearCardSelection();
  } else {
    consumeCardAt(index);
  }
  triggerCardMaster();

  if (cardId === "rest") {
    addLog(`你使用「${CARD_DEFINITIONS.rest.name}」，在原地度过了一个回合。`, "system");
  } else if (cardId === "displacementBeacon") {
    state.beaconKey = cellKey(state.position.q, state.position.r);
    state.innateCardId = "displacementTeleport";
    addLog("当前位置已被标记为「信标锁定」，固有卡牌变为「传送正在引导」。", "card");
    showToast("当前位置已锁定。", "success");
  } else if (cardId === "displacementTeleport") {
    const target = state.board.cells.get(state.beaconKey);
    if (target) {
      enterRoomByMovementCard(cardId, target, { collect: true });
      addLog("「传送正在引导」将你送回信标锁定的房间。", "card");
    }
    state.beaconKey = null;
    state.innateCardId = "displacementBeacon";
  } else if (cardId === "conjure") {
    const cards = [drawUnlimitedCard(), drawUnlimitedCard()];
    const gained = cards.filter((newCardId) => addOrdinaryCard(newCardId));
    addLog(
      gained.length
        ? `「神抽两张启动」带来了${gained.map((newCardId) => `「${CARD_DEFINITIONS[newCardId].name}」`).join("和")}。`
        : "「神抽两张启动」没有找到可容纳新卡牌的空间。",
      gained.length ? "card" : "danger"
    );
    showToast(`获得 ${gained.length} 张随机卡牌。`, gained.length ? "success" : "warning");
  } else if (cardId === "insideOutside") {
    activateInsideOutside();
  } else if (cardId === "homeNavigation") {
    const jail = nearestUnrevealedJail(state.board, currentCell());
    if (jail) {
      jail.revealed = true;
      const key = cellKey(jail.q, jail.r);
      state.pinnedKeys.add(key);
      state.homeHintKey = key;
      state.focusKey = key;
      addLog(`「回城请按B」标记了一处距离 ${hexDistance(currentCell(), jail)} 格的监牢房。`, "card");
      showToast("最近的未揭示监牢房已标记。", "success");
    } else {
      addLog("所有监牢房都已被揭示。", "system");
      showToast("没有未揭示的监牢房。", "warning");
    }
  } else if (cardId === "cloak") {
    state.cloakCharges += 1;
    addLog("草丛里没有人已经生效，可躲过下一次危险查房。", "card");
    showToast("下一次在通道房查房时不会被逮捕。", "success");
  } else if (cardId === "lightAll") {
    const cells = cellsWithinDistance(state.board, currentCell(), 2);
    cells.forEach((cell) => { cell.revealed = true; });
    addLog(`「都亮起来吧」揭示了周围 ${cells.length - 1} 个房间。`, "card");
    showToast("周围两格内的房间已全部揭示。", "success");
  } else if (cardId === "hiddenTunnel") {
    endGame(true, `通过「${CARD_DEFINITIONS.hiddenTunnel.name}」发现的密道直接离开`);
    return;
  } else if (cardId === "wonderJourney") {
    const roll = Math.random();
    if (roll >= 0.99) {
      endGame(true, `「${CARD_DEFINITIONS.wonderJourney.name}」意外通向监狱外`);
      return;
    }
    const target = roll >= 0.9
      ? state.board.cells.get(state.startingKey)
      : [...state.board.cells.values()][Math.floor(Math.random() * state.board.cells.size)];
    enterRoomByMovementCard(cardId, target, { collect: true });
    addLog(
      roll >= 0.9
        ? "「传送点选错了」把你送回了起始监牢房。"
        : "「传送点选错了」把你送到了监狱中的随机房间。",
      "card"
    );
  } else if (cardId === "artificialSun") {
    const visibleKeys = visibleTrailKeys();
    for (const key of visibleKeys.keys()) state.board.cells.get(key).revealed = true;
    addLog(`「赞美太阳」揭示了视野内的 ${visibleKeys.size} 个房间。`, "card");
    showToast("视野内的房间已全部揭示。", "success");
  } else if (cardId === "inversion") {
    const target = state.board.cells.get(cellKey(-state.position.q, -state.position.r));
    enterRoomByMovementCard(cardId, target, { collect: true });
    addLog("「世界倒过来了」将你移动到了监狱中的对称房间。", "card");
  } else if (cardId === "vacuum") {
    const found = [];
    for (const cell of cellsWithinDistance(state.board, currentCell(), 2)) {
      if (!cell.revealed || (cell.cardCollected && !cell.cardAvailable)) continue;
      const foundCard = collectRoomCard(cell);
      if (foundCard) found.push(foundCard);
    }
    addLog(`「一键全部拾取」从周围房间收集了 ${found.length} 张卡牌。`, "card");
    showToast(`获得 ${found.length} 张房间卡牌。`, found.length ? "success" : "warning");
  } else if (cardId === "goodBehavior") {
    state.maximumDays += 1;
    addLog("你的表现换来了一天缓刑，处刑倒计时增加 1 天。", "card");
    showToast("处刑期限延后 1 天。", "success");
  } else if (cardId === "surrender") {
    const discardedOtherCards = Math.max(0, handCountBeforeUse - 1);
    const extendedSentence = discardedOtherCards >= 2;
    state.hand = [];
    clearCardSelection();
    if (extendedSentence) state.maximumDays += 1;
    const jail = nearestJail(state.board, currentCell());
    enterRoomByMovementCard(cardId, jail, { collect: true });
    addLog(
      `你选择「${CARD_DEFINITIONS.surrender.name}」并弃掉了 ${discardedOtherCards} 张其他手牌，被带到最近的监牢房`
        + `${extendedSentence ? "，处刑期限延后 1 天" : "，未触发缓刑奖励"}。`,
      "card"
    );
    showToast(
      extendedSentence
        ? "已回到最近的监牢房，处刑期限延后 1 天。"
        : "已回到最近的监牢房，弃牌不足 2 张，未延后处刑期限。",
      extendedSentence ? "success" : "info"
    );
  } else if (cardId === "backpackExpansion") {
    state.handLimit = Math.min(MAXIMUM_HAND_LIMIT, state.handLimit + 1);
    addLog(`「背包格子加一」将普通手牌上限提升至 ${state.handLimit}。`, "card");
    showToast(`普通手牌上限：${state.handLimit}`, "success");
  } else if (cardId === "starMap") {
    const candidates = [...visibleTrailKeys().keys()]
      .map((key) => state.board.cells.get(key))
      .filter((cell) => !cell.revealed);
    for (let index = candidates.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(Math.random() * (index + 1));
      [candidates[index], candidates[swapIndex]] = [candidates[swapIndex], candidates[index]];
    }
    const revealCount = Math.min(
      candidates.length,
      Math.max(candidates.length ? 3 : 0, Math.ceil(candidates.length * 0.25))
    );
    candidates.slice(0, revealCount).forEach((cell) => { cell.revealed = true; });
    addLog(`「战争迷雾散开」随机揭示了视野内 ${revealCount} 个房间。`, "card");
    showToast(`随机揭示 ${revealCount} 个房间。`, revealCount ? "success" : "warning");
  } else if (cardId === "searchTechnique") {
    state.searchBonus = Math.min(0.5, state.searchBonus + 0.15);
    const chance = roomCardFindChance(state.innateCardId, state.searchBonus);
    addLog(`「按住Alt看掉落」使今天的找牌概率提升至 ${Math.round(chance * 100)}%。`, "card");
    showToast(`今天的找牌概率：${Math.round(chance * 100)}%`, "success");
  } else if (cardId === "disguiseQueen") {
    const currentBase = state.innateCardId === "displacementTeleport"
      ? "displacementBeacon"
      : state.innateCardId;
    const candidates = SETUP_INNATE_CARD_IDS.filter((candidate) => candidate !== currentBase);
    const nextCardId = candidates[Math.floor(Math.random() * candidates.length)];
    state.innateCardId = nextCardId;
    state.beaconKey = null;
    state.emergencyUsedDay = null;
    state.bigStrideReady = true;
    state.bigStrideMoveProgress = 0;
    if (nextCardId === "clearGoal" && !state.hopeExitSide) {
      activateInsideOutside("「重新捏个角色」带来的「主线目标已锁定」提供了情报");
    }
    addLog(`「重新捏个角色」将固有卡牌更换为「${CARD_DEFINITIONS[nextCardId].name}」。`, "card");
    showToast(`新的固有卡牌：${CARD_DEFINITIONS[nextCardId].name}`, "success");
  } else if (cardId === "balanceThis") {
    state.hand = state.hand.map(() => drawUnlimitedCard());
    addLog("「版本答案已更新」将所有其他普通手牌变化为了随机卡牌。", "card");
    showToast("其他普通手牌已全部变化。", "success");
  } else if (cardId === "gamblingAbyss") {
    state.hand = Array.from({ length: handCountBeforeUse }, () => "gambleLife");
    addLog(`「十连抽现在开始」将 ${handCountBeforeUse} 张普通手牌全部变成了「这次到底歪不歪」。`, "card");
    showToast(`获得 ${handCountBeforeUse} 张「这次到底歪不歪」。`, "warning");
  } else if (cardId === "gambleLife") {
    resolveGambleLife();
  } else if (cardId === "flashBomb") {
    const range = handCountBeforeUse;
    const cells = cellsWithinDistance(state.board, currentCell(), range);
    cells.forEach((cell) => { cell.revealed = true; });
    state.hand = [];
    clearCardSelection();
    addLog(`「闪光弹来一个」消耗全部手牌，揭示了 ${range} 格范围内的 ${cells.length} 个房间。`, "card");
    showToast(`闪光覆盖范围：${range} 格。`, "success");
  }

  advanceRounds(card.cost);
}

function moveByTeleport(cell, cardId, cost, cardName) {
  const foundCard = enterRoomByMovementCard(cardId, cell, { collect: true });
  addLog(`${cardName}抵达目标房间${foundCard ? "，并找到了房间中的卡牌" : ""}。`, "card");
  advanceRounds(cost);
}

function applyCardToCell(cell) {
  const index = state.selectedCardIndex;
  const cardId = selectedCardId();
  const card = activeCardDefinition(cardId);
  const key = cellKey(cell.q, cell.r);
  triggerCardMaster();

  if (cardId === "chisel") {
    cell.revealed = true;
    addLog(`「前方有隐藏道路」揭示了相邻房间：${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    advanceRounds(card.cost);
  } else if (cardId === "hack") {
    makeRoomFullyOpen(state.board, cell);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(SIDES);
    }
    addLog("「控制台已开启」将目标通道房改造为 ABCDEF。", "card");
    consumeCardAt(index);
    advanceRounds(card.cost);
  } else if (cardId === "excavate") {
    bridgeRoom(cell);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(allOpenSides(cell));
    }
    addLog(`「这条路我来修」打通目标房间，现在是 ${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    advanceRounds(card.cost);
  } else if (cardId === "directedTeleport") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, "「传送门已就绪」");
  } else if (cardId === "boldLeap") {
    cell.revealed = true;
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, "「信仰之跃」");
  } else if (cardId === "navigationScout") {
    const path = findShortestPath(state.board, currentCell(), state.accessibleSides, cell);
    consumeCardAt(index);
    if (!path) {
      addLog("「跟着任务指引走」无法找到通往目标房间的可行通路，本次使用免费。", "danger");
      showToast("不存在可行路径，本次使用免费。", "warning");
      advanceRounds(0);
      return;
    }
    for (const pathKey of path) {
      state.board.cells.get(pathKey).revealed = true;
      state.pinnedKeys.add(pathKey);
    }
    addLog(`「跟着任务指引走」揭示了一条包含 ${path.length} 个房间的最短路径。`, "card");
    showToast(`已揭示最短路径，共 ${path.length} 个房间。`, "success");
    advanceRounds(card.cost);
  } else if (cardId === "insideOutside") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, "「任务目标已更新」");
  } else if (cardId === "wallSpoon" || cardId === "notDeadEnd") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, `「${card.name}」`);
  } else if (cardId === "jumpJoker") {
    const crossedHiddenRoom = cellsBetweenDistanceTwo(state.board, currentCell(), cell)
      .some((middleCell) => !middleCell.revealed);
    consumeCardAt(index);
    if (crossedHiddenRoom) {
      if (addOrdinaryCard("jumpJoker")) {
        addLog("跳跃路径中存在未揭示房间，获得了一张新的「超级跳关」。", "card");
      }
    }
    moveByTeleport(cell, cardId, card.cost, "「超级跳关」");
  } else if (cardId === "vipPassage") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, "「氪金玩家通道」");
  } else if (cardId === "undergroundNetwork") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, "「下水道传送点」");
  } else if (cardId === "reassemble") {
    isolateRoomPassages(state.board, cell);
    if (key === cellKey(state.position.q, state.position.r)) {
      const occupiedSide = SIDES.find((side) => state.accessibleSides.has(side));
      state.accessibleSides = occupiedSide ? new Set([occupiedSide]) : new Set();
    }
    consumeCardAt(index);
    addOrdinaryCard("hack");
    addLog("「究极手开工」隔离了目标房间中的每一条通路，并获得一张「控制台已开启」。", "card");
    advanceRounds(card.cost);
  } else if (cardId === "emergencyEvade") {
    state.emergencyUsedDay = state.day;
    clearCardSelection();
    moveByTeleport(cell, cardId, card.cost, "「翻滚有无敌帧」");
  } else if (cardId === "desperateSprint") {
    const range = state.hand.length;
    consumeCardAt(index);
    enterRoomByMovementCard(cardId, cell, { collect: true });
    state.hand = [];
    addLog(`「负重拉满也要跑」跨越最多 ${range} 格抵达目标，随后丢弃了所有普通手牌。`, "card");
    advanceRounds(card.cost);
  }
}

function sideTowardCell(cell) {
  return SIDES.find((candidate) => {
    const neighbor = neighborOf(state.position, candidate);
    return neighbor.q === cell.q && neighbor.r === cell.r;
  });
}

function handleCellClick(cell) {
  if (state.gameOver || state.inspectionInProgress) return;
  const key = cellKey(cell.q, cell.r);
  if (state.selectedCardIndex !== null) {
    const activeCardId = selectedCardId();
    if (!state.targetKeys.has(key)) {
      showToast("该房间不是这张牌的合法目标。", "warning");
      return;
    }
    if (activeCardDefinition(activeCardId).target === "direction") {
      useDirectionCard(sideTowardCell(cell));
      return;
    }
    applyCardToCell(cell);
    return;
  }

  if (hexDistance(state.position, cell) !== 1) {
    if (cell.revealed) {
      const type = cell.roomType === "jail" ? "监牢房" : "通道房";
      showToast(`${type}：${patternLabel(cell.groups)}`);
    }
    return;
  }

  attemptMove(sideTowardCell(cell));
}

function attemptMove(side) {
  if (state.gameOver || state.inspectionInProgress || state.selectedCardIndex !== null) return;
  if (hasGambleLife()) {
    showToast("手牌中有「这次到底歪不歪」时，无法主动移动。", "warning");
    return;
  }
  const result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast(`当前通路无法从 ${side} 墙离开。`, "warning");
    return;
  }
  if (result.escaped) {
    endGame(true, `从${DIRECTIONS[side].label}方向逃离`);
    return;
  }

  const wasHidden = !result.target.revealed;
  const foundCard = enterRoom(result.target, result.accessibleSides, { collect: true });
  addLog(
    `${wasHidden ? "揭示并进入" : "进入"}相邻房间`
    + `${foundCard ? "，找到一张卡牌" : ""}。`
  );
  recordRegularMove();
  advanceRounds(1);
}

function recordRegularMove() {
  if (state.innateCardId !== "bigStride" || state.bigStrideReady) return;
  const charge = advanceBigStrideCharge(state.bigStrideReady, state.bigStrideMoveProgress);
  state.bigStrideReady = charge.ready;
  state.bigStrideMoveProgress = charge.progress;
  if (!state.bigStrideReady) return;
  addLog(`累计完成 ${BIG_STRIDE_CHARGE} 次常规移动，「${CARD_DEFINITIONS.bigStride.name}」已再次可用。`, "card");
  showToast(`「${CARD_DEFINITIONS.bigStride.name}」已充能。`, "success");
}

function useBigStride(side) {
  if (selectedCardId() !== "bigStride" || !state.bigStrideReady) return;
  const result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast("这个方向无法进行常规移动。", "warning");
    return;
  }

  triggerCardMaster();
  clearCardSelection();
  state.bigStrideReady = false;
  state.bigStrideMoveProgress = 0;
  if (result.escaped) {
    endGame(true, `使用「疾跑条又满了」从${DIRECTIONS[side].label}方向逃离`);
    return;
  }

  const foundCard = enterRoom(result.target, result.accessibleSides, { collect: true });
  addLog(`「疾跑条又满了」完成了一次免费常规移动${foundCard ? "，并找到一张卡牌" : ""}。`, "card");
  advanceRounds(0);
}

function useSprint(side) {
  const index = state.selectedCardIndex;
  const cardId = selectedCardId();
  if (cardId !== "sprint") return;

  let result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast("这个方向没有可以冲刺的通路。", "warning");
    return;
  }

  triggerCardMaster();
  consumeCardAt(index);
  let moved = 0;
  let steps = 0;
  while (result && steps < SPRINT_MAX_STEPS) {
    steps += 1;
    if (result.escaped) {
      endGame(true, `使用「${CARD_DEFINITIONS.sprint.name}」从${DIRECTIONS[side].label}方向逃离`);
      return;
    }
    enterRoom(result.target, result.accessibleSides, { collect: true, center: false });
    moved += 1;
    result = traverse(state.board, currentCell(), state.accessibleSides, side);
  }
  state.focusKey = cellKey(state.position.q, state.position.r);
  addLog(`「不要停下来啊」连续穿过 ${moved} 个房间。`, "card");
  advanceRounds(CARD_DEFINITIONS.sprint.cost);
}

function useSpinScout(side) {
  const index = state.selectedCardIndex;
  if (selectedCardId() !== "spinScout") return;
  const cycle = findSmallestCycleInDirection(
    state.board,
    currentCell(),
    state.accessibleSides,
    side
  );
  triggerCardMaster();
  consumeCardAt(index);
  if (!cycle) {
    let cell = currentCell();
    let revealed = 0;
    for (let step = 0; step < 3; step += 1) {
      const neighbor = neighborOf(cell, side);
      cell = state.board.cells.get(cellKey(neighbor.q, neighbor.r));
      if (!cell) break;
      cell.revealed = true;
      state.pinnedKeys.add(cellKey(cell.q, cell.r));
      revealed += 1;
    }
    addLog(`「原地转圈找路」未找到环路，改为揭示${DIRECTIONS[side].label}方向最近的 ${revealed} 个房间。`, "card");
    showToast(`未发现环路，揭示 ${revealed} 个方向房间。`, "warning");
    advanceRounds(CARD_DEFINITIONS.spinScout.cost);
    return;
  }
  for (const key of cycle) {
    state.board.cells.get(key).revealed = true;
    state.pinnedKeys.add(key);
  }
  addLog(`「原地转圈找路」揭示了一个包含 ${cycle.length} 个房间的最小环路。`, "card");
  showToast(`已揭示最小环路，共 ${cycle.length} 个房间。`, "success");
  advanceRounds(CARD_DEFINITIONS.spinScout.cost);
}

function useDashScout(side) {
  const index = state.selectedCardIndex;
  if (selectedCardId() !== "dashScout") return;

  let cell = currentCell();
  let accessibleSides = state.accessibleSides;
  let result = traverse(state.board, cell, accessibleSides, side);
  if (!result) {
    showToast("这个方向没有可供侦察的直线通路。", "warning");
    return;
  }

  triggerCardMaster();
  consumeCardAt(index);
  let revealed = 0;
  while (result && !result.escaped) {
    cell = result.target;
    accessibleSides = result.accessibleSides;
    cell.revealed = true;
    state.pinnedKeys.add(cellKey(cell.q, cell.r));
    revealed += 1;
    result = traverse(state.board, cell, accessibleSides, side);
  }
  addLog(`「先把地图点亮」沿${DIRECTIONS[side].label}方向连续揭示了 ${revealed} 个房间。`, "card");
  showToast(`直线侦察完成：揭示 ${revealed} 个房间。`, "success");
  advanceRounds(0);
}

function useDirectionCard(side) {
  if (!side || state.selectedCardIndex === null) return;
  const cardId = selectedCardId();
  if (cardId === "sprint") useSprint(side);
  else if (cardId === "spinScout") useSpinScout(side);
  else if (cardId === "dashScout") useDashScout(side);
  else if (cardId === "bigStride") useBigStride(side);
}

function advanceRounds(cost) {
  collectPendingCardInCurrentRoom();
  if (state.gameOver || cost === 0) {
    render();
    return;
  }
  const clock = advanceClock(state.day, state.turn, cost, state.maximumDays, ROUNDS_PER_DAY);
  if (clock.gameEnded) {
    beginInspection(null, true);
    return;
  }
  if (!clock.dayEnded) {
    state.turn = clock.turn;
    render();
    return;
  }
  beginInspection(clock.day, false);
}

function resolveDayEndInspection() {
  const room = currentCell();
  const inspection = resolveInspection(room.roomType, state.cloakCharges);
  state.cloakCharges = inspection.cloakCharges;
  if (inspection.outcome === "safe") {
    addLog("典狱长完成查房。你藏在监牢房中，平安无事。", "system");
    return {
      caught: false,
      detail: "你身处监牢房，顺利躲过了今晚的查房。"
    };
  } else if (inspection.outcome === "cloaked") {
    addLog("典狱长经过通道房，但草丛里没有人隐藏了你的踪迹。", "card");
    return {
      caught: false,
      detail: "草丛里没有人隐藏了你的踪迹。"
    };
  } else {
    const jail = chooseRandomJail(state.board, Math.random, cellKey(room.q, room.r));
    const pocketProtected = state.innateCardId === "hiddenPocket";
    const caughtHand = resolveCaughtHand(state.hand, state.innateCardId);
    state.hand = caughtHand.hand;
    clearCardSelection();
    const foundCard = enterRoom(jail, allOpenSides(jail), { collect: true });
    addLog(
      pocketProtected
        ? `查房时你被抓回随机监牢房，但「背包还有一格」保住了全部 ${caughtHand.retainedCount} 张原有手牌。`
        : "查房时你暴露在通道中，被抓回随机监牢房，普通手牌全部丢失。",
      "danger"
    );
    return {
      caught: true,
      detail: pocketProtected
        ? "你被押回随机监牢房，但「背包还有一格」保住了全部手牌。"
        : foundCard
          ? "你被押回随机监牢房，旧手牌全部丢失，但在新房间找到了一张牌。"
          : "你被押回随机监牢房，并失去了全部普通手牌。"
    };
  }
}

function beginInspection(nextDay, gameEnded) {
  state.inspectionInProgress = true;
  state.turn = ROUNDS_PER_DAY;
  clearCardSelection();
  clearTimeout(toastTimer);
  elements.toast.classList.remove("visible");
  const transitionId = state.inspectionTransitionId + 1;
  state.inspectionTransitionId = transitionId;
  elements.inspectionModal.classList.remove("safe", "caught");
  elements.inspectionKicker.textContent = "NIGHT INSPECTION";
  elements.inspectionTitle.textContent = `第 ${state.day} 天结束...`;
  elements.inspectionText.textContent = "典狱长查房中...";
  render();
  showModal(elements.inspectionModal);

  setTimeout(() => {
    if (state.inspectionTransitionId !== transitionId) return;
    const result = resolveDayEndInspection();
    elements.inspectionModal.classList.add(result.caught ? "caught" : "safe");
    elements.inspectionKicker.textContent = result.caught ? "CAUGHT" : "ALL CLEAR";
    elements.inspectionTitle.textContent = result.caught ? "你被抓到了！" : "今夜平安无事";
    elements.inspectionText.textContent = result.detail;

    setTimeout(() => {
      if (state.inspectionTransitionId !== transitionId) return;
      hideModal(elements.inspectionModal);
      state.inspectionInProgress = false;
      if (gameEnded) {
        endGame(false, `第 ${state.maximumDays} 天已经结束`);
        return;
      }
      startNextDay(nextDay);
    }, INSPECTION_RESULT_DURATION);
  }, INSPECTION_SEARCH_DURATION);
}

function startNextDay(nextDay) {
  state.day = nextDay;
  state.turn = 1;
  state.searchBonus = 0;
  addLog(`第 ${state.day} 天开始。`, "system");
  grantPerseveranceSpoon();
  render();
}

function endGame(won, detail) {
  state.gameOver = true;
  clearCardSelection();
  if (won) {
    elements.resultSeal.textContent = "逃";
    elements.resultKicker.textContent = "MISSION COMPLETE";
    elements.resultTitle.textContent = "你逃出生天了";
    elements.resultText.textContent = `${detail}。完成时间：第 ${state.day} 天，第 ${state.turn} 回合。`;
    addLog("成功离开监狱边界。", "card");
  } else {
    elements.resultSeal.textContent = "囚";
    elements.resultKicker.textContent = `DAY ${state.maximumDays} ENDED`;
    elements.resultTitle.textContent = "处刑日已经到来";
    elements.resultText.textContent = `${detail}。你没能在处刑期限前离开这座监狱。`;
    addLog(`第 ${state.maximumDays} 天结束，越狱失败。`, "danger");
  }
  render();
  setTimeout(() => showModal(elements.resultModal), 350);
}

function corridorSvg(cell, activeSides = null) {
  if (!cell.revealed) return "";
  const points = {
    A: [50, 2], B: [86.5, 22], C: [86.5, 64.6],
    D: [50, 84.6], E: [13.5, 64.6], F: [13.5, 22]
  };
  const hubs = cell.groups.length === 1
    ? [[50, 43.3]]
    : cell.groups.map((group) => {
      const center = group.reduce(
        (sum, side) => [sum[0] + points[side][0], sum[1] + points[side][1]],
        [0, 0]
      ).map((value) => value / group.length);
      return [50 + (center[0] - 50) * 0.42, 43.3 + (center[1] - 43.3) * 0.42];
    });
  const paths = cell.groups.map((group, groupIndex) => {
    const [hx, hy] = hubs[groupIndex];
    const isActive = activeSides
      ? group.some((side) => activeSides.has(side))
      : false;
    const lines = group.map((side) => {
      const [x, y] = points[side];
      return `<path d="M ${x} ${y} L ${hx} ${hy}" />`;
    }).join("");
    return `
      <g class="corridor-group ${isActive ? "active-branch" : "inactive-branch"}">
        ${lines}<circle cx="${hx}" cy="${hy}" r="2.8" />
      </g>`;
  }).join("");
  const labels = SIDES.map((side) => {
    const [x, y] = points[side];
    const lx = 50 + (x - 50) * 0.78;
    const ly = 43.3 + (y - 43.3) * 0.73 + 2;
    const isActive = activeSides?.has(side);
    return `<text class="${isActive ? "active-side-label" : ""}" x="${lx}" y="${ly}">${side}</text>`;
  }).join("");
  return `<svg viewBox="0 0 100 86.6" aria-hidden="true">${paths}${labels}</svg>`;
}

function renderBoard() {
  const size = 34;
  const hexWidth = size * 2;
  const hexHeight = Math.sqrt(3) * size;
  const padding = 70;
  const currentKey = cellKey(state.position.q, state.position.r);
  const visibility = computeVisibility(
    state.board,
    state.trailKeys,
    currentKey,
    state.pinnedKeys,
    visibilityExtensionSide()
  );
  const visibleCells = [...visibility.keys()].map((key) => state.board.cells.get(key));
  const positions = visibleCells.map((cell) => ({
    cell,
    x: size * 1.5 * cell.q,
    y: hexHeight * (cell.r + cell.q / 2)
  }));
  const minX = Math.min(...positions.map((item) => item.x));
  const minY = Math.min(...positions.map((item) => item.y));
  const maxX = Math.max(...positions.map((item) => item.x));
  const maxY = Math.max(...positions.map((item) => item.y));
  const boardWidth = maxX - minX + hexWidth + padding * 2;
  const boardHeight = maxY - minY + hexHeight + padding * 2;

  elements.board.style.width = `${boardWidth}px`;
  elements.board.style.height = `${boardHeight}px`;
  elements.board.style.transform = `scale(${state.zoom})`;

  const roomMarkup = positions.map(({ cell, x, y }) => {
    const key = cellKey(cell.q, cell.r);
    const opacity = visibility.get(key);
    const left = x - minX + padding;
    const top = y - minY + padding;
    const isPlayer = key === currentKey;
    const classes = [
      "hex-room",
      cell.revealed ? "revealed" : "hidden-room",
      cell.revealed && cell.roomType === "jail" ? "jail-room" : "",
      cell.entered ? "visited-room" : "",
      cell.revealed && !cell.entered ? "unentered-room" : "",
      cell.cardAvailable ? "pending-card-room" : "",
      isPlayer ? "player-room" : "",
      state.targetKeys.has(key) ? "valid-target" : "",
      state.homeHintKey === key ? "home-hint-room" : "",
      state.beaconKey === key ? "beacon-room" : ""
    ].filter(Boolean).join(" ");
    const description = cell.revealed
      ? `${cell.roomType === "jail" ? "监牢房" : "通道房"}，${patternLabel(cell.groups) || "无通路"}，`
        + `${cell.entered ? "已经探索" : "尚未探索"}`
        + `${cell.cardAvailable ? "，房间内有待拾取卡牌" : ""}`
      : "未揭示房间";
    return `
      <button class="${classes}" data-cell-key="${key}" type="button"
        style="left:${left}px;top:${top}px;opacity:${opacity}"
        aria-label="${description}${isPlayer ? "，玩家所在位置" : ""}">
        <span class="room-face">
          ${cell.revealed
            ? corridorSvg(cell, isPlayer ? state.accessibleSides : null)
            : `<span class="card-back"><i></i><b>?</b></span>`}
          ${cell.revealed && cell.roomType === "jail" ? `<span class="prison-label">监牢</span>` : ""}
          ${state.beaconKey === key ? `<span class="beacon-label">信标</span>` : ""}
          ${state.targetKeys.has(key) ? `<span class="target-ring"></span>` : ""}
        </span>
        ${cell.revealed && !cell.entered ? `<span class="room-visit-label">未探</span>` : ""}
        ${cell.cardAvailable ? `<span class="room-card-label">牌</span>` : ""}
        ${isPlayer ? `
          <span class="player-arrows" aria-hidden="true">
            ${SIDES.map((side) => `<i class="player-arrow-${side.toLowerCase()}"></i>`).join("")}
          </span>
        ` : ""}
      </button>`;
  }).join("");

  const escapeOffsets = {
    A: [34, -25],
    B: [81, 2],
    C: [81, 57],
    D: [34, 84],
    E: [-13, 57],
    F: [-13, 2]
  };
  const currentPosition = positions.find(({ cell }) => cellKey(cell.q, cell.r) === currentKey);
  const escapeSides = !state.gameOver
    && !state.inspectionInProgress
    && state.selectedCardIndex === null
    && !hasGambleLife()
    ? outsideExitSides(state.board, currentCell(), state.accessibleSides)
    : [];
  const escapeMarkup = currentPosition
    ? escapeSides.map((side) => {
      const [offsetX, offsetY] = escapeOffsets[side];
      const left = currentPosition.x - minX + padding + offsetX;
      const top = currentPosition.y - minY + padding + offsetY;
      return `
        <button class="escape-button escape-${side.toLowerCase()}" data-escape-side="${side}"
          type="button" style="left:${left}px;top:${top}px"
          aria-label="从${DIRECTIONS[side].label}方向逃出监狱">
          <strong>逃出！</strong><small>${side}</small>
        </button>`;
    }).join("")
    : "";
  elements.board.innerHTML = roomMarkup + escapeMarkup;

  elements.board.querySelectorAll("[data-cell-key]").forEach((button) => {
    button.addEventListener("click", () => handleCellClick(state.board.cells.get(button.dataset.cellKey)));
  });
  elements.board.querySelectorAll("[data-escape-side]").forEach((button) => {
    button.addEventListener("click", () => attemptMove(button.dataset.escapeSide));
  });

  requestAnimationFrame(() => {
    const focusKey = state.focusKey ?? currentKey;
    const focus = elements.board.querySelector(`[data-cell-key="${focusKey}"]`);
    if (focus) focus.scrollIntoView({ block: "center", inline: "center" });
    state.focusKey = null;
  });
}

function renderHand() {
  elements.handCount.textContent = state.hand.length;
  elements.handLimit.textContent = state.handLimit;
  if (!state.hand.length) {
    elements.hand.innerHTML = `<div class="empty-hand">普通手牌为空。首次进入新房间时有概率找到卡牌。</div>`;
  } else {
    elements.hand.innerHTML = state.hand.map((cardId, index) => {
      const card = activeCardDefinition(cardId);
      const costLabel = card.cost === 0 ? "免费" : `${card.cost} 回合`;
      const locked = hasGambleLife() && cardId !== "gambleLife";
      return `
        <button class="game-card ${card.cost >= 2 ? "rare" : ""} ${locked ? "gamble-locked" : ""} ${state.selectedCardIndex === index ? "selected" : ""}"
          data-card-index="${index}" type="button" ${locked ? "disabled" : ""}>
          <span class="card-top"><i>${card.icon}</i></span>
          <small class="card-cost">${costLabel}</small>
          <strong>${card.name}</strong>
          ${cardTagsMarkup(card.tags)}
          <p>${card.description}</p>
          <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
        </button>`;
    }).join("");
  }
  const innateLocked = hasGambleLife();
  const restCard = activeCardDefinition("rest");
  const innateCard = activeCardDefinition(state.innateCardId);
  const innateCost = innateCard.passive
    ? "被动"
    : innateCard.cost === 0 ? "免费" : `${innateCard.cost} 回合`;
  const bigStrideCooling = state.innateCardId === "bigStride" && !state.bigStrideReady;
  elements.innateHand.innerHTML = `
    <button class="game-card innate-card ${innateLocked ? "gamble-locked" : ""} ${state.selectedCardIndex === -2 ? "selected" : ""}"
      data-fixed-innate-card type="button" ${innateLocked ? "disabled" : ""}>
      <span class="card-top"><i>${restCard.icon}</i></span>
      <small class="card-cost">1 回合</small>
      <strong>${restCard.name}</strong>
      ${cardTagsMarkup(restCard.tags)}
      <p>${restCard.description}</p>
      <span class="card-number">默认</span>
    </button>
    <button class="game-card innate-card ${innateCard.passive ? "passive-card" : ""} ${innateLocked || bigStrideCooling ? "gamble-locked" : ""} ${state.selectedCardIndex === -1 ? "selected" : ""}"
      data-innate-card type="button" ${innateCard.passive || innateLocked || bigStrideCooling ? "disabled" : ""}>
      <span class="card-top"><i>${innateCard.icon}</i></span>
      <small class="card-cost">${innateCost}</small>
      <strong>${innateCard.name}</strong>
      ${cardTagsMarkup(innateCard.tags)}
      <p>${innateCard.description}</p>
      <span class="card-number">${bigStrideCooling ? `${state.bigStrideMoveProgress}/${BIG_STRIDE_CHARGE}` : "选择"}</span>
    </button>`;

  elements.hand.querySelectorAll("[data-card-index]").forEach((button) => {
    button.addEventListener("click", () => selectCard(Number(button.dataset.cardIndex)));
  });
  if (!innateLocked) {
    elements.innateHand.querySelector("[data-fixed-innate-card]")
      .addEventListener("click", () => selectCard(-2));
  }
  if (!innateCard.passive && !innateLocked && !bigStrideCooling) {
    elements.innateHand.querySelector("[data-innate-card]")
      .addEventListener("click", () => selectCard(-1));
  }
}

function renderInspector() {
  if (state.selectedCardIndex === null) {
    elements.activeCardName.textContent = "未选择卡牌";
    elements.activeCardDescription.textContent = "固有主动牌可重复使用；固有被动牌不能使用，但效果持续生效。";
    elements.activeCardTags.innerHTML = "";
    elements.actionBadge.textContent = state.cloakCharges
      ? `隐身保护 ×${state.cloakCharges}`
      : "等待行动";
    elements.actionBadge.className = `action-badge ${state.cloakCharges ? "free" : "neutral"}`;
    elements.cancelCard.classList.add("hidden");
    elements.statusTitle.textContent = state.hopeExitSide
      ? `希望的出口：${DIRECTIONS[state.hopeExitSide].label}方向`
      : "探索未知监狱，寻找边缘出口";
    return;
  }

  const card = activeCardDefinition(selectedCardId());
  elements.activeCardName.textContent = card.name;
  elements.activeCardDescription.textContent = card.description;
  elements.activeCardTags.innerHTML = cardTagsMarkup(card.tags, "inspector-tag-list");
  elements.actionBadge.textContent = card.cost === 0 ? "免费使用" : `消耗 ${card.cost} 回合`;
  elements.actionBadge.className = `action-badge ${card.cost === 0 ? "free" : "cost"}`;
  elements.cancelCard.classList.remove("hidden");
  elements.statusTitle.textContent = card.target === "direction"
    ? `正在使用「${card.name}」· 请选择方向或对应的邻接房间`
    : `正在使用「${card.name}」· 请选择高亮房间`;
}

function renderStats() {
  const daysRemaining = state.maximumDays - state.day + 1;
  const roundsRemaining = ROUNDS_PER_DAY - state.turn + 1;
  const totalRemaining = (state.maximumDays - state.day) * ROUNDS_PER_DAY + roundsRemaining;
  elements.dayLabel.textContent = `${String(state.day).padStart(2, "0")} / ${state.maximumDays}`;
  elements.turnLabel.textContent = `${String(state.turn).padStart(2, "0")} / ${ROUNDS_PER_DAY}`;
  elements.countdownLabel.textContent = `${daysRemaining} 天`;
  elements.actionsLeft.textContent = roundsRemaining;
  elements.turnProgress.style.width = `${(totalRemaining / (state.maximumDays * ROUNDS_PER_DAY)) * 100}%`;
  elements.inspectionWarning.classList.toggle("hidden", state.turn !== ROUNDS_PER_DAY);

  const cell = currentCell();
  const type = cell.roomType === "jail" ? "监牢房" : "通道房";
  elements.roomCoordinate.textContent = `${type} · 已进入${cell.cardAvailable ? " · 有卡牌待拾取" : ""}`;
  elements.roomPattern.textContent = patternLabel(cell.groups) || "【】";
  elements.accessibleText.textContent = state.accessibleSides.size
    ? `当前可抵达：${[...state.accessibleSides].join("、")} 墙`
    : "当前房间没有可用通路";

  const activeCardId = selectedCardId();
  const selectedCard = activeCardId ? activeCardDefinition(activeCardId) : null;
  const gambleLocked = hasGambleLife();
  document.querySelectorAll("[data-direction]").forEach((button) => {
    const side = button.dataset.direction;
    const canMove = Boolean(traverse(state.board, cell, state.accessibleSides, side));
    const canMoveNormally = canMove;
    const directionCard = selectedCard?.target === "direction";
    const canUseDirection = activeCardId === "spinScout"
      || ((activeCardId === "sprint" || activeCardId === "bigStride" || activeCardId === "dashScout") && canMove);
    const enabled = gambleLocked
      ? false
      : selectedCard ? directionCard && canUseDirection : canMoveNormally;
    button.classList.toggle("blocked", !enabled);
    button.classList.remove("miracle-move");
    button.classList.toggle("edge-hint", state.hopeExitSide === side);
    button.disabled = state.gameOver || state.inspectionInProgress || !enabled;
  });

  elements.hopeExitGlow.className = state.hopeExitSide
    ? `hope-exit-glow hope-${state.hopeExitSide.toLowerCase()}`
    : "hope-exit-glow";
}

function renderLogs() {
  elements.gameLog.innerHTML = state.logs.map((entry) => `
    <li class="${entry.type}">
      <span>D${entry.day}.${entry.turn}</span>
      <p>${entry.message}</p>
    </li>
  `).join("");
}

function render() {
  if (!state.board) return;
  renderStats();
  renderBoard();
  renderHand();
  renderInspector();
  renderLogs();
  elements.zoomLabel.textContent = `${Math.round(state.zoom * 100)}%`;
}

function updateSetupPreview() {
  const sideLength = Number(elements.boardSize.value);
  elements.sizeOutput.textContent = sideLength;
  elements.jailRatioOutput.textContent = `${elements.jailRatio.value}%`;
  elements.boardCellCount.textContent = String(1 + 3 * (sideLength - 1) * sideLength);
}

function renderStaticCardTags() {
  document.querySelectorAll('.innate-options input[name="innateCard"]').forEach((input) => {
    const card = CARD_DEFINITIONS[input.value];
    const description = input.nextElementSibling.querySelector("small");
    description.insertAdjacentHTML("beforebegin", cardTagsMarkup(card.tags, "setup-card-tags"));
  });
  elements.cardTagLegend.innerHTML = cardTagsMarkup(CARD_TAGS, "tag-legend-list");
}

elements.boardSize.addEventListener("input", updateSetupPreview);
elements.jailRatio.addEventListener("input", updateSetupPreview);
elements.startButton.addEventListener("click", startGame);
elements.restartButton.addEventListener("click", () => {
  elements.setupModal.querySelector("[data-close-modal]").classList.remove("hidden");
  showModal(elements.setupModal);
});
elements.rulesButton.addEventListener("click", () => showModal(elements.rulesModal));
elements.playAgainButton.addEventListener("click", () => {
  hideModal(elements.resultModal);
  showModal(elements.setupModal);
});
document.querySelectorAll("[data-close-modal]").forEach((button) => {
  button.addEventListener("click", () => hideModal(button.closest(".modal-backdrop")));
});
elements.cancelCard.addEventListener("click", cancelCardSelection);
document.querySelectorAll("[data-direction]").forEach((button) => {
  button.addEventListener("click", () => {
    if (state.selectedCardIndex !== null) useDirectionCard(button.dataset.direction);
    else attemptMove(button.dataset.direction);
  });
});
document.querySelector("#zoomIn").addEventListener("click", () => {
  state.zoom = Math.min(1.35, state.zoom + 0.1);
  render();
});
document.querySelector("#zoomOut").addEventListener("click", () => {
  state.zoom = Math.max(0.55, state.zoom - 0.1);
  render();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && state.selectedCardIndex !== null) cancelCardSelection();
  const side = event.key.toUpperCase();
  if (!event.repeat && SIDES.includes(side)) {
    if (state.selectedCardIndex !== null) useDirectionCard(side);
    else attemptMove(side);
  }
});

renderStaticCardTags();
updateSetupPreview();
showModal(elements.setupModal);
