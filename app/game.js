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
  hasDeadEndPassage,
  bridgeRoom,
  addSideToRoom,
  makeRoomFullyOpen,
  isolateRoomPassages,
  randomizeRoomPassages,
  convertRoomToJail,
  connectRoomSides,
  twoSegmentStraightRoutes,
  digRoute,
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
  advanceClock
} from "./engine.js";
import {
  CARD_TAGS,
  CARD_TAG_VISUALS,
  CARD_RARITY_VISUALS,
  CARD_DEFINITIONS,
  BIG_STRIDE_CHARGE,
  SPRINT_MAX_STEPS,
  MAX_NIMBLE_HANDS_LAYERS,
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
  bigStrideReady: true,
  bigStrideMoveProgress: 0,
  beaconKey: null,
  selectedCardIndex: null,
  targetKeys: new Set(),
  trailKeys: new Set(),
  pinnedKeys: new Set(),
  hopeExitSide: null,
  homeHintKey: null,
  statuses: [],
  taskStats: {
    modifiedRooms: 0,
    gamblingCardsUsed: 0,
    creativeModeCharge: 2
  },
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
  returnCurrentRoom: document.querySelector("#returnCurrentRoom"),
  cardTagLegend: document.querySelector("#cardTagLegend"),
  playerStatuses: document.querySelector("#playerStatuses"),
  cardDetailTooltip: document.querySelector("#cardDetailTooltip")
};

function currentCell() {
  return state.board.cells.get(cellKey(state.position.q, state.position.r));
}

function cardTagsMarkup(tags, rarity, extraClass = "") {
  const rarityVisual = CARD_RARITY_VISUALS[rarity];
  return `
    <span class="card-tags ${extraClass}">
      ${tags.map((tag) => `<span class="card-tag" data-card-tag="${tag}">${tag}</span>`).join("")}
      <span class="card-tag rarity-tag" data-card-rarity="${rarity}"
        style="--rarity-color:${rarityVisual.color};--rarity-rgb:${rarityVisual.rgb}">${rarity}</span>
    </span>
  `;
}

function cardVisualStyle(card) {
  const visual = CARD_TAG_VISUALS[card.primaryTag];
  return [
    `--card-color:${visual.color}`,
    `--card-rgb:${visual.rgb}`
  ].join(";");
}

function cardIconMarkup(card) {
  return `<i class="card-tag-icon" data-card-icon="${card.primaryTag}" aria-label="${card.primaryTag}"></i>`;
}

const CARD_RELATED_IDS = {
  emergencyEvade: ["oracleNetwork"],
  hiddenPocket: ["creativeMode"],
  perseverance: ["loadedDice", "gambleLife"],
  loadedDice: ["gambleLife", "hiddenTunnel"],
  displacementBeacon: ["displacementTeleport"],
  displacementTeleport: ["displacementBeacon"],
  reassemble: ["hack"],
  gamblingAbyss: ["gambleLife"],
  gambleLife: ["hiddenTunnel", "wonderJourney"],
  chargedLeap: ["rest"],
  dragonDrill: ["hack"],
  photonArchitect: ["hack", "excavate", "buildJail", "reforger"],
  creativeMode: ["hack"]
};

const TARGET_LABELS = {
  instant: "立即生效",
  passive: "持续被动",
  direction: "选择一个方向",
  adjacentUnrevealed: "相邻未揭示房间",
  revealedPassage: "已揭示通道房",
  revealedMultiple: "已揭示多通道房",
  anyRevealed: "任意已揭示房间",
  nearbyUnrevealed: "4 格内未揭示房间",
  nearbyAny: "4 格内任意房间",
  adjacentAny: "任意相邻房间",
  distanceTwoRevealed: "恰好 2 格的已揭示房间",
  anyRevealedJail: "任意已揭示监牢房",
  visibleAny: "视野内任意房间",
  anyRevealedIncludingCurrent: "任意已揭示房间（含当前）",
  hopeDirectionRevealed: "希望出口方向已揭示房间",
  handRangeAny: "手牌数量范围内任意房间",
  chargeRangeAny: "充能范围内任意房间",
  withinFiveAny: "5 格内任意房间",
  revealedFourOpen: "至少四面通路的已揭示房间"
};

