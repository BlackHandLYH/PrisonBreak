import {
  CARD_TAGS,
  CARD_TAG_VISUALS,
  CARD_RARITIES,
  CARD_RARITY_VISUALS,
  CARD_DEFINITIONS,
  compareCardsByTagOrder,
  BIG_STRIDE_CHARGE,
  SPRINT_MAX_STEPS,
  BASE_ROOM_CARD_CHANCE,
  INNATE_CARD_IDS,
  SETUP_INNATE_CARD_IDS
} from "./cards.js";

const RULE_FILES = ["cards.js", "engine.js", "game.js", "simulation-core.js"];
const APP_BASE = "./app/";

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
  nearbyRevealedAny: "2 格内已揭示房间",
  distanceTwoRevealed: "恰好 2 格的已揭示房间",
  anyRevealedJail: "任意已揭示监牢房",
  visibleAny: "视野内任意房间",
  anyRevealedIncludingCurrent: "任意已揭示房间（含当前）",
  handRangeAny: "手牌数量范围内任意房间",
  chargeRangeAny: "充能范围内任意房间",
  withinFiveAny: "5 格内任意房间",
  revealedFourOpen: "至少四面通路的已揭示房间"
};

const elements = {
  sourceState: document.querySelector("#sourceState"),
  versionLabel: document.querySelector("#versionLabel"),
  rulesHash: document.querySelector("#rulesHash"),
  metricGrid: document.querySelector("#metricGrid"),
  baseFindChance: document.querySelector("#baseFindChance"),
  strideChargeLabel: document.querySelector("#strideChargeLabel"),
  strideCharge: document.querySelector("#strideCharge"),
  sprintLimitLabel: document.querySelector("#sprintLimitLabel"),
  sprintLimit: document.querySelector("#sprintLimit"),
  totalWeight: document.querySelector("#totalWeight"),
  balanceState: document.querySelector("#balanceState"),
  searchInput: document.querySelector("#searchInput"),
  typeFilter: document.querySelector("#typeFilter"),
  costFilter: document.querySelector("#costFilter"),
  tagFilter: document.querySelector("#tagFilter"),
  resetFilters: document.querySelector("#resetFilters"),
  tagQuickFilter: document.querySelector("#tagQuickFilter"),
  rarityQuickFilter: document.querySelector("#rarityQuickFilter"),
  resultCount: document.querySelector("#resultCount"),
  cardGrid: document.querySelector("#cardGrid"),
  emptyState: document.querySelector("#emptyState"),
  cardTemplate: document.querySelector("#cardTemplate")
};

const setupInnateSet = new Set(SETUP_INNATE_CARD_IDS);
const innateSet = new Set(INNATE_CARD_IDS);
const weightedRoomCards = Object.entries(CARD_DEFINITIONS)
  .filter(([, card]) =>
    card.weight > 0 && !card.innate && !card.uniqueRoomCard && !card.generatedOnly
  );
const totalRoomWeight = weightedRoomCards
  .reduce((sum, [, card]) => sum + card.weight, 0);

let balanceSummary = null;
let balanceMatchesRules = false;
let selectedRarity = "all";

function cardType(cardId, card) {
  if (card.uniqueRoomCard || card.generatedOnly) return "special";
  if (setupInnateSet.has(cardId)) return "setupInnate";
  if (innateSet.has(cardId)) return "otherInnate";
  return "ordinary";
}

function costLabel(card) {
  if (card.passive) return "被动";
  return card.cost === 0 ? "免费" : `${card.cost} 回合`;
}

function weightLabel(card) {
  if (card.uniqueRoomCard) return "每局固定 1 张";
  if (card.generatedOnly) return "不进入房间池";
  if (card.innate) return "不进入房间池";
  return card.weight > 0 ? String(card.weight) : "不进入随机池";
}

function rateLabel(card) {
  if (card.uniqueRoomCard) return "独立放置";
  if (card.generatedOnly || card.innate || card.weight <= 0) return "—";
  return `${(card.weight / totalRoomWeight * 100).toFixed(2)}%`;
}

