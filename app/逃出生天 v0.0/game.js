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
  availableSidesAfterEntry,
  traverse,
  nearestEdgeSides,
  nearestUnrevealedJail,
  cellsWithinDistance,
  computeVisibility,
  findShortestPath,
  advanceClock,
  resolveInspection
} from "./engine.js";
import {
  CARD_DEFINITIONS,
  createDeck,
  drawDeckCard,
  drawUnlimitedCard
} from "./cards.js";

const MAX_DAYS = 10;
const ROUNDS_PER_DAY = 12;
const MAX_LOGS = 9;

const state = {
  board: null,
  position: null,
  accessibleSides: new Set(),
  day: 1,
  turn: 1,
  hand: [],
  deck: [],
  selectedCardIndex: null,
  targetKeys: new Set(),
  trailKeys: new Set(),
  pinnedKeys: new Set(),
  edgeHintSide: null,
  homeHintKey: null,
  cloakCharges: 0,
  gameOver: false,
  zoom: 1,
  logs: [],
  focusKey: null
};

const elements = {
  board: document.querySelector("#board"),
  boardViewport: document.querySelector("#boardViewport"),
  dayLabel: document.querySelector("#dayLabel"),
  turnLabel: document.querySelector("#turnLabel"),
  countdownLabel: document.querySelector("#countdownLabel"),
  actionsLeft: document.querySelector("#actionsLeft"),
  turnProgress: document.querySelector("#turnProgress"),
  roomCoordinate: document.querySelector("#roomCoordinate"),
  roomPattern: document.querySelector("#roomPattern"),
  accessibleText: document.querySelector("#accessibleText"),
  statusTitle: document.querySelector("#statusTitle"),
  hand: document.querySelector("#hand"),
  handCount: document.querySelector("#handCount"),
  deckCount: document.querySelector("#deckCount"),
  activeCardName: document.querySelector("#activeCardName"),
  activeCardDescription: document.querySelector("#activeCardDescription"),
  actionBadge: document.querySelector("#actionBadge"),
  cancelCard: document.querySelector("#cancelCard"),
  gameLog: document.querySelector("#gameLog"),
  setupModal: document.querySelector("#setupModal"),
  rulesModal: document.querySelector("#rulesModal"),
  resultModal: document.querySelector("#resultModal"),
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
  zoomLabel: document.querySelector("#zoomLabel")
};