function costLabel(card) {
  if (card.passive) return "被动";
  return card.cost === 0 ? "免费" : `${card.cost} 回合`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function relatedCardMarkup(cardId) {
  const relatedIds = CARD_RELATED_IDS[cardId] ?? [];
  if (!relatedIds.length) return "";
  return `
    <div class="card-tooltip-related">
      <h4>关联 / 衍生卡牌</h4>
      ${relatedIds.map((relatedId) => {
        const related = CARD_DEFINITIONS[relatedId];
        if (!related) return "";
        return `
          <article>
            <strong>${escapeHtml(related.name)}</strong>
            <span>${escapeHtml(related.passive ? "被动" : related.cost === 0 ? "免费" : `${related.cost} 回合`)}</span>
            ${cardTagsMarkup(related.tags, related.rarity, "tooltip-tag-list")}
            <p>${escapeHtml(related.description)}</p>
          </article>
        `;
      }).join("")}
    </div>
  `;
}

function cardTooltipMarkup(cardId, cardState = null) {
  const card = state.board
    ? activeCardDefinition(cardId, cardState)
    : CARD_DEFINITIONS[cardId];
  const progress = state.board ? cardProgressLabel(cardId) : null;
  const target = TARGET_LABELS[card.target] ?? card.target;
  return `
    <div class="card-tooltip-head" style="${cardVisualStyle(card)}">
      ${cardIconMarkup(card)}
      <div>
        <h3>${escapeHtml(card.name)}</h3>
        <span>${escapeHtml(costLabel(card))}${progress ? ` · 进度 ${escapeHtml(progress)}` : ""}</span>
      </div>
    </div>
    ${cardTagsMarkup(card.tags, card.rarity, "tooltip-tag-list")}
    <dl>
      <div><dt>目标</dt><dd>${escapeHtml(target)}</dd></div>
      <div><dt>首要标签</dt><dd>${escapeHtml(card.primaryTag)}</dd></div>
    </dl>
    <p class="card-tooltip-description">${escapeHtml(card.description)}</p>
    ${card.nameSource ? `<p class="card-tooltip-source">卡名来源：${escapeHtml(card.nameSource)}</p>` : ""}
    ${relatedCardMarkup(cardId)}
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
  return handCardId(state.hand[state.selectedCardIndex]);
}

function selectedHandCard() {
  return state.selectedCardIndex >= 0 ? state.hand[state.selectedCardIndex] : null;
}

function createHandCard(cardId) {
  return {
    id: cardId,
    charge: 0,
    usesRemaining: CARD_DEFINITIONS[cardId].uses ?? 1
  };
}

function handCardId(card) {
  return typeof card === "string" ? card : card.id;
}

function cardTitle(cardId) {
  return `「${CARD_DEFINITIONS[cardId].name}」`;
}

function cardProgressLabel(cardId) {
  if (cardId === "emergencyEvade") return `${Math.min(8, revealedJailProgress())}/8`;
  if (cardId === "hiddenPocket") return `${Math.min(10, state.taskStats.modifiedRooms)}/10`;
  if (cardId === "perseverance") return `${Math.min(10, state.taskStats.gamblingCardsUsed)}/10`;
  if (cardId === "creativeMode" && state.taskStats.creativeModeCharge < 2) {
    return `${state.taskStats.creativeModeCharge}/2`;
  }
  return null;
}

function clearCardSelection() {
  state.selectedCardIndex = null;
  state.targetKeys.clear();
}

function addOrdinaryCard(cardId) {
  if (state.hand.length >= state.handLimit) return false;
  state.hand.push(createHandCard(cardId));
  return true;
}

function hasGambleLife() {
  return state.hand.some((card) => handCardId(card) === "gambleLife");
}

function hasStatus(statusId) {
  return state.statuses.some((status) => status.id === statusId);
}

function getStatus(statusId) {
  return state.statuses.find((status) => status.id === statusId) ?? null;
}

function addStatus(statusId, details = {}) {
  const existing = state.statuses.find((status) => status.id === statusId);
  if (existing) {
    Object.assign(existing, details);
    return existing;
  }
  const status = { id: statusId, ...details };
  state.statuses.push(status);
  return status;
}

function removeStatus(statusId) {
  const index = state.statuses.findIndex((status) => status.id === statusId);
  if (index !== -1) state.statuses.splice(index, 1);
}

function nimbleHandsLayers() {
  const status = getStatus("nimbleHands");
  return status
    ? (status.permanentLayers ?? 0) + (status.temporaryLayers ?? 0)
    : 0;
}

function addNimbleHandsLayer({ permanent = false } = {}) {
  const status = getStatus("nimbleHands") ?? addStatus("nimbleHands", {
    permanentLayers: 0,
    temporaryLayers: 0
  });
  if (nimbleHandsLayers() >= MAX_NIMBLE_HANDS_LAYERS) return false;
  const field = permanent ? "permanentLayers" : "temporaryLayers";
  status[field] = (status[field] ?? 0) + 1;
  return true;
}

function clearTemporaryNimbleHands() {
  const status = getStatus("nimbleHands");
  if (!status) return;
  status.temporaryLayers = 0;
  if ((status.permanentLayers ?? 0) === 0) removeStatus("nimbleHands");
}

function revealedJailProgress() {
  let progress = 0;
  for (const key of state.board.jailKeys) {
    const cell = state.board.cells.get(key);
    if (!cell?.revealed) continue;
    progress += cell.entered ? 2 : 1;
  }
  return progress;
}

function gamblingMissionActive() {
  return state.innateCardId === "perseverance" || state.innateCardId === "loadedDice";
}

function transformInnateCard(nextCardId, message) {
  state.innateCardId = nextCardId;
  state.selectedCardIndex = null;
  state.targetKeys.clear();
  addLog(message, "card");
  showToast(`固有卡牌变为${cardTitle(nextCardId)}。`, "success");
}

function revealAllJails() {
  for (const key of state.board.jailKeys) {
    const cell = state.board.cells.get(key);
    if (!cell) continue;
    cell.revealed = true;
    state.pinnedKeys.add(key);
  }
}

function checkInnateTaskCompletion() {
  if (state.innateCardId === "emergencyEvade" && revealedJailProgress() >= 8) {
    revealAllJails();
    transformInnateCard("oracleNetwork", `${cardTitle("emergencyEvade")}任务完成：所有监牢房已揭示。`);
  } else if (state.innateCardId === "hiddenPocket" && state.taskStats.modifiedRooms >= 10) {
    state.taskStats.creativeModeCharge = 2;
    transformInnateCard("creativeMode", `${cardTitle("hiddenPocket")}任务完成：你已累计改造 10 个房间。`);
  } else if (state.innateCardId === "perseverance" && state.taskStats.gamblingCardsUsed >= 10) {
    transformInnateCard("loadedDice", `${cardTitle("perseverance")}任务完成：命运的随机结果已被改写。`);
  }
}

function openSidesSet(cell) {
  return new Set(allOpenSides(cell));
}

function removeSideFromRoom(cell, side) {
  const before = allOpenSides(cell).length;
  cell.groups = cell.groups
    .map((group) => group.filter((candidate) => candidate !== side))
    .filter((group) => group.length > 0);
  return allOpenSides(cell).length !== before;
}

function syncNeighborOpenings(cell, beforeOpenSides) {
  const afterOpenSides = openSidesSet(cell);
  for (const side of SIDES) {
    const neighbor = neighborOf(cell, side);
    const target = state.board.cells.get(cellKey(neighbor.q, neighbor.r));
    if (!target) continue;
    const opposite = DIRECTIONS[side].opposite;
    if (!beforeOpenSides.has(side) && afterOpenSides.has(side)) {
      addSideToRoom(target, opposite);
    } else if (beforeOpenSides.has(side) && !afterOpenSides.has(side)) {
      removeSideFromRoom(target, opposite);
    }
  }
}

function registerRoomModification(cell, beforeOpenSides = openSidesSet(cell), { syncNeighbors = true } = {}) {
  if (syncNeighbors) syncNeighborOpenings(cell, beforeOpenSides);
  state.taskStats.modifiedRooms += 1;
  checkInnateTaskCompletion();
}

function applyGambleStartOfDay() {
  if (!gamblingMissionActive()) return;
  const targetCount = state.innateCardId === "loadedDice" ? state.handLimit : state.hand.length;
  state.hand = Array.from({ length: targetCount }, () => createHandCard("gambleLife"));
  addLog(`${cardTitle(state.innateCardId)}使普通手牌变为 ${targetCount} 张${cardTitle("gambleLife")}。`, "card");
}

function revealWisdomEyeRooms() {
  const status = getStatus("wisdomEye");
  if (!status) return;
  const candidates = cellsWithinDistance(state.board, currentCell(), 2)
    .filter((cell) => !cell.revealed && hasDeadEndPassage(cell));
  for (const cell of candidates) {
    cell.revealed = true;
    state.pinnedKeys.add(cellKey(cell.q, cell.r));
  }
  if (!candidates.length) return;
  status.revealedCount = (status.revealedCount ?? 0) + candidates.length;
  addLog(`【智瞳】揭示了 ${candidates.length} 个包含死路通路的房间。`, "card");
  if (status.revealedCount >= 10) {
    removeStatus("wisdomEye");
    addLog("【智瞳】累计揭示至少 10 个房间，状态已移除。", "system");
    showToast("【智瞳】已完成侦测。", "success");
  }
}

function updateCompassHopeExit() {
  if (!hasStatus("compass")) return;
  const nearest = nearestEdgeSides(state.board, currentCell());
  if (!nearest.includes(state.hopeExitSide)) state.hopeExitSide = nearest[0];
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
  addLog(`${cardTitle("cardMaster")}揭示了一个距离 ${minimumDistance} 格的房间。`, "card");
}

function collectRoomCard(cell, { guaranteed = false } = {}) {
  const result = resolveRoomCardPickup(cell, {
    hasSpace: state.hand.length < state.handLimit,
    guaranteed,
    findChance: roomCardFindChance(nimbleHandsLayers())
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
  state.hand.push(createHandCard(result.cardId));
  addLog(
    result.wasPending
      ? `你捡起了留在房间中的「${CARD_DEFINITIONS[result.cardId].name}」。`
      : `在新房间中找到「${CARD_DEFINITIONS[result.cardId].name}」。`,
    "card"
  );
  if (result.wasPending) showToast(`捡起「${CARD_DEFINITIONS[result.cardId].name}」。`, "success");
  return result.cardId;
}

function enterRoom(cell, accessibleSides, { collect = true, center = true, movement = false } = {}) {
  const firstEntry = !cell.entered;
  let foundCard = null;
  cell.revealed = true;
  cell.entered = true;
  state.position = cell;
  state.accessibleSides = new Set(accessibleSides);
  const key = cellKey(cell.q, cell.r);
  state.trailKeys.add(key);
  state.homeHintKey = null;
  if (cell.roomType === "jail" && hasStatus("vest")) {
    removeStatus("vest");
    addLog("进入监牢房后，【马甲】状态永久失去。", "system");
    showToast("进入监牢房，【马甲】状态已失去。", "warning");
  }
  updateCompassHopeExit();
  if (firstEntry && collect) {
    foundCard = collectRoomCard(cell);
  } else if (firstEntry && !collect) {
    cell.cardCollected = true;
  } else if (collect && cell.cardAvailable) {
    foundCard = collectRoomCard(cell);
  }
  if (movement) revealWisdomEyeRooms();
  checkInnateTaskCompletion();
  if (center) state.focusKey = key;
  return foundCard;
}

function movementCardArrivalSides(cardId, targetCell, sourceCell = currentCell()) {
  if (!CARD_DEFINITIONS[cardId].tags.includes("移动") && cardId !== "gambleLife") return allOpenSides(targetCell);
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
    { ...options, movement: true }
  );
}

function collectPendingCardInCurrentRoom() {
  if (!state.gameOver && currentCell().cardAvailable && state.hand.length < state.handLimit) {
    return collectRoomCard(currentCell());
  }
  return null;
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
    state.hand = [createHandCard(drawUnlimitedCard()), createHandCard(drawUnlimitedCard())];
    state.handLimit = INITIAL_HAND_LIMIT;
    state.innateCardId = document.querySelector(
      'input[name="innateCard"]:checked'
    )?.value ?? SETUP_INNATE_CARD_IDS[0];
    state.bigStrideReady = true;
    state.bigStrideMoveProgress = 0;
    state.beaconKey = null;
    state.selectedCardIndex = null;
    state.targetKeys = new Set();
    state.trailKeys = new Set();
    state.pinnedKeys = new Set();
    state.hopeExitSide = null;
    state.homeHintKey = null;
    state.statuses = [];
    state.taskStats = {
      modifiedRooms: 0,
      gamblingCardsUsed: 0,
      creativeModeCharge: 2
    };
    if (state.innateCardId === "neverEmpty") addNimbleHandsLayer({ permanent: true });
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
    if (state.innateCardId === "clearGoal") {
      activateInsideOutside(`${cardTitle("clearGoal")}自动提供了情报`);
    }
    applyGambleStartOfDay();
    addLog(
      `你带着两张普通卡牌、固有卡牌${cardTitle("rest")}和${cardTitle(state.innateCardId)}在陌生的监牢房中醒来。`,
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

function activeCardDefinition(cardId, cardState = null) {
  let card = CARD_DEFINITIONS[cardId];
  if (cardId === "insideOutside" && state.hopeExitSide) {
    card = {
      ...card,
      cost: 1,
      target: "hopeDirectionRevealed",
      description: `移动至希望的出口（${DIRECTIONS[state.hopeExitSide].label}）方向上的任意已揭示房间。`
    };
  }
  if (cardId === "bigStride" && !state.bigStrideReady) {
    const remaining = BIG_STRIDE_CHARGE - state.bigStrideMoveProgress;
    card = {
      ...card,
      description: `尚未充能。再进行 ${remaining} 次常规移动后可再次使用。`
    };
  }
  if (cardId === "chargedLeap") {
    const charge = cardState?.charge ?? 0;
    card = {
      ...card,
      description: `当前充能：${charge}。可移动到距离不大于 ${charge} 的任意房间；每使用一次「${CARD_DEFINITIONS.rest.name}」充能 +1，查房时重置。`
    };
  }
  if (cardId === "reforger") {
    const usesRemaining = cardState?.usesRemaining ?? card.uses;
    card = {
      ...card,
      description: `随机重新组合一个邻接房间的内部通路。当前剩余使用次数：${usesRemaining}。`
    };
  }
  if (cardId === "emergencyEvade") {
    const progress = Math.min(8, revealedJailProgress());
    card = {
      ...card,
      description: `任务进度：${progress}/8。已揭示监牢房计 1，已到达的监牢房额外计 1。完成后揭示所有监牢房，并变为${cardTitle("oracleNetwork")}。`
    };
  }
  if (cardId === "hiddenPocket") {
    const progress = Math.min(10, state.taskStats.modifiedRooms);
    card = {
      ...card,
      description: `任务进度：${progress}/10。每次改造牌实际修改一个房间，进度 +1。完成后变为${cardTitle("creativeMode")}。`
    };
  }
  if (cardId === "perseverance") {
    const progress = Math.min(10, state.taskStats.gamblingCardsUsed);
    card = {
      ...card,
      description: `任务进度：${progress}/10。每天开始时，所有普通手牌变为${cardTitle("gambleLife")}；每使用 1 张赌博牌，进度 +1。完成后变为${cardTitle("loadedDice")}。`
    };
  }
  if (cardId === "creativeMode" && state.taskStats.creativeModeCharge < 2) {
    card = {
      ...card,
      description: `正在冷却：${state.taskStats.creativeModeCharge}/2。再使用 ${2 - state.taskStats.creativeModeCharge} 张其他改造牌后可再次使用。`
    };
  }
  const discountStatus = getStatus("cardDiscount");
  return {
    ...card,
    cost: effectiveCardCost(card, {
      antiGravity: hasStatus("antiGravity"),
      photonArchitect: hasStatus("photonArchitect"),
      ordinaryHandDiscount: discountStatus?.stacks ?? 0,
      isOrdinaryHand: cardState !== null
    })
  };
}

function beginCardUse(cardId, index) {
  if (index >= 0 && hasStatus("cardDiscount")) {
    removeStatus("cardDiscount");
  }
  triggerCardMaster();
}

function finishCardUse(cardId) {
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
    if (state.taskStats.creativeModeCharge >= 2) {
      addLog(`${cardTitle("creativeMode")}已重新充能。`, "card");
      showToast(`${cardTitle("creativeMode")}已重新可用。`, "success");
    }
  }
  const antiGravity = getStatus("antiGravity");
  if (antiGravity && !card.tags.includes("移动")) {
    antiGravity.nonMovementUses = (antiGravity.nonMovementUses ?? 0) + 1;
    if (antiGravity.nonMovementUses >= 2) {
      removeStatus("antiGravity");
      addLog("已使用 2 张非移动牌，【反重力】状态移除。", "system");
    }
  }

  const photonArchitect = getStatus("photonArchitect");
  if (photonArchitect && card.tags.includes("改造")) {
    if (photonArchitect.skipGenerationOnce) {
      delete photonArchitect.skipGenerationOnce;
    } else {
      const generatedCardId = drawCardByTag("改造");
      if (generatedCardId && addOrdinaryCard(generatedCardId)) {
        addLog(`【光子建筑师】生成了一张${cardTitle(generatedCardId)}。`, "card");
      } else {
        addLog("【光子建筑师】生成了改造牌，但普通手牌已满。", "danger");
      }
    }
  }
  checkInnateTaskCompletion();
}

function completeCardUse(cardId, cost) {
  finishCardUse(cardId);
  advanceRounds(cost);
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
  if (rule === "chargeRangeAny") {
    return distance > 0 && distance <= (selectedHandCard()?.charge ?? 0);
  }
  if (rule === "withinFiveAny") {
    return distance <= 5;
  }
  if (rule === "revealedFourOpen") {
    return cell.revealed && allOpenSides(cell).length >= 4;
  }
  return false;
}

function selectCard(index) {
  if (state.gameOver || state.inspectionInProgress) return;
  if (state.selectedCardIndex === index) {
    cancelCardSelection();
    return;
  }

  const handCard = index >= 0 ? state.hand[index] : null;
  const cardId = index === -2 ? "rest" : index === -1 ? state.innateCardId : handCardId(handCard);
  const card = activeCardDefinition(cardId, handCard);
  if (hasGambleLife() && cardId !== "gambleLife") {
    showToast(`手牌中有${cardTitle("gambleLife")}时，只能使用${cardTitle("gambleLife")}。`, "warning");
    return;
  }
  if (cardId === "hiddenTunnel" && state.turn !== 1) {
    showToast(`${cardTitle("hiddenTunnel")}只能在每天的第 1 回合使用。`, "warning");
    return;
  }
  if (cardId === "goodBehavior" && currentCell().roomType !== "jail") {
    showToast(`${cardTitle("goodBehavior")}只能在监牢房中使用。`, "warning");
    return;
  }
  if (cardId === "goodBehavior" && state.hand.length > 1) {
    showToast(`${cardTitle("goodBehavior")}只能在没有其他普通手牌时使用。`, "warning");
    return;
  }
  if (cardId === "undergroundNetwork" && currentCell().roomType !== "jail") {
    showToast(`${cardTitle("undergroundNetwork")}只能在监牢房中使用。`, "warning");
    return;
  }
  if (cardId === "notDeadEnd" && regularMoveCount() !== 1) {
    showToast("当前不只有一种常规移动选项。", "warning");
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
  if (cardId === "chargedLeap" && (handCard?.charge ?? 0) <= 0) {
    showToast(`${cardTitle("chargedLeap")}尚未充能，请先使用${cardTitle("rest")}。`, "warning");
    return;
  }
  if (cardId === "creativeMode" && state.taskStats.creativeModeCharge < 2) {
    showToast(`${cardTitle("creativeMode")}尚未充能：${state.taskStats.creativeModeCharge}/2。`, "warning");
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

function consumeCardUseAt(index) {
  const card = state.hand[index];
  if (!card || typeof card === "string" || card.usesRemaining <= 1) {
    consumeCardAt(index);
    return 0;
  }
  card.usesRemaining -= 1;
  clearCardSelection();
  collectPendingCardInCurrentRoom();
  return card.usesRemaining;
}

function resolveGambleLife() {
  const outcome = gambleLifeOutcome(Math.random, state.innateCardId === "loadedDice");
  if (outcome === "randomRoom") {
    const cells = [...state.board.cells.values()];
    const target = cells[Math.floor(Math.random() * cells.length)];
    enterRoomByMovementCard("gambleLife", target, { collect: true });
    addLog(`${cardTitle("gambleLife")}把你移动到了一个随机房间。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：移动到随机房间。`, "warning");
  } else if (outcome === "fillHand") {
    let gained = 0;
    while (state.hand.length < state.handLimit) {
      state.hand.push(createHandCard(drawUnlimitedCard()));
      gained += 1;
    }
    addLog(`${cardTitle("gambleLife")}补充了 ${gained} 张随机手牌，直至达到上限。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：手牌补满。`, "success");
  } else if (outcome === "discardHand") {
    const discarded = state.hand.length;
    state.hand = [];
    addLog(`${cardTitle("gambleLife")}弃掉了剩余的 ${discarded} 张普通手牌。`, "danger");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：弃掉所有手牌。`, "warning");
  } else if (outcome === "nothing") {
    addLog(`${cardTitle("gambleLife")}什么也没有发生。`, "system");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：无事发生。`);
  } else if (outcome === "addDay") {
    state.maximumDays += 1;
    addLog(`${cardTitle("gambleLife")}使处刑期限延后了 1 天。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：剩余天数 +1。`, "success");
  } else if (outcome === "loseDay") {
    if (state.maximumDays <= state.day) {
      endGame(false, `${cardTitle("gambleLife")}耗尽了最后的剩余时间`);
      return;
    }
    state.maximumDays -= 1;
    addLog(`${cardTitle("gambleLife")}使处刑期限提前了 1 天。`, "danger");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：剩余天数 -1。`, "warning");
  } else if (outcome === "turnOne") {
    state.turn = 1;
    addLog(`${cardTitle("gambleLife")}将今天的回合数重置为第 1 回合。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：回到第 1 回合。`, "success");
  } else if (outcome === "turnTwelve") {
    state.turn = 12;
    addLog(`${cardTitle("gambleLife")}将今天的回合数设置为第 12 回合。`, "danger");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：来到第 12 回合。`, "warning");
  } else if (outcome === "gainJourney") {
    const gained = addOrdinaryCard("wonderJourney");
    addLog(
      gained
        ? `${cardTitle("gambleLife")}带来了一张${cardTitle("wonderJourney")}。`
        : `${cardTitle("gambleLife")}带来了${cardTitle("wonderJourney")}，但手牌已满。`,
      gained ? "card" : "danger"
    );
    showToast(gained ? `获得${cardTitle("wonderJourney")}。` : "手牌已满。", gained ? "success" : "warning");
  } else if (outcome === "gainGambles") {
    let gained = 0;
    for (let count = 0; count < 2; count += 1) {
      if (addOrdinaryCard("gambleLife")) gained += 1;
    }
    addLog(`${cardTitle("gambleLife")}又带来了 ${gained} 张同名卡牌。`, gained ? "card" : "danger");
    showToast(`获得 ${gained} 张${cardTitle("gambleLife")}。`, gained ? "warning" : "info");
  } else if (outcome === "revealNearby") {
    const cells = cellsWithinDistance(state.board, currentCell(), 2);
    cells.forEach((cell) => { cell.revealed = true; });
    addLog(`${cardTitle("gambleLife")}照亮了当前位置周围 2 格内的房间。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：揭示周围房间。`, "success");
  } else if (outcome === "transformHand") {
    state.hand = state.hand.map(() => createHandCard(drawUnlimitedCard()));
    addLog(`${cardTitle("gambleLife")}将剩余手牌全部变化为了随机卡牌。`, "card");
    showToast(`${CARD_DEFINITIONS.gambleLife.name}：剩余手牌全部变化。`, "warning");
  } else if (outcome === "gainHiddenTunnel") {
    const gained = addOrdinaryCard("hiddenTunnel");
    addLog(
      gained
        ? `${cardTitle("gambleLife")}触发了极小概率奇迹：获得${cardTitle("hiddenTunnel")}。`
        : "奇迹出现了，但手牌已满。",
      gained ? "card" : "danger"
    );
    showToast(gained ? `获得${cardTitle("hiddenTunnel")}！` : "手牌已满。", gained ? "success" : "warning");
  }
}

function useInstantCard(cardId, index) {
  const card = activeCardDefinition(cardId, selectedHandCard());
  const handCountBeforeUse = state.hand.length;
  beginCardUse(cardId, index);
  if (card.reusable) {
    clearCardSelection();
  } else {
    consumeCardAt(index);
  }

  if (cardId === "rest") {
    let charged = 0;
    for (const handCard of state.hand) {
      if (handCardId(handCard) !== "chargedLeap") continue;
      handCard.charge += 1;
      charged += 1;
    }
    addLog(`你使用「${CARD_DEFINITIONS.rest.name}」，在原地度过了一个回合。`, "system");
    if (charged) {
      addLog(`${charged} 张${cardTitle("chargedLeap")}的充能数增加 1。`, "card");
      showToast(`${cardTitle("chargedLeap")}充能 +1。`, "success");
    }
  } else if (cardId === "displacementBeacon") {
    state.beaconKey = cellKey(state.position.q, state.position.r);
    state.innateCardId = "displacementTeleport";
    addLog(`当前房间已被标记为「真眼」，固有卡牌变为${cardTitle("displacementTeleport")}。`, "card");
    showToast("已在当前房间放置「真眼」。", "success");
  } else if (cardId === "displacementTeleport") {
    const target = state.board.cells.get(state.beaconKey);
    if (target) {
      enterRoomByMovementCard(cardId, target, { collect: true });
      addLog(`${cardTitle("displacementTeleport")}将你送回「真眼」房间，并移除了真眼。`, "card");
    }
    state.beaconKey = null;
    state.innateCardId = "displacementBeacon";
  } else if (cardId === "conjure") {
    const cards = [drawUnlimitedCard(), drawUnlimitedCard()];
    const gained = cards.filter((newCardId) => addOrdinaryCard(newCardId));
    addLog(
      gained.length
        ? `${cardTitle("conjure")}带来了${gained.map(cardTitle).join("和")}。`
        : `${cardTitle("conjure")}没有找到可容纳新卡牌的空间。`,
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
      addLog(`${cardTitle("homeNavigation")}标记了一处距离 ${hexDistance(currentCell(), jail)} 格的监牢房。`, "card");
      showToast("最近的未揭示监牢房已标记。", "success");
    } else {
      addLog("所有监牢房都已被揭示。", "system");
      showToast("没有未揭示的监牢房。", "warning");
    }
  } else if (cardId === "cloak") {
    addStatus("grass", { expiresAtDay: state.day + 1 });
    addLog("获得【草丛】状态，持续至下一天开始。", "card");
    showToast("获得【草丛】状态。", "success");
  } else if (cardId === "lightAll") {
    const cells = cellsWithinDistance(state.board, currentCell(), 2);
    cells.forEach((cell) => { cell.revealed = true; });
    addLog(`${cardTitle("lightAll")}揭示了周围 ${cells.length - 1} 个房间。`, "card");
    showToast("周围两格内的房间已全部揭示。", "success");
  } else if (cardId === "hiddenTunnel") {
    finishCardUse(cardId);
    endGame(true, `通过「${CARD_DEFINITIONS.hiddenTunnel.name}」发现的密道直接离开`);
    return;
  } else if (cardId === "wonderJourney") {
    const roll = Math.random();
    if (roll >= 0.99) {
      finishCardUse(cardId);
      endGame(true, `「${CARD_DEFINITIONS.wonderJourney.name}」意外通向监狱外`);
      return;
    }
    const target = roll >= 0.9
      ? state.board.cells.get(state.startingKey)
      : [...state.board.cells.values()][Math.floor(Math.random() * state.board.cells.size)];
    enterRoomByMovementCard(cardId, target, { collect: true });
    addLog(
      roll >= 0.9
        ? `${cardTitle("wonderJourney")}把你送回了起始监牢房。`
        : `${cardTitle("wonderJourney")}把你送到了监狱中的随机房间。`,
      "card"
    );
  } else if (cardId === "artificialSun") {
    const visibleKeys = visibleTrailKeys();
    for (const key of visibleKeys.keys()) state.board.cells.get(key).revealed = true;
    addLog(`${cardTitle("artificialSun")}揭示了视野内的 ${visibleKeys.size} 个房间。`, "card");
    showToast("视野内的房间已全部揭示。", "success");
  } else if (cardId === "inversion") {
    const target = state.board.cells.get(cellKey(-state.position.q, -state.position.r));
    enterRoomByMovementCard(cardId, target, { collect: true });
    addLog(`${cardTitle("inversion")}将你移动到了监狱中的对称房间。`, "card");
  } else if (cardId === "vacuum") {
    const found = [];
    for (const cell of cellsWithinDistance(state.board, currentCell(), 2)) {
      if (!cell.revealed || (cell.cardCollected && !cell.cardAvailable)) continue;
      const foundCard = collectRoomCard(cell);
      if (foundCard) found.push(foundCard);
    }
    addLog(`${cardTitle("vacuum")}从周围房间收集了 ${found.length} 张卡牌。`, "card");
    showToast(`获得 ${found.length} 张房间卡牌。`, found.length ? "success" : "warning");
  } else if (cardId === "goodBehavior") {
    state.maximumDays += 1;
    addLog("你的表现换来了一天缓刑，处刑倒计时增加 1 天。", "card");
    showToast("处刑期限延后 1 天。", "success");
  } else if (cardId === "surrender") {
    const discardedOtherCards = Math.max(0, handCountBeforeUse - 1);
    const removedStatuses = state.statuses.length;
    const extendedSentence = discardedOtherCards + removedStatuses >= 3;
    state.hand = [];
    state.statuses = [];
    clearCardSelection();
    if (extendedSentence) state.maximumDays += 1;
    const jail = nearestJail(state.board, currentCell());
    enterRoomByMovementCard(cardId, jail, { collect: true });
    addLog(
      `你选择${cardTitle("surrender")}，弃掉 ${discardedOtherCards} 张其他手牌并失去 ${removedStatuses} 个状态，被带到最近的监牢房`
        + `${extendedSentence ? "，处刑期限延后 1 天" : "，未触发缓刑奖励"}。`,
      "card"
    );
    showToast(
      extendedSentence
        ? "已回到最近的监牢房，处刑期限延后 1 天。"
        : "失去的卡牌与状态合计不足 3，未延后处刑期限。",
      extendedSentence ? "success" : "info"
    );
  } else if (cardId === "backpackExpansion") {
    state.handLimit = Math.min(MAXIMUM_HAND_LIMIT, state.handLimit + 1);
    addLog(`${cardTitle("backpackExpansion")}将普通手牌上限提升至 ${state.handLimit}。`, "card");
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
    addLog(`${cardTitle("starMap")}随机揭示了视野内 ${revealCount} 个房间。`, "card");
    showToast(`随机揭示 ${revealCount} 个房间。`, revealCount ? "success" : "warning");
  } else if (cardId === "searchTechnique") {
    const added = addNimbleHandsLayer();
    const layers = nimbleHandsLayers();
    const chance = roomCardFindChance(layers);
    addLog(
      added
        ? `${cardTitle("searchTechnique")}使【妙手】增加至 ${layers} 层。`
        : `${cardTitle("searchTechnique")}生效时【妙手】已达到 3 层上限。`,
      added ? "card" : "system"
    );
    showToast(`【妙手】${layers} 层，找牌概率 ${Math.round(chance * 100)}%。`, added ? "success" : "info");
  } else if (cardId === "disguiseQueen") {
    const currentBase = state.innateCardId === "displacementTeleport"
      ? "displacementBeacon"
      : state.innateCardId;
    const candidates = SETUP_INNATE_CARD_IDS.filter((candidate) => candidate !== currentBase);
    const nextCardId = candidates[Math.floor(Math.random() * candidates.length)];
    state.innateCardId = nextCardId;
    state.beaconKey = null;
    state.bigStrideReady = true;
    state.bigStrideMoveProgress = 0;
    if (nextCardId === "clearGoal" && !state.hopeExitSide) {
      activateInsideOutside(`${cardTitle("disguiseQueen")}带来的${cardTitle("clearGoal")}提供了情报`);
    }
    addLog(`${cardTitle("disguiseQueen")}将固有卡牌更换为${cardTitle(nextCardId)}。`, "card");
    showToast(`新的固有卡牌：${CARD_DEFINITIONS[nextCardId].name}`, "success");
  } else if (cardId === "balanceThis") {
    state.hand = state.hand.map(() => createHandCard(drawUnlimitedCard()));
    addLog(`${cardTitle("balanceThis")}将所有其他普通手牌变化为了随机卡牌。`, "card");
    showToast("其他普通手牌已全部变化。", "success");
  } else if (cardId === "gamblingAbyss") {
    state.hand = Array.from({ length: handCountBeforeUse }, () => createHandCard("gambleLife"));
    addLog(`${cardTitle("gamblingAbyss")}将 ${handCountBeforeUse} 张普通手牌全部变成了${cardTitle("gambleLife")}。`, "card");
    showToast(`获得 ${handCountBeforeUse} 张${cardTitle("gambleLife")}。`, "warning");
  } else if (cardId === "gambleLife") {
    resolveGambleLife();
  } else if (cardId === "flashBomb") {
    const range = handCountBeforeUse;
    const cells = cellsWithinDistance(state.board, currentCell(), range);
    cells.forEach((cell) => { cell.revealed = true; });
    state.hand = [];
    clearCardSelection();
    addLog(`${cardTitle("flashBomb")}消耗全部手牌，揭示了 ${range} 格范围内的 ${cells.length} 个房间。`, "card");
    showToast(`闪光覆盖范围：${range} 格。`, "success");
  } else if (cardId === "dragonDrill") {
    const center = state.board.cells.get(cellKey(0, 0));
    const routes = twoSegmentStraightRoutes(state.board, currentCell(), center);
    const route = routes[Math.floor(Math.random() * routes.length)];
    if (route) {
      digRoute(state.board, route);
      state.taskStats.modifiedRooms += route.length;
      checkInnateTaskCompletion();
      if (route.length > 1) {
        const firstStep = state.board.cells.get(route[1]);
        const exitSide = sideTowardCell(firstStep);
        connectRoomSides(currentCell(), [...state.accessibleSides, exitSide]);
        const groupIndex = currentCell().groups.findIndex((group) => group.includes(exitSide));
        state.accessibleSides = new Set(currentCell().groups[groupIndex] ?? state.accessibleSides);
      }
      route.forEach((key) => state.pinnedKeys.add(key));
      state.focusKey = cellKey(center.q, center.r);
      addLog(`${cardTitle("dragonDrill")}揭示并打通了通往监狱中心的 ${route.length} 个房间。`, "card");
      showToast(`通往监狱中心的路线已打通，共 ${route.length} 格。`, "success");
    }
  } else if (cardId === "cardboardBox") {
    state.handLimit = 2;
    addStatus("vest");
    addLog(`${cardTitle("cardboardBox")}将手牌上限改为 2，并获得【马甲】状态。`, "card");
    showToast("获得【马甲】状态，手牌上限变为 2。", "success");
  } else if (cardId === "lastingCompass") {
    addStatus("compass");
    updateCompassHopeExit();
    addLog(`${cardTitle("lastingCompass")}带来【指南针】状态，希望的出口将实时更新。`, "card");
    showToast(`指南针指向：${DIRECTIONS[state.hopeExitSide].label}。`, "success");
  } else if (cardId === "antiGravity") {
    addStatus("antiGravity", { nonMovementUses: 0 });
    addLog(`${cardTitle("antiGravity")}带来【反重力】状态，移动牌费用规则发生反转。`, "card");
    showToast("获得【反重力】状态。", "success");
  } else if (cardId === "photonArchitect") {
    if (!hasStatus("photonArchitect")) {
      addStatus("photonArchitect", { skipGenerationOnce: true });
    }
    addLog(`${cardTitle("photonArchitect")}带来【光子建筑师】状态。`, "card");
    showToast("获得【光子建筑师】状态。", "success");
  } else if (cardId === "cheatTime") {
    const current = getStatus("cardDiscount");
    addStatus("cardDiscount", { stacks: (current?.stacks ?? 0) + 1 });
    addLog(`${cardTitle("cheatTime")}使下一张普通手牌费用减少 1 回合。`, "card");
    showToast("下一张普通手牌费用 -1。", "success");
  } else if (cardId === "wisdomEye") {
    addStatus("wisdomEye", { revealedCount: 0 });
    addLog(`${cardTitle("wisdomEye")}带来【智瞳】状态。`, "card");
    showToast("获得【智瞳】状态。", "success");
  }

  completeCardUse(cardId, card.cost);
}

function moveByTeleport(cell, cardId, cost, cardName) {
  const foundCard = enterRoomByMovementCard(cardId, cell, { collect: true });
  addLog(`${cardName}抵达目标房间${foundCard ? "，并找到了房间中的卡牌" : ""}。`, "card");
  completeCardUse(cardId, cost);
}

function applyCardToCell(cell) {
  const index = state.selectedCardIndex;
  const cardId = selectedCardId();
  const card = activeCardDefinition(cardId, selectedHandCard());
  const key = cellKey(cell.q, cell.r);
  beginCardUse(cardId, index);

  if (cardId === "chisel") {
    cell.revealed = true;
    addLog(`${cardTitle("chisel")}揭示了相邻房间：${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    completeCardUse(cardId, card.cost);
  } else if (cardId === "hack") {
    const beforeOpenSides = openSidesSet(cell);
    makeRoomFullyOpen(state.board, cell);
    registerRoomModification(cell, beforeOpenSides, { syncNeighbors: false });
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(SIDES);
    }
    addLog(`${cardTitle("hack")}将目标通道房改造为 ABCDEF。`, "card");
    consumeCardAt(index);
    completeCardUse(cardId, card.cost);
  } else if (cardId === "excavate") {
    const beforeOpenSides = openSidesSet(cell);
    bridgeRoom(cell);
    registerRoomModification(cell, beforeOpenSides);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(allOpenSides(cell));
    }
    addLog(`${cardTitle("excavate")}打通目标房间，现在是 ${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    completeCardUse(cardId, card.cost);
  } else if (cardId === "directedTeleport") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, cardTitle("directedTeleport"));
  } else if (cardId === "boldLeap") {
    cell.revealed = true;
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, cardTitle("boldLeap"));
  } else if (cardId === "navigationScout") {
    const path = findShortestPath(state.board, currentCell(), state.accessibleSides, cell);
    consumeCardAt(index);
    if (!path) {
      addLog(`${cardTitle("navigationScout")}无法找到通往目标房间的可行通路，本次使用免费。`, "danger");
      showToast("不存在可行路径，本次使用免费。", "warning");
      completeCardUse(cardId, 0);
      return;
    }
    for (const pathKey of path) {
      state.board.cells.get(pathKey).revealed = true;
      state.pinnedKeys.add(pathKey);
    }
    addLog(`${cardTitle("navigationScout")}揭示了一条包含 ${path.length} 个房间的最短路径。`, "card");
    showToast(`已揭示最短路径，共 ${path.length} 个房间。`, "success");
    completeCardUse(cardId, card.cost);
  } else if (cardId === "insideOutside") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, cardTitle("insideOutside"));
  } else if (cardId === "wallSpoon" || cardId === "notDeadEnd") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, `「${card.name}」`);
  } else if (cardId === "jumpJoker") {
    const crossedHiddenRoom = cellsBetweenDistanceTwo(state.board, currentCell(), cell)
      .some((middleCell) => !middleCell.revealed);
    consumeCardAt(index);
    if (crossedHiddenRoom) {
      if (addOrdinaryCard("jumpJoker")) {
        addLog(`跳跃路径中存在未揭示房间，获得了一张新的${cardTitle("jumpJoker")}。`, "card");
      }
    }
    moveByTeleport(cell, cardId, card.cost, cardTitle("jumpJoker"));
  } else if (cardId === "vipPassage") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, cardTitle("vipPassage"));
  } else if (cardId === "undergroundNetwork" || cardId === "oracleNetwork") {
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, cardTitle(cardId));
  } else if (cardId === "reassemble") {
    const beforeOpenSides = openSidesSet(cell);
    isolateRoomPassages(state.board, cell);
    registerRoomModification(cell, beforeOpenSides);
    if (key === cellKey(state.position.q, state.position.r)) {
      const occupiedSide = SIDES.find((side) => state.accessibleSides.has(side));
      state.accessibleSides = occupiedSide ? new Set([occupiedSide]) : new Set();
    }
    consumeCardAt(index);
    addOrdinaryCard("hack");
    addLog(`${cardTitle("reassemble")}隔离了目标房间中的每一条通路，并获得一张${cardTitle("hack")}。`, "card");
    completeCardUse(cardId, card.cost);
  } else if (cardId === "desperateSprint") {
    const range = state.hand.length;
    consumeCardAt(index);
    enterRoomByMovementCard(cardId, cell, { collect: true });
    state.hand = [];
    addLog(`${cardTitle("desperateSprint")}跨越最多 ${range} 格抵达目标，随后丢弃了所有普通手牌。`, "card");
    completeCardUse(cardId, card.cost);
  } else if (cardId === "chargedLeap") {
    const range = selectedHandCard()?.charge ?? 0;
    consumeCardAt(index);
    moveByTeleport(cell, cardId, card.cost, `${cardTitle("chargedLeap")}以 ${range} 点充能`);
  } else if (cardId === "reforger") {
    const beforeOpenSides = openSidesSet(cell);
    randomizeRoomPassages(cell);
    registerRoomModification(cell, beforeOpenSides, { syncNeighbors: false });
    const remaining = consumeCardUseAt(index);
    addLog(`${cardTitle("reforger")}重新组合了邻接房间的通路${remaining ? `，还可使用 ${remaining} 次` : "，卡牌已耗尽"}。`, "card");
    showToast(`通路已重铸${remaining ? `，剩余 ${remaining} 次` : ""}。`, "success");
    completeCardUse(cardId, card.cost);
  } else if (cardId === "buildJail") {
    const beforeOpenSides = openSidesSet(cell);
    convertRoomToJail(state.board, cell);
    registerRoomModification(cell, beforeOpenSides);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(allOpenSides(cell));
    }
    consumeCardAt(index);
    addLog(`${cardTitle("buildJail")}将目标房间改造成了监牢房。`, "card");
    showToast("目标房间已成为监牢房。", "success");
    completeCardUse(cardId, card.cost);
  } else if (cardId === "creativeMode") {
    const cells = cellsWithinDistance(state.board, cell, 2);
    for (const target of cells) {
      makeRoomFullyOpen(state.board, target);
      target.revealed = true;
      state.pinnedKeys.add(cellKey(target.q, target.r));
    }
    if (cells.some((target) => cellKey(target.q, target.r) === cellKey(state.position.q, state.position.r))) {
      state.accessibleSides = new Set(allOpenSides(currentCell()));
    }
    state.taskStats.creativeModeCharge = 0;
    clearCardSelection();
    addLog(`${cardTitle("creativeMode")}将目标周围 ${cells.length} 个房间改造成全通房。`, "card");
    showToast(`已全通改造 ${cells.length} 个房间。`, "success");
    completeCardUse(cardId, card.cost);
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
    if (activeCardDefinition(activeCardId, selectedHandCard()).target === "direction") {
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
    showToast(`手牌中有${cardTitle("gambleLife")}时，无法主动移动。`, "warning");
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
  const foundCard = enterRoom(result.target, result.accessibleSides, { collect: true, movement: true });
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
  const card = activeCardDefinition("bigStride");
  const result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast("这个方向无法进行常规移动。", "warning");
    return;
  }

  beginCardUse("bigStride", -1);
  clearCardSelection();
  state.bigStrideReady = false;
  state.bigStrideMoveProgress = 0;
  if (result.escaped) {
    finishCardUse("bigStride");
    endGame(true, `使用${cardTitle("bigStride")}从${DIRECTIONS[side].label}方向逃离`);
    return;
  }

  const foundCard = enterRoom(result.target, result.accessibleSides, { collect: true, movement: true });
  addLog(`${cardTitle("bigStride")}完成了一次常规移动${foundCard ? "，并找到一张卡牌" : ""}。`, "card");
  completeCardUse("bigStride", card.cost);
}

function useSprint(side) {
  const index = state.selectedCardIndex;
  const cardId = selectedCardId();
  if (cardId !== "sprint") return;
  const card = activeCardDefinition(cardId, selectedHandCard());

  let result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast("这个方向没有可以冲刺的通路。", "warning");
    return;
  }

  beginCardUse(cardId, index);
  consumeCardAt(index);
  let moved = 0;
  let steps = 0;
  while (result && steps < SPRINT_MAX_STEPS) {
    steps += 1;
    if (result.escaped) {
      finishCardUse(cardId);
      endGame(true, `使用「${CARD_DEFINITIONS.sprint.name}」从${DIRECTIONS[side].label}方向逃离`);
      return;
    }
    enterRoom(result.target, result.accessibleSides, { collect: true, center: false, movement: true });
    moved += 1;
    result = traverse(state.board, currentCell(), state.accessibleSides, side);
  }
  state.focusKey = cellKey(state.position.q, state.position.r);
  addLog(`${cardTitle("sprint")}连续穿过 ${moved} 个房间。`, "card");
  completeCardUse(cardId, card.cost);
}

function useSpinScout(side) {
  const index = state.selectedCardIndex;
  if (selectedCardId() !== "spinScout") return;
  const card = activeCardDefinition("spinScout", selectedHandCard());
  const cycle = findSmallestCycleInDirection(
    state.board,
    currentCell(),
    state.accessibleSides,
    side
  );
  beginCardUse("spinScout", index);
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
    addLog(`${cardTitle("spinScout")}未找到环路，改为揭示${DIRECTIONS[side].label}方向最近的 ${revealed} 个房间。`, "card");
    showToast(`未发现环路，揭示 ${revealed} 个方向房间。`, "warning");
    completeCardUse("spinScout", card.cost);
    return;
  }
  for (const key of cycle) {
    state.board.cells.get(key).revealed = true;
    state.pinnedKeys.add(key);
  }
  addLog(`${cardTitle("spinScout")}揭示了一个包含 ${cycle.length} 个房间的最小环路。`, "card");
  showToast(`已揭示最小环路，共 ${cycle.length} 个房间。`, "success");
  completeCardUse("spinScout", card.cost);
}

function useDashScout(side) {
  const index = state.selectedCardIndex;
  if (selectedCardId() !== "dashScout") return;
  const card = activeCardDefinition("dashScout", selectedHandCard());

  let cell = currentCell();
  let accessibleSides = state.accessibleSides;
  let result = traverse(state.board, cell, accessibleSides, side);
  if (!result) {
    showToast("这个方向没有可供侦察的直线通路。", "warning");
    return;
  }

  beginCardUse("dashScout", index);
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
  addLog(`${cardTitle("dashScout")}沿${DIRECTIONS[side].label}方向连续揭示了 ${revealed} 个房间。`, "card");
  showToast(`直线侦察完成：揭示 ${revealed} 个房间。`, "success");
  completeCardUse("dashScout", card.cost);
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
  for (const handCard of state.hand) {
    if (handCardId(handCard) === "chargedLeap") handCard.charge = 0;
  }
  if (room.roomType === "jail") {
    addLog("典狱长完成查房。你藏在监牢房中，平安无事。", "system");
    return {
      caught: false,
      detail: "你身处监牢房，顺利躲过了今晚的查房。"
    };
  } else if (hasStatus("vest")) {
    addLog("典狱长经过通道房，但【马甲】状态骗过了查房。", "card");
    return {
      caught: false,
      detail: "马甲伪装骗过了典狱长。"
    };
  } else if (hasStatus("grass")) {
    addLog("典狱长经过通道房，但【草丛】状态隐藏了你的踪迹。", "card");
    return {
      caught: false,
      detail: "草丛隐藏了你的踪迹。"
    };
  } else {
    const jail = chooseRandomJail(state.board, Math.random, cellKey(room.q, room.r));
    const caughtHand = resolveCaughtHand(state.hand, state.innateCardId);
    state.hand = caughtHand.hand;
    removeStatus("compass");
    removeStatus("photonArchitect");
    clearCardSelection();
    const foundCard = enterRoom(jail, allOpenSides(jail), { collect: true });
    addLog(
      "查房时你暴露在通道中，被抓回随机监牢房，普通手牌全部丢失。",
      "danger"
    );
    return {
      caught: true,
      detail: foundCard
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
  clearTemporaryNimbleHands();
  if (state.innateCardId === "displacementTeleport") {
    state.beaconKey = null;
    state.innateCardId = "displacementBeacon";
    addLog(`新一天开始，「真眼」已被移除，固有卡牌变回${cardTitle("displacementBeacon")}。`, "system");
  }
  state.statuses = state.statuses.filter((status) =>
    status.expiresAtDay === undefined || status.expiresAtDay > state.day
  );
  addLog(`第 ${state.day} 天开始。`, "system");
  applyGambleStartOfDay();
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

function currentRoomKey() {
  return state.position ? cellKey(state.position.q, state.position.r) : null;
}

function currentRoomElement() {
  const key = currentRoomKey();
  return key ? elements.board.querySelector(`[data-cell-key="${key}"]`) : null;
}

function isCurrentRoomInViewport() {
  const room = currentRoomElement();
  if (!room) return true;
  const viewportRect = elements.boardViewport.getBoundingClientRect();
  const roomRect = room.getBoundingClientRect();
  return roomRect.right > viewportRect.left
    && roomRect.left < viewportRect.right
    && roomRect.bottom > viewportRect.top
    && roomRect.top < viewportRect.bottom;
}

function updateReturnCurrentRoomButton() {
  if (!state.board || state.inspectionInProgress) {
    elements.returnCurrentRoom.classList.add("hidden");
    return;
  }
  elements.returnCurrentRoom.classList.toggle("hidden", isCurrentRoomInViewport());
}

let returnRoomCheckFrame = null;
function scheduleReturnCurrentRoomCheck() {
  if (returnRoomCheckFrame !== null) return;
  returnRoomCheckFrame = requestAnimationFrame(() => {
    returnRoomCheckFrame = null;
    updateReturnCurrentRoomButton();
  });
}

function centerCurrentRoom(behavior = "smooth") {
  const room = currentRoomElement();
  if (!room) return;
  room.scrollIntoView({ block: "center", inline: "center", behavior });
  setTimeout(updateReturnCurrentRoomButton, behavior === "smooth" ? 450 : 0);
}

let cardTooltipTimer = null;
let tooltipSource = null;
let tooltipPointer = { x: 0, y: 0 };

function cardStateForTooltip(source) {
  const index = source.dataset.cardIndex;
  if (index === undefined) return null;
  return state.hand[Number(index)] ?? null;
}

function positionCardTooltip(x, y) {
  const tooltip = elements.cardDetailTooltip;
  if (!tooltip || tooltip.classList.contains("hidden")) return;
  const margin = 14;
  const offset = 18;
  const rect = tooltip.getBoundingClientRect();
  let left = x + offset;
  let top = y + offset;
  if (left + rect.width + margin > window.innerWidth) left = x - rect.width - offset;
  if (top + rect.height + margin > window.innerHeight) top = window.innerHeight - rect.height - margin;
  left = Math.max(margin, left);
  top = Math.max(margin, top);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${top}px`;
}