function simulationFor(cardId) {
  if (!balanceMatchesRules || !balanceSummary) return null;
  if (setupInnateSet.has(cardId)) {
    const metric = balanceSummary.innates?.[cardId];
    if (!metric) return null;
    return {
      acquired: `${metric.games.toLocaleString()} 局`,
      used: "持续 / 固有",
      winRate: metric.games ? `${(metric.wins / metric.games * 100).toFixed(1)}%` : "—"
    };
  }
  const metric = balanceSummary.cards?.[cardId];
  if (!metric || !balanceSummary.totalGames) return null;
  return {
    acquired: (metric.acquired / balanceSummary.totalGames).toFixed(2),
    used: (metric.used / balanceSummary.totalGames).toFixed(2),
    winRate: metric.gamesUsed
      ? `${(metric.winsWhenUsed / metric.gamesUsed * 100).toFixed(1)}%`
      : "—"
  };
}

function renderOverview() {
  const specialCount = Object.entries(CARD_DEFINITIONS)
    .filter(([, card]) => card.uniqueRoomCard || card.generatedOnly)
    .length;
  const metrics = [
    ["卡牌定义", Object.keys(CARD_DEFINITIONS).length],
    ["随机房间牌", weightedRoomCards.length],
    ["固有卡牌状态", innateSet.size],
    ["开局固有选项", setupInnateSet.size],
    ["特殊牌", specialCount]
  ];
  elements.metricGrid.innerHTML = metrics.map(([label, value]) => `
    <article>
      <span>${label}</span>
      <strong>${value}</strong>
    </article>
  `).join("");
  elements.baseFindChance.textContent = `${BASE_ROOM_CARD_CHANCE * 100}%`;
  elements.strideChargeLabel.textContent = `「${CARD_DEFINITIONS.bigStride.name}」充能`;
  elements.strideCharge.textContent = `${BIG_STRIDE_CHARGE} 次常规移动`;
  elements.sprintLimitLabel.textContent = `「${CARD_DEFINITIONS.sprint.name}」上限`;
  elements.sprintLimit.textContent = `${SPRINT_MAX_STEPS} 格`;
  elements.totalWeight.textContent = totalRoomWeight;
}

function renderFilterOptions() {
  elements.tagFilter.innerHTML = [
    '<option value="all">全部标签</option>',
    ...CARD_TAGS.map((tag) => `<option value="${tag}">${tag}</option>`)
  ].join("");
  elements.tagQuickFilter.innerHTML = [
    '<button class="active" type="button" data-tag="all">全部</button>',
    ...CARD_TAGS.map((tag) => {
      const visual = CARD_TAG_VISUALS[tag];
      return `<button type="button" data-tag="${tag}" data-card-tag="${tag}"
        style="--tag-color:${visual.color};--tag-icon:url('${visual.icon}')">
        <i></i>${tag}
      </button>`;
    })
  ].join("");
  elements.rarityQuickFilter.innerHTML = [
    '<button class="active" type="button" data-rarity="all">全部稀有度</button>',
    ...CARD_RARITIES.map((rarity) => {
      const visual = CARD_RARITY_VISUALS[rarity];
      return `<button type="button" data-rarity="${rarity}"
        style="--rarity-color:${visual.color};--rarity-rgb:${visual.rgb}">
        <i></i>${rarity}
      </button>`;
    })
  ].join("");
}

function matchesType(cardId, card, selectedType) {
  return selectedType === "all" || cardType(cardId, card) === selectedType;
}

function matchesCost(card, selectedCost) {
  if (selectedCost === "all") return true;
  if (selectedCost === "passive") return Boolean(card.passive);
  if (card.passive) return false;
  if (selectedCost === "3plus") return card.cost >= 3;
  return card.cost === Number(selectedCost);
}

