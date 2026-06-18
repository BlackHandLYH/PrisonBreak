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

export const CARD_DEFINITIONS = {
  chisel: {
    name: "凿壁偷光",
    icon: "凿",
    description: "揭示一个相邻的未揭示房间。",
    tags: ["揭示"],
    cost: 0,
    target: "adjacentUnrevealed",
    weight: 18
  },
  conjure: {
    name: "无中生有",
    icon: "生",
    description: "获得两张随机卡牌。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  insideOutside: {
    name: "里应外合",
    icon: "应",
    description: "提示距离监狱边缘最近的方向，并将其标记为希望的出口。",
    tags: ["情报", "移动"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  hack: {
    name: "全能骇入",
    icon: "骇",
    description: "将任意已揭示通道房修改为 ABCDEF 全通房。",
    tags: ["改造"],
    cost: 1,
    target: "revealedPassage",
    weight: 4
  },
  excavate: {
    name: "挖掘通道",
    icon: "掘",
    description: "将一个已揭示房间中的多条独立通道互相连接。",
    tags: ["改造"],
    cost: 0,
    target: "revealedMultiple",
    weight: 10
  },
  homeNavigation: {
    name: "回家导航",
    icon: "家",
    description: "揭示距离当前位置最近的未揭示监牢房。",
    tags: ["揭示"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  directedTeleport: {
    name: "定向跃迁",
    icon: "定",
    description: "直接移动到任意一个已揭示房间。",
    tags: ["移动"],
    cost: 2,
    target: "anyRevealed",
    weight: 4
  },
  boldLeap: {
    name: "大胆跃迁",
    icon: "跃",
    description: "直接移动到距离不大于 4 的未揭示房间。",
    tags: ["移动"],
    cost: 1,
    target: "nearbyUnrevealed",
    weight: 6
  },
  sprint: {
    name: "全力冲刺",
    icon: "冲",
    description: "选定方向并持续前进，直到该方向不再有可用通路。",
    tags: ["移动"],
    cost: 1,
    target: "direction",
    weight: 10
  },
  cloak: {
    name: "隐身披肩",
    icon: "隐",
    description: "下一次在通道房遭遇查房时不会被逮捕。",
    tags: ["防护"],
    cost: 2,
    target: "instant",
    weight: 6
  },
  lightAll: {
    name: "都亮起来",
    icon: "亮",
    description: "揭示所有距离当前位置不大于 2 的房间。",
    tags: ["揭示"],
    cost: 1,
    target: "instant",
    weight: 8
  },
  autoCruise: {
    name: "自动巡航",
    icon: "航",
    description: "选择距离不大于 4 的房间，揭示可达的最短通路；无路可达则免费。",
    tags: ["揭示"],
    cost: 2,
    target: "nearbyAny",
    weight: 6
  },
  rest: {
    name: "原地休息",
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
    name: "大步流星",
    icon: "步",
    description: "进行一次免费的常规移动。使用后，累计进行 3 次常规移动才可再次使用。",
    tags: ["移动"],
    cost: 0,
    target: "direction",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  emergencyEvade: {
    name: "紧急避险",
    icon: "避",
    description: "移动到 2 格范围内一个已揭示的监牢房。每天仅能使用一次。",
    tags: ["移动"],
    cost: 0,
    target: "nearbyRevealedJail",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  displacementBeacon: {
    name: "位移信标",
    icon: "标",
    description: "将当前房间标记为「信标锁定」，并变为「位移传送」。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  displacementTeleport: {
    name: "位移传送",
    icon: "传",
    description: "移动到「信标锁定」房间，移除标记，并变回「位移信标」。",
    tags: ["移动"],
    cost: 1,
    target: "instant",
    weight: 0,
    innate: true,
    reusable: true
  },
  hiddenPocket: {
    name: "隐匿口袋",
    icon: "袋",
    description: "查房被逮捕后，随机保留至多 2 张普通手牌。",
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
    name: "贼不走空",
    icon: "贼",
    description: "进入新房间时，找到卡牌的概率额外增加 25%。",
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
    name: "目标明确",
    icon: "目",
    description: "游戏开始时自动使用一张「里应外合」。",
    tags: ["情报"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  mightyMiracle: {
    name: "大力奇迹",
    icon: "力",
    description: "可以进入没有通路的邻接房间，但额外消耗 2 回合。",
    tags: ["移动"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  cardMaster: {
    name: "卡牌大师",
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
    name: "挖墙小勺",
    icon: "勺",
    description: "无视通路，移动到一个任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 10
  },
  spinScout: {
    name: "自旋斥候",
    icon: "旋",
    description: "选定一个方向，提示并揭示该方向上存在的一个最小环路；不存在环路则免费。",
    tags: ["揭示"],
    cost: 1,
    target: "direction",
    weight: 6
  },
  jumpJoker: {
    name: "跳棋小丑",
    icon: "丑",
    description: "移动到距离恰好为 2 的已揭示房间；若中间存在未揭示房间，再获得一张跳棋小丑。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "distanceTwoRevealed",
    weight: 8
  },
  undergroundNetwork: {
    name: "地下网络",
    icon: "网",
    description: "进入一个随机的未揭示监牢房；若所有监牢房均已揭示，则直接越狱成功。",
    tags: ["移动", "越狱"],
    cost: 2,
    target: "instant",
    weight: 3
  },
  vipPassage: {
    name: "VIP通道",
    icon: "V",
    description: "直接移动到视野内任意一个房间。",
    tags: ["移动"],
    cost: 5,
    target: "visibleAny",
    weight: 4
  },
  hiddenTunnel: {
    name: "隐藏密道",
    icon: "密",
    description: "仅能在每天的第 1 回合使用，直接越狱成功。",
    tags: ["越狱"],
    cost: 0,
    target: "instant",
    weight: 0,
    uniqueRoomCard: true
  },
  wonderJourney: {
    name: "奇妙旅途",
    icon: "旅",
    description: "随机前往未知目的地，也可能回到起始点或直接越狱。",
    tags: ["移动", "越狱"],
    cost: 3,
    target: "instant",
    weight: 4
  },
  artificialSun: {
    name: "人工太阳",
    icon: "日",
    description: "揭示所有视野内的房间。",
    tags: ["揭示"],
    cost: 6,
    target: "instant",
    weight: 3
  },
  inversion: {
    name: "两级反转",
    icon: "反",
    description: "直接移动到监狱中对称的房间。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  reassemble: {
    name: "拆卸重组",
    icon: "拆",
    description: "将一个已揭示房间中的每个出入口隔离为独立通路，并获得一张全能骇入。",
    tags: ["改造", "手牌"],
    cost: 0,
    target: "anyRevealedIncludingCurrent",
    weight: 5
  },
  notDeadEnd: {
    name: "并非死路",
    icon: "路",
    description: "仅在当前只有一种常规移动选项时可用，移动到任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 8
  },
  vacuum: {
    name: "暴风吸入",
    icon: "吸",
    description: "获得 2 格范围内所有已揭示房间中的卡牌。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 5
  },
  goodBehavior: {
    name: "表现良好",
    icon: "良",
    description: "使处刑倒计时天数增加 1 天。仅在监牢房中时可使用。",
    tags: ["时间"],
    cost: 0,
    target: "instant",
    weight: 4
  },
  surrender: {
    name: "主动自首",
    icon: "首",
    description: "弃掉所有普通手牌，使处刑倒计时天数增加 1 天，并移动至最近的监牢房。",
    tags: ["移动", "时间", "手牌"],
    cost: 0,
    target: "instant",
    weight: 4
  },
  backpackExpansion: {
    name: "扩容背包",
    icon: "包",
    description: "使普通手牌上限增加 1，最高为 8。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  desperateSprint: {
    name: "竭力冲刺",
    icon: "竭",
    description: "移动到距离 N 格范围内的任意房间，N 为当前普通手牌数，随后弃掉所有普通手牌。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "handRangeAny",
    weight: 5
  },
  starMap: {
    name: "星罗棋布",
    icon: "星",
    description: "随机揭示当前视野内 10% 的未揭示房间。",
    tags: ["揭示"],
    cost: 3,
    target: "instant",
    weight: 5
  },
  searchTechnique: {
    name: "搜查技巧",
    icon: "搜",
    description: "当天进入新房间时，找到卡牌的概率额外增加 25%。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 7
  },
  disguiseQueen: {
    name: "变装皇后",
    icon: "装",
    description: "随机更换一张新的固有卡牌。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  balanceThis: {
    name: "这是制衡",
    icon: "衡",
    description: "将所有其他普通手牌变化为随机卡牌。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  gamblingAbyss: {
    name: "狂赌之渊",
    icon: "渊",
    description: "弃掉所有普通手牌，每弃掉一张便获得一张「赌命」，本牌也计入其中。",
    tags: ["手牌"],
    cost: 0,
    target: "instant",
    weight: 4
  },
  gambleLife: {
    name: "赌命",
    icon: "赌",
    description: "产生意想不到的效果。持有此牌时，只能使用「赌命」。",
    tags: ["移动", "时间", "手牌"],
    cost: 0,
    target: "instant",
    weight: 0,
    generatedOnly: true
  }
};

export const BASE_ROOM_CARD_CHANCE = 0.5;

export function advanceBigStrideCharge(ready, progress) {
  if (ready) return { ready: true, progress: 0 };
  const nextProgress = Math.min(3, progress + 1);
  return nextProgress === 3
    ? { ready: true, progress: 0 }
    : { ready: false, progress: nextProgress };
}

export function resolveCaughtHand(hand, innateCardId, random = Math.random) {
  if (innateCardId !== "hiddenPocket") {
    return { hand: [], retainedCount: 0 };
  }

  const shuffledHand = [...hand];
  for (let index = shuffledHand.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffledHand[index], shuffledHand[swapIndex]] = [shuffledHand[swapIndex], shuffledHand[index]];
  }
  const retainedHand = shuffledHand.slice(0, 2);
  return { hand: retainedHand, retainedCount: retainedHand.length };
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
  const innateBonus = innateCardId === "neverEmpty" ? 0.25 : 0;
  return Math.min(1, BASE_ROOM_CARD_CHANCE + innateBonus + temporaryBonus);
}

export function gambleLifeOutcome(random = Math.random) {
  const roll = random();
  const commonIndex = Math.floor(roll / 0.099);
  return commonIndex < 10 ? GAMBLE_LIFE_OUTCOMES[commonIndex] : "gainHiddenTunnel";
}
