export const CARD_TAGS = Object.freeze([
  "移动",
  "揭示",
  "改造",
  "时间",
  "手牌",
  "防护",
  "情报",
  "越狱"
]);

export const BIG_STRIDE_CHARGE = 5;
export const SPRINT_MAX_STEPS = 5;

export const CARD_DEFINITIONS = {
  chisel: {
    name: "前方有隐藏道路",
    icon: "凿",
    description: "揭示一个相邻的未揭示房间。",
    tags: ["揭示"],
    cost: 0,
    target: "adjacentUnrevealed",
    weight: 18
  },
  conjure: {
    name: "神抽两张启动",
    icon: "生",
    description: "获得两张随机卡牌。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 4
  },
  insideOutside: {
    name: "任务目标已更新",
    icon: "应",
    description: "提示距离监狱边缘最近的方向，并将其标记为希望的出口。",
    tags: ["情报", "移动"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  hack: {
    name: "控制台已开启",
    icon: "骇",
    description: "将任意已揭示通道房修改为 ABCDEF 全通房。",
    tags: ["改造"],
    cost: 1,
    target: "revealedPassage",
    weight: 4
  },
  excavate: {
    name: "这条路我来修",
    icon: "掘",
    description: "将一个已揭示房间中的多条独立通道互相连接。",
    tags: ["改造"],
    cost: 1,
    target: "revealedMultiple",
    weight: 10
  },
  homeNavigation: {
    name: "回城请按B",
    icon: "家",
    description: "揭示距离当前位置最近的未揭示监牢房。",
    tags: ["揭示"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  directedTeleport: {
    name: "传送门已就绪",
    icon: "定",
    description: "直接移动到任意一个已揭示房间。",
    tags: ["移动"],
    cost: 2,
    target: "anyRevealed",
    weight: 4
  },
  boldLeap: {
    name: "信仰之跃",
    icon: "跃",
    description: "直接移动到距离不大于 4 的未揭示房间。",
    tags: ["移动"],
    cost: 2,
    target: "nearbyUnrevealed",
    weight: 6
  },
  sprint: {
    name: "不要停下来啊",
    icon: "冲",
    description: "选定方向并持续前进，直到该方向不再有可用通路，至多移动 5 格。",
    tags: ["移动"],
    cost: 1,
    target: "direction",
    weight: 10
  },
  cloak: {
    name: "草丛里没有人",
    icon: "隐",
    description: "下一次在通道房遭遇查房时不会被逮捕。",
    tags: ["防护"],
    cost: 1,
    target: "instant",
    weight: 6
  },
  lightAll: {
    name: "都亮起来吧",
    icon: "亮",
    description: "揭示所有距离当前位置不大于 2 的房间。",
    tags: ["揭示"],
    cost: 1,
    target: "instant",
    weight: 8
  },
  navigationScout: {
    name: "跟着任务指引走",
    icon: "航",
    description: "选择距离不大于 4 的房间，揭示可达的最短通路；无路可达则免费。",
    tags: ["揭示"],
    cost: 1,
    target: "nearbyAny",
    weight: 6
  },
  rest: {
    name: "篝火旁坐一下",
    icon: "休",
    description: "保持原地不动。",
    tags: ["时间"],
    cost: 1,
    target: "instant",
    weight: 0,
    innate: true,
    reusable: true
  },
  bigStride: {
    name: "疾跑条又满了",
    icon: "步",
    description: "进行一次免费的常规移动。使用后，累计进行 5 次常规移动才可再次使用。",
    tags: ["移动"],
    cost: 0,
    target: "direction",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  emergencyEvade: {
    name: "翻滚有无敌帧",
    icon: "避",
    description: "移动到 2 格范围内任意一个已揭示房间。每天仅能使用一次。",
    tags: ["移动"],
    cost: 1,
    target: "nearbyRevealedAny",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  displacementBeacon: {
    name: "这里插个眼",
    icon: "标",
    description: "将当前房间标记为「信标锁定」，并变为「传送正在引导」。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  displacementTeleport: {
    name: "传送正在引导",
    icon: "传",
    description: "移动到「信标锁定」房间，移除标记，并变回「这里插个眼」。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 0,
    innate: true,
    reusable: true
  },
  hiddenPocket: {
    name: "背包还有一格",
    icon: "袋",
    description: "查房被逮捕时不会失去普通手牌。",
    tags: ["防护", "手牌"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  neverEmpty: {
    name: "箱子必须全摸",
    icon: "贼",
    description: "进入新房间时，找到卡牌的概率额外增加 15%。",
    tags: ["手牌"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  clearGoal: {
    name: "主线目标已锁定",
    icon: "目",
    description: "游戏开始时确定「希望的出口」；本局该方向的视野范围增加 1 格。",
    tags: ["情报"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  perseverance: {
    name: "今天也要挖矿",
    icon: "坚",
    description: "每天开始时，获得一张「钻石镐没带」。",
    tags: ["手牌", "移动"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  cardMaster: {
    name: "相信卡组的羁绊",
    icon: "师",
    description: "每使用一张卡牌，随机揭示一个距离最近的未揭示房间。",
    tags: ["揭示"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  wallSpoon: {
    name: "钻石镐没带",
    icon: "勺",
    description: "无视通路，移动到一个任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 10
  },
  dashScout: {
    name: "先把地图点亮",
    icon: "察",
    description: "选定一个方向，沿该方向持续揭示房间，直到该方向不再有通路。",
    tags: ["揭示"],
    cost: 0,
    target: "direction",
    weight: 7
  },
  spinScout: {
    name: "原地转圈找路",
    icon: "旋",
    description: "揭示选定方向上的一个最小环路；若不存在环路，则揭示该方向最近的 3 个房间。",
    tags: ["揭示"],
    cost: 1,
    target: "direction",
    weight: 6
  },
  jumpJoker: {
    name: "超级跳关",
    icon: "丑",
    description: "移动到距离恰好为 2 的已揭示房间；若中间存在未揭示房间，再获得一张「超级跳关」。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "distanceTwoRevealed",
    weight: 6
  },
  undergroundNetwork: {
    name: "下水道传送点",
    icon: "网",
    description: "仅在监牢房中可用，移动到任意一个已揭示监牢房。",
    tags: ["移动"],
    cost: 2,
    target: "anyRevealedJail",
    weight: 2
  },
  vipPassage: {
    name: "氪金玩家通道",
    icon: "V",
    description: "直接移动到视野内任意一个房间。",
    tags: ["移动"],
    cost: 5,
    target: "visibleAny",
    weight: 1
  },
  hiddenTunnel: {
    name: "墙后真的有路",
    icon: "密",
    description: "仅能在每天的第 1 回合使用，直接越狱成功。",
    tags: ["越狱"],
    cost: 0,
    target: "instant",
    weight: 0,
    uniqueRoomCard: true
  },
  wonderJourney: {
    name: "传送点选错了",
    icon: "旅",
    description: "随机前往未知目的地，也可能回到起始点或直接越狱。",
    tags: ["移动", "越狱"],
    cost: 3,
    target: "instant",
    weight: 4
  },
  artificialSun: {
    name: "赞美太阳",
    icon: "日",
    description: "揭示所有视野内的房间。",
    tags: ["揭示"],
    cost: 6,
    target: "instant",
    weight: 1
  },
  inversion: {
    name: "世界倒过来了",
    icon: "反",
    description: "直接移动到监狱中对称的房间。",
    tags: ["移动"],
    cost: 2,
    target: "instant",
    weight: 3
  },
  reassemble: {
    name: "究极手开工",
    icon: "拆",
    description: "将一个已揭示房间中的每个出入口隔离为独立通路，并获得一张「控制台已开启」。",
    tags: ["改造", "手牌"],
    cost: 0,
    target: "anyRevealedIncludingCurrent",
    weight: 5
  },
  notDeadEnd: {
    name: "空气墙不存在",
    icon: "路",
    description: "仅在当前只有一种常规移动选项时可用，移动到任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 8
  },
  vacuum: {
    name: "一键全部拾取",
    icon: "吸",
    description: "对 2 格范围内所有已揭示且尚未搜查的房间分别进行一次找牌判定。",
    tags: ["手牌"],
    cost: 2,
    target: "instant",
    weight: 5
  },
  goodBehavior: {
    name: "NPC好感度满了",
    icon: "良",
    description: "使处刑倒计时天数增加 1 天。仅在监牢房中时可使用。",
    tags: ["时间"],
    cost: 3,
    target: "instant",
    weight: 2
  },
  surrender: {
    name: "这把点了",
    icon: "首",
    description: "弃掉所有普通手牌并移动至最近的监牢房；若弃掉至少 2 张其他手牌，处刑倒计时增加 1 天。",
    tags: ["移动", "时间", "手牌"],
    cost: 1,
    target: "instant",
    weight: 2
  },
  backpackExpansion: {
    name: "背包格子加一",
    icon: "包",
    description: "使普通手牌上限增加 1，最高为 8。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 5
  },
  desperateSprint: {
    name: "负重拉满也要跑",
    icon: "竭",
    description: "移动到距离 N 格范围内的任意房间，N 为当前普通手牌数，随后弃掉所有普通手牌。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "handRangeAny",
    weight: 5
  },
  starMap: {
    name: "战争迷雾散开",
    icon: "星",
    description: "随机揭示当前视野内 25% 的未揭示房间，至少揭示 3 间。",
    tags: ["揭示"],
    cost: 2,
    target: "instant",
    weight: 5
  },
  searchTechnique: {
    name: "按住Alt看掉落",
    icon: "搜",
    description: "当天进入新房间时，找到卡牌的概率额外增加 15%。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 7
  },
  disguiseQueen: {
    name: "重新捏个角色",
    icon: "装",
    description: "随机更换一张新的固有卡牌。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  balanceThis: {
    name: "版本答案已更新",
    icon: "衡",
    description: "将所有其他普通手牌变化为随机卡牌。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  gamblingAbyss: {
    name: "十连抽现在开始",
    icon: "渊",
    description: "弃掉所有普通手牌，每弃掉一张便获得一张「这次到底歪不歪」，本牌也计入其中。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 4
  },
  gambleLife: {
    name: "这次到底歪不歪",
    icon: "赌",
    description: "产生意想不到的效果。持有此牌时，只能使用「这次到底歪不歪」。",
    tags: ["移动", "时间", "手牌"],
    cost: 0,
    target: "instant",
    weight: 0,
    generatedOnly: true
  },
  flashBomb: {
    name: "闪光弹来一个",
    icon: "闪",
    description: "揭示 N 格范围内的所有房间，N 为当前普通手牌数，随后弃掉所有普通手牌。",
    tags: ["揭示", "手牌"],
    cost: 1,
    target: "instant",
    weight: 4
  }
};

export const BASE_ROOM_CARD_CHANCE = 0.5;

export function advanceBigStrideCharge(ready, progress) {
  if (ready) return { ready: true, progress: 0 };
  const nextProgress = Math.min(BIG_STRIDE_CHARGE, progress + 1);
  return nextProgress === BIG_STRIDE_CHARGE
    ? { ready: true, progress: 0 }
    : { ready: false, progress: nextProgress };
}

export function resolveCaughtHand(hand, innateCardId, random = Math.random) {
  if (innateCardId !== "hiddenPocket") {
    return { hand: [], retainedCount: 0 };
  }
  return { hand: [...hand], retainedCount: hand.length };
}

export function resolveRoomCardPickup(
  cell,
  { hasSpace, guaranteed = false, findChance = BASE_ROOM_CARD_CHANCE, random = Math.random }
) {
  if (cell.cardAvailable) {
    if (!hasSpace) return { status: "pending", cardId: cell.cardId, wasPending: true };
    cell.cardAvailable = false;
    return { status: "collected", cardId: cell.cardId, wasPending: true };
  }
  if (cell.cardCollected) return { status: "resolved", cardId: null };

  cell.cardCollected = true;
  if (!cell.cardId) return { status: "empty", cardId: null };
  if (!guaranteed && random() >= findChance) {
    return { status: "missed", cardId: null };
  }
  if (!hasSpace) {
    cell.cardAvailable = true;
    return { status: "pending", cardId: cell.cardId, wasPending: false };
  }
  return { status: "collected", cardId: cell.cardId, wasPending: false };
}

export const GAMBLE_LIFE_OUTCOMES = [
  "randomRoom",
  "fillHand",
  "discardHand",
  "nothing",
  "addDay",
  "loseDay",
  "turnOne",
  "turnTwelve",
  "gainJourney",
  "gainGambles",
  "revealNearby",
  "transformHand",
  "gainHiddenTunnel"
];

export const INNATE_CARD_IDS = Object.entries(CARD_DEFINITIONS)
  .filter(([, card]) => card.innate)
  .map(([cardId]) => cardId);

export const SETUP_INNATE_CARD_IDS = Object.entries(CARD_DEFINITIONS)
  .filter(([, card]) => card.setupSelectable)
  .map(([cardId]) => cardId);

export const ORDINARY_CARD_IDS = Object.entries(CARD_DEFINITIONS)
  .filter(([, card]) => !card.innate)
  .map(([cardId]) => cardId);

function weightedCard(entries, random) {
  const totalWeight = entries.reduce((total, [, card]) => total + card.weight, 0);
  let roll = random() * totalWeight;
  for (const [cardId, card] of entries) {
    roll -= card.weight;
    if (roll < 0) return cardId;
  }
  return entries.at(-1)[0];
}

function randomCardEntries() {
  return Object.entries(CARD_DEFINITIONS)
    .filter(([, card]) =>
      card.weight > 0 && !card.innate && !card.uniqueRoomCard && !card.generatedOnly
    );
}

export function createRoomCardAssignments(roomCount, random = Math.random) {
  const count = Math.max(0, Math.floor(roomCount));
  if (count === 0) return [];

  const entries = randomCardEntries();
  const cards = Array.from({ length: count }, () => weightedCard(entries, random));
  cards[Math.floor(random() * count)] = "hiddenTunnel";
  return cards;
}

export function drawUnlimitedCard(random = Math.random) {
  return weightedCard(randomCardEntries(), random);
}

export function roomCardFindChance(innateCardId, temporaryBonus = 0) {
  const innateBonus = innateCardId === "neverEmpty" ? 0.15 : 0;
  return Math.min(1, BASE_ROOM_CARD_CHANCE + innateBonus + temporaryBonus);
}

export function gambleLifeOutcome(random = Math.random) {
  const roll = random();
  const commonOutcomes = GAMBLE_LIFE_OUTCOMES.slice(0, -1);
  const commonChance = 0.99 / commonOutcomes.length;
  const commonIndex = Math.floor(roll / commonChance);
  return commonOutcomes[commonIndex] ?? "gainHiddenTunnel";
}