function showCardTooltip(source) {
  const cardId = source?.dataset.cardId;
  if (!cardId || !CARD_DEFINITIONS[cardId]) return;
  tooltipSource = source;
  const cardState = cardStateForTooltip(source);
  const card = state.board ? activeCardDefinition(cardId, cardState) : CARD_DEFINITIONS[cardId];
  const visual = CARD_TAG_VISUALS[card.primaryTag];
  elements.cardDetailTooltip.style.setProperty("--card-color", visual.color);
  elements.cardDetailTooltip.style.setProperty("--card-rgb", visual.rgb);
  elements.cardDetailTooltip.innerHTML = cardTooltipMarkup(cardId, cardStateForTooltip(source));
  elements.cardDetailTooltip.classList.remove("hidden");
  requestAnimationFrame(() => positionCardTooltip(tooltipPointer.x, tooltipPointer.y));
}

function scheduleCardTooltip(source, event = null) {
  clearTimeout(cardTooltipTimer);
  hideCardTooltip(false);
  tooltipSource = source;
  if (event) tooltipPointer = { x: event.clientX, y: event.clientY };
  cardTooltipTimer = setTimeout(() => showCardTooltip(source), 520);
}

function hideCardTooltip(clearSource = true) {
  clearTimeout(cardTooltipTimer);
  cardTooltipTimer = null;
  elements.cardDetailTooltip.classList.add("hidden");
  if (clearSource) tooltipSource = null;
}