function currentCell() {
  return state.board.cells.get(cellKey(state.position.q, state.position.r));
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

function drawFromDeck() {
  const cardId = drawDeckCard(state.deck);
  if (cardId) state.hand.push(cardId);
  return cardId;
}

function collectRoomCard(cell) {
  if (cell.cardCollected) return null;
  cell.cardCollected = true;
  const cardId = drawFromDeck();
  if (cardId) {
    addLog(`在新房间中找到「${CARD_DEFINITIONS[cardId].name}」。`, "card");
  } else {
    addLog("这个房间的藏牌点已经空了，普通牌库已耗尽。", "danger");
  }
  return cardId;
}

function enterRoom(cell, accessibleSides, { collect = true, center = true } = {}) {
  const firstEntry = !cell.entered;
  cell.revealed = true;
  cell.entered = true;
  state.position = cell;
  state.accessibleSides = new Set(accessibleSides);
  const key = cellKey(cell.q, cell.r);
  state.trailKeys.add(key);
  state.edgeHintSide = null;
  state.homeHintKey = null;
  if (firstEntry) {
    if (collect) collectRoomCard(cell);
    else cell.cardCollected = true;
  }
  if (center) state.focusKey = key;
  return firstEntry;
}

function startGame() {
  const sideLength = Number(elements.boardSize.value);
  const jailRatio = Number(elements.jailRatio.value) / 100;
  elements.startButton.disabled = true;
  elements.startButton.textContent = "正在生成监狱…";

  requestAnimationFrame(() => {
    state.board = createBoard(sideLength, jailRatio);
    state.deck = createDeck();
    state.day = 1;
    state.turn = 1;
    state.hand = [];
    state.selectedCardIndex = null;
    state.targetKeys = new Set();
    state.trailKeys = new Set();
    state.pinnedKeys = new Set();
    state.edgeHintSide = null;
    state.homeHintKey = null;
    state.cloakCharges = 0;
    state.gameOver = false;
    state.logs = [];
    state.zoom = 1;

    const startingJail = chooseStartingJail(state.board, 15);
    enterRoom(startingJail, SIDES, { collect: true });
    addLog("你在陌生的监牢房中醒来。十天倒计时开始。", "system");

    elements.startButton.disabled = false;
    elements.startButton.textContent = "开始越狱";
    hideModal(elements.setupModal);
    hideModal(elements.resultModal);
    render();
  });
}

function targetRuleMatches(cell, rule) {
  const distance = hexDistance(state.position, cell);
  if (rule === "adjacentUnrevealed") return distance === 1 && !cell.revealed;
  if (rule === "revealedPassage") return cell.revealed && cell.roomType === "passage";
  if (rule === "revealedMultiple") return cell.revealed && cell.groups.length > 1;
  if (rule === "anyRevealed") return cell.revealed && distance > 0;
  if (rule === "nearbyUnrevealed") return distance > 0 && distance <= 4 && !cell.revealed;
  if (rule === "nearbyAny") return distance > 0 && distance <= 4;
  return false;
}

function selectCard(index) {
  if (state.gameOver) return;
  if (state.selectedCardIndex === index) {
    cancelCardSelection();
    return;
  }

  const cardId = state.hand[index];
  const card = CARD_DEFINITIONS[cardId];
  if (card.target === "instant") {
    useInstantCard(cardId, index);
    return;
  }

  state.selectedCardIndex = index;
  state.targetKeys.clear();
  if (card.target !== "direction") {
    for (const cell of state.board.cells.values()) {
      if (targetRuleMatches(cell, card.target)) {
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
  state.selectedCardIndex = null;
  state.targetKeys.clear();
  render();
}

function consumeCardAt(index) {
  state.hand.splice(index, 1);
  state.selectedCardIndex = null;
  state.targetKeys.clear();
}

function useInstantCard(cardId, index) {
  const card = CARD_DEFINITIONS[cardId];
  consumeCardAt(index);

  if (cardId === "conjure") {
    const cards = [drawUnlimitedCard(), drawUnlimitedCard()];
    state.hand.push(...cards);
    addLog(`「无中生有」带来了「${CARD_DEFINITIONS[cards[0]].name}」和「${CARD_DEFINITIONS[cards[1]].name}」。`, "card");
    showToast("获得两张随机卡牌。", "success");
  } else if (cardId === "insideOutside") {
    const nearest = nearestEdgeSides(state.board, currentCell());
    state.edgeHintSide = nearest[Math.floor(Math.random() * nearest.length)];
    addLog(`里应传来消息：最近的监狱边缘在${DIRECTIONS[state.edgeHintSide].label}方向。`, "card");
    showToast(`最近边缘：${DIRECTIONS[state.edgeHintSide].label}方向。`, "success");
  } else if (cardId === "homeNavigation") {
    const jail = nearestUnrevealedJail(state.board, currentCell());
    if (jail) {
      jail.revealed = true;
      const key = cellKey(jail.q, jail.r);
      state.pinnedKeys.add(key);
      state.homeHintKey = key;
      state.focusKey = key;
      addLog(`「回家导航」标记了一处距离 ${hexDistance(currentCell(), jail)} 格的监牢房。`, "card");
      showToast("最近的未揭示监牢房已标记。", "success");
    } else {
      addLog("所有监牢房都已被揭示。", "system");
      showToast("没有未揭示的监牢房。", "warning");
    }
  } else if (cardId === "cloak") {
    state.cloakCharges += 1;
    addLog("隐身披肩已经生效，可躲过下一次危险查房。", "card");
    showToast("下一次在通道房查房时不会被逮捕。", "success");
  } else if (cardId === "lightAll") {
    const cells = cellsWithinDistance(state.board, currentCell(), 2);
    cells.forEach((cell) => { cell.revealed = true; });
    addLog(`「都亮起来」揭示了周围 ${cells.length - 1} 个房间。`, "card");
    showToast("周围两格内的房间已全部揭示。", "success");
  }

  advanceRounds(card.cost);
}

function moveByTeleport(cell, cost, cardName) {
  const foundCard = enterRoom(cell, allOpenSides(cell), { collect: true });
  addLog(`${cardName}抵达目标房间${foundCard ? "，并搜索了藏牌点" : ""}。`, "card");
  advanceRounds(cost);
}

function applyCardToCell(cell) {
  const index = state.selectedCardIndex;
  const cardId = state.hand[index];
  const card = CARD_DEFINITIONS[cardId];
  const key = cellKey(cell.q, cell.r);

  if (cardId === "chisel") {
    cell.revealed = true;
    addLog(`「凿壁偷光」揭示了相邻房间：${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    advanceRounds(0);
  } else if (cardId === "hack") {
    makeRoomFullyOpen(state.board, cell);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(SIDES);
    }
    addLog("「全能骇入」将目标通道房改造为 ABCDEF。", "card");
    consumeCardAt(index);
    advanceRounds(card.cost);
  } else if (cardId === "excavate") {
    bridgeRoom(cell);
    if (key === cellKey(state.position.q, state.position.r)) {
      state.accessibleSides = new Set(allOpenSides(cell));
    }
    addLog(`「挖掘通道」打通目标房间，现在是 ${patternLabel(cell.groups)}。`, "card");
    consumeCardAt(index);
    advanceRounds(0);
  } else if (cardId === "directedTeleport") {
    consumeCardAt(index);
    moveByTeleport(cell, card.cost, "「定向跃迁」");
  } else if (cardId === "boldLeap") {
    cell.revealed = true;
    consumeCardAt(index);
    moveByTeleport(cell, card.cost, "「大胆跃迁」");
  } else if (cardId === "autoCruise") {
    const path = findShortestPath(state.board, currentCell(), state.accessibleSides, cell);
    consumeCardAt(index);
    if (!path) {
      addLog("「自动巡航」无法找到通往目标房间的可行通路，本次使用免费。", "danger");
      showToast("不存在可行路径，本次使用免费。", "warning");
      advanceRounds(0);
      return;
    }
    for (const pathKey of path) {
      state.board.cells.get(pathKey).revealed = true;
      state.pinnedKeys.add(pathKey);
    }
    addLog(`「自动巡航」揭示了一条包含 ${path.length} 个房间的最短路径。`, "card");
    showToast(`已揭示最短路径，共 ${path.length} 个房间。`, "success");
    advanceRounds(card.cost);
  }
}

function handleCellClick(cell) {
  if (state.gameOver) return;
  const key = cellKey(cell.q, cell.r);
  if (state.selectedCardIndex !== null) {
    if (!state.targetKeys.has(key)) {
      showToast("该房间不是这张牌的合法目标。", "warning");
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

  const side = SIDES.find((candidate) => {
    const neighbor = neighborOf(state.position, candidate);
    return neighbor.q === cell.q && neighbor.r === cell.r;
  });
  attemptMove(side);
}

function attemptMove(side) {
  if (state.gameOver || state.selectedCardIndex !== null) return;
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
  advanceRounds(1);
}

function useSprint(side) {
  const index = state.selectedCardIndex;
  const cardId = state.hand[index];
  if (cardId !== "sprint") return;

  let result = traverse(state.board, currentCell(), state.accessibleSides, side);
  if (!result) {
    showToast("这个方向没有可以冲刺的通路。", "warning");
    return;
  }

  consumeCardAt(index);
  let moved = 0;
  while (result) {
    if (result.escaped) {
      endGame(true, `全力冲刺后从${DIRECTIONS[side].label}方向逃离`);
      return;
    }
    enterRoom(result.target, result.accessibleSides, { collect: true, center: false });
    moved += 1;
    result = traverse(state.board, currentCell(), state.accessibleSides, side);
  }
  state.focusKey = cellKey(state.position.q, state.position.r);
  addLog(`「全力冲刺」连续穿过 ${moved} 个房间。`, "card");
  advanceRounds(CARD_DEFINITIONS.sprint.cost);
}

function advanceRounds(cost) {
  if (state.gameOver || cost === 0) {
    render();
    return;
  }
  const clock = advanceClock(state.day, state.turn, cost, MAX_DAYS, ROUNDS_PER_DAY);
  if (clock.gameEnded) {
    endGame(false, "第十天已经结束");
    return;
  }
  if (!clock.dayEnded) {
    state.turn = clock.turn;
    render();
    return;
  }
  finishDay(clock.day);
}

function finishDay(nextDay) {
  const room = currentCell();
  const inspection = resolveInspection(room.roomType, state.cloakCharges);
  state.cloakCharges = inspection.cloakCharges;
  if (inspection.outcome === "safe") {
    addLog("典狱长完成查房。你藏在监牢房中，平安无事。", "system");
  } else if (inspection.outcome === "cloaked") {
    addLog("典狱长经过通道房，但隐身披肩隐藏了你的踪迹。", "card");
  } else {
    const jail = chooseRandomJail(state.board, Math.random, cellKey(room.q, room.r));
    state.hand = [];
    state.selectedCardIndex = null;
    state.targetKeys.clear();
    enterRoom(jail, SIDES, { collect: false });
    addLog("查房时你暴露在通道中，被抓回随机监牢房，手牌全部丢失。", "danger");
    showToast("查房失败：被抓回监牢房并失去所有手牌。", "warning");
  }

  state.day = nextDay;
  state.turn = 1;
  state.edgeHintSide = null;
  addLog(`第 ${state.day} 天开始。`, "system");
  render();
}

function endGame(won, detail) {
  state.gameOver = true;
  state.selectedCardIndex = null;
  state.targetKeys.clear();
  if (won) {
    elements.resultSeal.textContent = "逃";
    elements.resultKicker.textContent = "MISSION COMPLETE";
    elements.resultTitle.textContent = "你逃出生天了";
    elements.resultText.textContent = `${detail}。完成时间：第 ${state.day} 天，第 ${state.turn} 回合。`;
    addLog("成功离开监狱边界。", "card");
  } else {
    elements.resultSeal.textContent = "囚";
    elements.resultKicker.textContent = "DAY 10 ENDED";
    elements.resultTitle.textContent = "处刑日已经到来";
    elements.resultText.textContent = `${detail}。你没能在十天内离开这座监狱。`;
    addLog("第十天结束，越狱失败。", "danger");
  }
  render();
  setTimeout(() => showModal(elements.resultModal), 350);
}

function corridorSvg(cell) {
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
    const lines = group.map((side) => {
      const [x, y] = points[side];
      return `<path d="M ${x} ${y} L ${hx} ${hy}" />`;
    }).join("");
    return `${lines}<circle cx="${hx}" cy="${hy}" r="2.8" />`;
  }).join("");
  const labels = SIDES.map((side) => {
    const [x, y] = points[side];
    const lx = 50 + (x - 50) * 0.78;
    const ly = 43.3 + (y - 43.3) * 0.73 + 2;
    return `<text x="${lx}" y="${ly}">${side}</text>`;
  }).join("");
  return `<svg viewBox="0 0 100 86.6" aria-hidden="true">${paths}${labels}</svg>`;
}

function renderBoard() {
  const size = 34;
  const hexWidth = size * 2;
  const hexHeight = Math.sqrt(3) * size;
  const padding = 70;
  const currentKey = cellKey(state.position.q, state.position.r);
  const visibility = computeVisibility(state.board, state.trailKeys, currentKey, state.pinnedKeys);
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

  elements.board.innerHTML = positions.map(({ cell, x, y }) => {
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
      cell.revealed && !cell.cardCollected ? "uncollected-room" : "",
      cell.cardCollected ? "collected-room" : "",
      isPlayer ? "player-room" : "",
      state.targetKeys.has(key) ? "valid-target" : "",
      state.homeHintKey === key ? "home-hint-room" : ""
    ].filter(Boolean).join(" ");
    const description = cell.revealed
      ? `${cell.roomType === "jail" ? "监牢房" : "通道房"}，${patternLabel(cell.groups)}`
      : "未揭示房间";
    return `
      <button class="${classes}" data-cell-key="${key}" type="button"
        style="left:${left}px;top:${top}px;opacity:${opacity}"
        aria-label="${description}${isPlayer ? "，玩家所在位置" : ""}">
        <span class="room-face">
          ${cell.revealed ? corridorSvg(cell) : `<span class="card-back"><i></i><b>?</b></span>`}
          ${cell.revealed && cell.roomType === "jail" ? `<span class="prison-label">监牢</span>` : ""}
          ${cell.revealed && !cell.cardCollected ? `<span class="card-cache">牌</span>` : ""}
          ${state.targetKeys.has(key) ? `<span class="target-ring"></span>` : ""}
        </span>
        ${isPlayer ? `
          <span class="player-arrows" aria-hidden="true">
            ${SIDES.map((side) => `<i class="player-arrow-${side.toLowerCase()}"></i>`).join("")}
          </span>
        ` : ""}
      </button>`;
  }).join("");

  elements.board.querySelectorAll("[data-cell-key]").forEach((button) => {
    button.addEventListener("click", () => handleCellClick(state.board.cells.get(button.dataset.cellKey)));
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
  elements.deckCount.textContent = state.deck.length;
  if (!state.hand.length) {
    elements.hand.innerHTML = `<div class="empty-hand">手牌为空。首次进入新房间可搜索一张卡牌。</div>`;
    return;
  }
  elements.hand.innerHTML = state.hand.map((cardId, index) => {
    const card = CARD_DEFINITIONS[cardId];
    const costLabel = card.cost === 0 ? "免费" : `${card.cost} 回合`;
    return `
      <button class="game-card ${card.cost === 2 ? "rare" : ""} ${state.selectedCardIndex === index ? "selected" : ""}"
        data-card-index="${index}" type="button">
        <span class="card-top"><i>${card.icon}</i><small>${costLabel}</small></span>
        <strong>${card.name}</strong>
        <p>${card.description}</p>
        <span class="card-number">${String(index + 1).padStart(2, "0")}</span>
      </button>`;
  }).join("");
  elements.hand.querySelectorAll("[data-card-index]").forEach((button) => {
    button.addEventListener("click", () => selectCard(Number(button.dataset.cardIndex)));
  });
}

function renderInspector() {
  if (state.selectedCardIndex === null) {
    elements.activeCardName.textContent = "未选择卡牌";
    elements.activeCardDescription.textContent = "首次进入新房间会搜索卡牌。点击手牌后选择高亮目标。";
    elements.actionBadge.textContent = state.cloakCharges
      ? `隐身保护 ×${state.cloakCharges}`
      : "等待行动";
    elements.actionBadge.className = `action-badge ${state.cloakCharges ? "free" : "neutral"}`;
    elements.cancelCard.classList.add("hidden");
    elements.statusTitle.textContent = state.edgeHintSide
      ? `里应提示：最近边缘位于${DIRECTIONS[state.edgeHintSide].label}方向`
      : "探索未知监狱，寻找边缘出口";
    return;
  }

  const card = CARD_DEFINITIONS[state.hand[state.selectedCardIndex]];
  elements.activeCardName.textContent = card.name;
  elements.activeCardDescription.textContent = card.description;
  elements.actionBadge.textContent = card.cost === 0 ? "免费使用" : `消耗 ${card.cost} 回合`;
  elements.actionBadge.className = `action-badge ${card.cost === 0 ? "free" : "cost"}`;
  elements.cancelCard.classList.remove("hidden");
  elements.statusTitle.textContent = card.target === "direction"
    ? `正在使用「${card.name}」· 请选择移动方向`
    : `正在使用「${card.name}」· 请选择高亮房间`;
}

function renderStats() {
  const daysRemaining = MAX_DAYS - state.day + 1;
  const roundsRemaining = ROUNDS_PER_DAY - state.turn + 1;
  const totalRemaining = (MAX_DAYS - state.day) * ROUNDS_PER_DAY + roundsRemaining;
  elements.dayLabel.textContent = `${String(state.day).padStart(2, "0")} / ${MAX_DAYS}`;
  elements.turnLabel.textContent = `${String(state.turn).padStart(2, "0")} / ${ROUNDS_PER_DAY}`;
  elements.countdownLabel.textContent = `${daysRemaining} 天`;
  elements.actionsLeft.textContent = roundsRemaining;
  elements.turnProgress.style.width = `${(totalRemaining / (MAX_DAYS * ROUNDS_PER_DAY)) * 100}%`;

  const cell = currentCell();
  const type = cell.roomType === "jail" ? "监牢房" : "通道房";
  elements.roomCoordinate.textContent = `${type} · ${cell.cardCollected ? "藏牌点已搜索" : "藏牌点待搜索"}`;
  elements.roomPattern.textContent = patternLabel(cell.groups);
  elements.accessibleText.textContent = `当前可抵达：${[...state.accessibleSides].join("、")} 墙`;

  const selectedCardId = state.selectedCardIndex === null ? null : state.hand[state.selectedCardIndex];
  document.querySelectorAll("[data-direction]").forEach((button) => {
    const side = button.dataset.direction;
    const canMove = Boolean(traverse(state.board, cell, state.accessibleSides, side));
    button.classList.toggle("blocked", !canMove);
    button.classList.toggle("edge-hint", state.edgeHintSide === side);
    button.disabled = state.gameOver || (state.selectedCardIndex !== null && selectedCardId !== "sprint") || !canMove;
  });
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
    const selectedCardId = state.selectedCardIndex === null ? null : state.hand[state.selectedCardIndex];
    if (selectedCardId === "sprint") useSprint(button.dataset.direction);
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
    const selectedCardId = state.selectedCardIndex === null ? null : state.hand[state.selectedCardIndex];
    if (selectedCardId === "sprint") useSprint(side);
    else attemptMove(side);
  }
});

updateSetupPreview();
showModal(elements.setupModal);