function currentCards() {
  const query = elements.searchInput.value.trim().toLocaleLowerCase("zh-CN");
  const selectedType = elements.typeFilter.value;
  const selectedCost = elements.costFilter.value;
  const selectedTag = elements.tagFilter.value;
  const entries = Object.entries(CARD_DEFINITIONS)
    .map(([cardId, card], sourceIndex) => ({ cardId, card, sourceIndex }))
    .filter(({ cardId, card }) => {
      const searchable = [
        cardId,
        card.name,
        card.nameSource,
        card.description,
        card.target,
        card.rarity,
        ...card.tags
      ].join(" ").toLocaleLowerCase("zh-CN");
      return (!query || searchable.includes(query))
        && matchesType(cardId, card, selectedType)
        && matchesCost(card, selectedCost)
        && (selectedRarity === "all" || card.rarity === selectedRarity)
        && (selectedTag === "all" || card.tags.includes(selectedTag));
    });

  entries.sort((left, right) =>
    compareCardsByTagOrder(left.card, right.card, selectedTag)
    || left.sourceIndex - right.sourceIndex
  );
  return entries;
}

function tagMarkup(tag) {
  return `<button type="button" data-filter-tag="${tag}" data-card-tag="${tag}">${tag}</button>`;
}

function rarityMarkup(rarity) {
  const visual = CARD_RARITY_VISUALS[rarity];
  return `<span class="rarity-tag" data-card-rarity="${rarity}"
    style="--rarity-color:${visual.color};--rarity-rgb:${visual.rgb}">${rarity}</span>`;
}

function renderCards() {
  const cards = currentCards();
  const fragment = document.createDocumentFragment();
  for (const { cardId, card } of cards) {
    const node = elements.cardTemplate.content.firstElementChild.cloneNode(true);
    const type = cardType(cardId, card);
    const visual = CARD_TAG_VISUALS[card.primaryTag];
    node.dataset.cardType = type;
    node.dataset.primaryTag = card.primaryTag;
    node.style.setProperty("--card-color", visual.color);
    node.style.setProperty("--card-rgb", visual.rgb);
    node.querySelector(".card-icon").setAttribute("aria-label", card.primaryTag);
    node.querySelector(".card-icon").dataset.cardIcon = card.primaryTag;
    node.querySelector(".card-cost").textContent = costLabel(card);
    node.querySelector("h3").textContent = card.name;
    node.querySelector(".card-description").textContent = card.description;
    node.querySelector(".card-name-source").textContent = `卡名来源：${card.nameSource}`;
    node.querySelector(".card-target").textContent = TARGET_LABELS[card.target] ?? card.target;
    node.querySelector(".card-weight").textContent = weightLabel(card);
    node.querySelector(".card-rate").textContent = rateLabel(card);
    node.querySelector(".card-tags").innerHTML = card.tags
      .map(tagMarkup)
      .join("") + rarityMarkup(card.rarity);

    const simulation = simulationFor(cardId);
    if (simulation) {
      const metrics = node.querySelector(".simulation-metrics");
      metrics.classList.remove("hidden");
      for (const [key, value] of Object.entries(simulation)) {
        metrics.querySelector(`[data-sim="${key}"]`).textContent = value;
      }
    }
    fragment.append(node);
  }
  elements.cardGrid.replaceChildren(fragment);
  elements.resultCount.textContent = `显示 ${cards.length} / ${Object.keys(CARD_DEFINITIONS).length} 张`;
  elements.emptyState.classList.toggle("hidden", cards.length !== 0);
}

function setTagFilter(tag) {
  elements.tagFilter.value = tag;
  elements.tagQuickFilter.querySelectorAll("[data-tag]").forEach((button) => {
    button.classList.toggle("active", button.dataset.tag === tag);
  });
  renderCards();
}

function setRarityFilter(rarity, shouldRender = true) {
  selectedRarity = rarity;
  elements.rarityQuickFilter.querySelectorAll("[data-rarity]").forEach((button) => {
    button.classList.toggle("active", button.dataset.rarity === rarity);
  });
  if (shouldRender) renderCards();
}