function handleCardTooltipMove(event) {
  tooltipPointer = { x: event.clientX, y: event.clientY };
  if (tooltipSource) positionCardTooltip(event.clientX, event.clientY);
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
  for (const key of state.targetKeys) {
    if (!visibility.has(key)) visibility.set(key, 0.18);
  }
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
          ${state.beaconKey === key ? `<span class="beacon-label">真眼</span>` : ""}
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
    if (state.focusKey) {
      const focus = elements.board.querySelector(`[data-cell-key="${state.focusKey}"]`);
      if (focus) focus.scrollIntoView({ block: "center", inline: "center" });
      state.focusKey = null;
    }
    scheduleReturnCurrentRoomCheck();
  });
}

function renderHand() {
  elements.handCount.textContent = state.hand.length;
  elements.handLimit.textContent = state.handLimit;
  if (!state.hand.length) {
    elements.hand.innerHTML = `<div class="empty-hand">普通手牌为空。首次进入新房间时有概率找到卡牌。</div>`;
  } else {
    elements.hand.innerHTML = state.hand.map((handCard, index) => {
      const cardId = handCardId(handCard);
      const card = activeCardDefinition(cardId, handCard);
      const costLabel = card.cost === 0 ? "免费" : `${card.cost} 回合`;
      const locked = hasGambleLife() && cardId !== "gambleLife";
      const progressLabel = cardProgressLabel(cardId);
      return `
        <button class="game-card ${locked ? "gamble-locked" : ""} ${state.selectedCardIndex === index ? "selected" : ""}"
          data-card-id="${cardId}" data-card-index="${index}" data-primary-tag="${card.primaryTag}" style="${cardVisualStyle(card)}"
          type="button">
          <span class="card-top">${cardIconMarkup(card)}</span>
          <small class="card-cost">${costLabel}</small>
          <strong>${card.name}</strong>
          ${cardTagsMarkup(card.tags, card.rarity)}
          <p>${card.description}</p>
          <span class="card-number">${progressLabel ?? String(index + 1).padStart(2, "0")}</span>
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
  const innateProgressLabel = cardProgressLabel(state.innateCardId);
  elements.innateHand.innerHTML = `
    <button class="game-card innate-card ${innateLocked ? "gamble-locked" : ""} ${state.selectedCardIndex === -2 ? "selected" : ""}"
      data-card-id="rest" data-fixed-innate-card data-primary-tag="${restCard.primaryTag}" style="${cardVisualStyle(restCard)}"
      type="button">
      <span class="card-top">${cardIconMarkup(restCard)}</span>
      <small class="card-cost">1 回合</small>
      <strong>${restCard.name}</strong>
      ${cardTagsMarkup(restCard.tags, restCard.rarity)}
      <p>${restCard.description}</p>
      <span class="card-number">默认</span>
    </button>
    <button class="game-card innate-card ${innateCard.passive ? "passive-card" : ""} ${innateLocked || bigStrideCooling ? "gamble-locked" : ""} ${state.selectedCardIndex === -1 ? "selected" : ""}"
      data-card-id="${state.innateCardId}" data-innate-card data-primary-tag="${innateCard.primaryTag}" style="${cardVisualStyle(innateCard)}"
      type="button">
      <span class="card-top">${cardIconMarkup(innateCard)}</span>
      <small class="card-cost">${innateCost}</small>
      <strong>${innateCard.name}</strong>
      ${cardTagsMarkup(innateCard.tags, innateCard.rarity)}
      <p>${innateCard.description}</p>
      <span class="card-number">${innateProgressLabel ?? (bigStrideCooling ? `${state.bigStrideMoveProgress}/${BIG_STRIDE_CHARGE}` : "选择")}</span>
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
    elements.actionBadge.textContent = state.statuses.length
      ? `${state.statuses.length} 个状态生效`
      : "等待行动";
    elements.actionBadge.className = `action-badge ${state.statuses.length ? "free" : "neutral"}`;
    elements.cancelCard.classList.add("hidden");
    elements.statusTitle.textContent = state.hopeExitSide
      ? `希望的出口：${DIRECTIONS[state.hopeExitSide].label}方向`
      : "探索未知监狱，寻找边缘出口";
    return;
  }

  const card = activeCardDefinition(selectedCardId(), selectedHandCard());
  elements.activeCardName.textContent = card.name;
  elements.activeCardDescription.textContent = card.description;
  elements.activeCardTags.innerHTML = cardTagsMarkup(card.tags, card.rarity, "inspector-tag-list");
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
  const selectedCard = activeCardId ? activeCardDefinition(activeCardId, selectedHandCard()) : null;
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

function renderStatuses() {
  if (!state.statuses.length) {
    elements.playerStatuses.innerHTML = `<span class="player-statuses-empty">当前没有状态</span>`;
    return;
  }
  elements.playerStatuses.innerHTML = state.statuses.map((status) => {
    let label = status.id;
    let detail = "";
    if (status.id === "grass") {
      label = "草丛";
      detail = "查房时不会被逮捕。下一天开始时移除。";
    } else if (status.id === "vest") {
      label = "马甲";
      detail = "查房时不会被逮捕。进入任意监牢房时永久移除。";
    } else if (status.id === "compass") {
      label = "指南针";
      detail = "希望的出口会根据当前位置实时更新。查房被逮捕时移除，出口方向停留在最后指向。";
    } else if (status.id === "antiGravity") {
      const uses = status.nonMovementUses ?? 0;
      label = `反重力 ${uses}/2`;
      detail = `非免费移动牌变为免费，免费移动牌变为 1 回合。已使用 ${uses}/2 张非移动牌，达到 2 张时移除。`;
    } else if (status.id === "photonArchitect") {
      label = "光子建筑师";
      detail = "改造牌费用减少 1 回合；每使用一张改造牌，随机获得一张改造牌。查房被逮捕时移除。";
    } else if (status.id === "cardDiscount") {
      const stacks = status.stacks ?? 1;
      label = stacks > 1 ? `穿梭未来 ×${stacks}` : "穿梭未来";
      detail = `下一张打出的普通手牌费用减少 ${stacks} 回合。打出该牌后移除。`;
    } else if (status.id === "wisdomEye") {
      const revealed = status.revealedCount ?? 0;
      label = `智瞳 ${revealed}/10`;
      detail = `每次移动后，揭示 2 格内所有包含死路通路的房间。已累计揭示 ${revealed}/10 个，达到 10 个时移除。`;
    } else if (status.id === "nimbleHands") {
      const permanent = status.permanentLayers ?? 0;
      const temporary = status.temporaryLayers ?? 0;
      const layers = permanent + temporary;
      label = `妙手 ×${layers}`;
      detail = `每层使进入新房间时找到卡牌的概率增加 15%，当前找牌概率为 ${Math.round(roomCardFindChance(layers) * 100)}%。永久层 ${permanent}，本日临时层 ${temporary}；临时层在当天结束时移除，最多 3 层。`;
    }
    return `
      <span class="player-status" data-status="${status.id}" tabindex="0"
        aria-label="${label}：${detail}">
        ${label}
        <span class="status-tooltip" role="tooltip">${detail}</span>
      </span>`;
  }
  ).join("");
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
  renderStatuses();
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
  const innateOptions = document.querySelector(".innate-options");
  innateOptions.innerHTML = SETUP_INNATE_CARD_IDS.map((cardId, index) => `
    <label>
      <input type="radio" name="innateCard" value="${cardId}" ${index === 0 ? "checked" : ""} />
      <span><i></i><strong></strong><b></b><small></small></span>
    </label>
  `).join("");
  innateOptions.querySelectorAll('input[name="innateCard"]').forEach((input) => {
    const card = CARD_DEFINITIONS[input.value];
    const cardBody = input.nextElementSibling;
    const description = cardBody.querySelector("small");
    cardBody.dataset.cardId = input.value;
    cardBody.dataset.primaryTag = card.primaryTag;
    cardBody.style.cssText = cardVisualStyle(card);
    cardBody.querySelector("i").className = "card-tag-icon";
    cardBody.querySelector("i").dataset.cardIcon = card.primaryTag;
    cardBody.querySelector("i").textContent = "";
    cardBody.querySelector("strong").textContent = card.name;
    cardBody.querySelector("b").textContent = card.passive
      ? "被动"
      : card.cost === 0 ? "免费" : `${card.cost} 回合`;
    description.textContent = card.description;
    description.insertAdjacentHTML(
      "beforebegin",
      cardTagsMarkup(card.tags, card.rarity, "setup-card-tags")
    );
  });
  elements.cardTagLegend.innerHTML = `
    <span class="card-tags tag-legend-list">
      ${CARD_TAGS.map((tag) => `<span class="card-tag" data-card-tag="${tag}">${tag}</span>`).join("")}
    </span>
  `;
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
document.addEventListener("pointerover", (event) => {
  const source = event.target.closest("[data-card-id]");
  if (!source || !document.body.contains(source)) return;
  const related = event.relatedTarget;
  if (related instanceof Node && source.contains(related)) return;
  scheduleCardTooltip(source, event);
});
document.addEventListener("pointerout", (event) => {
  const source = event.target.closest("[data-card-id]");
  if (!source) return;
  const related = event.relatedTarget;
  if (related instanceof Node && source.contains(related)) return;
  hideCardTooltip();
});
document.addEventListener("pointermove", handleCardTooltipMove);
document.addEventListener("focusin", (event) => {
  const source = event.target.closest("[data-card-id]");
  if (!source) return;
  const rect = source.getBoundingClientRect();
  scheduleCardTooltip(source, {
    clientX: rect.left + rect.width / 2,
    clientY: rect.top + rect.height / 2
  });
});
document.addEventListener("focusout", (event) => {
  if (event.target.closest("[data-card-id]")) hideCardTooltip();
});
elements.cancelCard.addEventListener("click", cancelCardSelection);
elements.boardViewport.addEventListener("scroll", scheduleReturnCurrentRoomCheck, { passive: true });
elements.returnCurrentRoom.addEventListener("click", () => centerCurrentRoom("smooth"));
window.addEventListener("resize", scheduleReturnCurrentRoomCheck);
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