function bindControls() {
  for (const control of [
    elements.searchInput,
    elements.typeFilter,
    elements.costFilter,
    elements.tagFilter
  ]) {
    control.addEventListener(control === elements.searchInput ? "input" : "change", () => {
      if (control === elements.tagFilter) setTagFilter(elements.tagFilter.value);
      else renderCards();
    });
  }
  elements.resetFilters.addEventListener("click", () => {
    elements.searchInput.value = "";
    elements.typeFilter.value = "all";
    elements.costFilter.value = "all";
    setRarityFilter("all", false);
    setTagFilter("all");
  });
  elements.tagQuickFilter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-tag]");
    if (button) setTagFilter(button.dataset.tag);
  });
  elements.rarityQuickFilter.addEventListener("click", (event) => {
    const button = event.target.closest("[data-rarity]");
    if (button) setRarityFilter(button.dataset.rarity);
  });
  elements.cardGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-filter-tag]");
    if (button) setTagFilter(button.dataset.filterTag);
  });
}

async function currentRulesHash() {
  const chunks = [];
  let length = 0;
  for (const file of RULE_FILES) {
    const nameBytes = new TextEncoder().encode(file);
    const response = await fetch(`${APP_BASE}${file}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`无法读取 ${file}`);
    const fileBytes = new Uint8Array(await response.arrayBuffer());
    chunks.push(nameBytes, fileBytes);
    length += nameBytes.length + fileBytes.length;
  }
  const input = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    input.set(chunk, offset);
    offset += chunk.length;
  }
  const digest = await crypto.subtle.digest("SHA-256", input);
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

async function loadBalanceSummary(rulesHash) {
  try {
    const response = await fetch(`${APP_BASE}balance-summary.json`, { cache: "no-store" });
    if (!response.ok) throw new Error("未找到平衡报告");
    balanceSummary = await response.json();
    balanceMatchesRules = balanceSummary.config?.rulesHash === rulesHash;
    if (balanceMatchesRules) {
      const winRate = balanceSummary.totalGames
        ? balanceSummary.wins / balanceSummary.totalGames * 100
        : 0;
      elements.balanceState.className = "balance-state current";
      elements.balanceState.innerHTML = `
        <strong>已连接当前规则的平衡数据</strong>
        <span>${balanceSummary.totalGames.toLocaleString()} 局模拟 · 总胜率 ${winRate.toFixed(2)}% · 种子 ${balanceSummary.config.seed}</span>
      `;
    } else {
      elements.balanceState.className = "balance-state stale";
      elements.balanceState.innerHTML = `
        <strong>现有平衡报告已过期</strong>
        <span>报告指纹 ${balanceSummary.config?.rulesHash?.slice(0, 12) ?? "未知"} 与当前规则不一致，因此卡面未混入旧统计。</span>
      `;
    }
  } catch {
    elements.balanceState.className = "balance-state unavailable";
    elements.balanceState.innerHTML = `
      <strong>没有可用的平衡报告</strong>
      <span>卡牌图鉴仍已从当前规则正常生成。</span>
    `;
  }
}

async function loadVersion() {
  try {
    const response = await fetch("./package.json", { cache: "no-store" });
    if (!response.ok) throw new Error();
    const packageData = await response.json();
    elements.versionLabel.textContent = packageData.version ? `v${packageData.version}` : "当前版本";
  } catch {
    elements.versionLabel.textContent = "当前版本";
  }
}

async function initialize() {
  renderOverview();
  renderFilterOptions();
  bindControls();
  renderCards();
  try {
    const [hash] = await Promise.all([currentRulesHash(), loadVersion()]);
    elements.rulesHash.textContent = hash.slice(0, 12);
    elements.rulesHash.title = hash;
    await loadBalanceSummary(hash);
    elements.sourceState.className = "source-state ready";
    elements.sourceState.innerHTML = "<i></i><span>已读取当前规则</span>";
    renderCards();
  } catch (error) {
    elements.rulesHash.textContent = "不可用";
    elements.sourceState.className = "source-state warning";
    elements.sourceState.innerHTML = `<i></i><span>${error.message}</span>`;
    elements.balanceState.className = "balance-state unavailable";
    elements.balanceState.innerHTML = `
      <strong>规则指纹不可用</strong>
      <span>卡牌定义已载入，但请通过项目服务器打开本页面以读取完整规则文件。</span>
    `;
  }
}

initialize();
