export const CARD_TAGS = Object.freeze([
  "固有",
  "移动",
  "揭示",
  "改造",
  "任务",
  "奖励",
  "时间",
  "手牌",
  "避险",
  "定位",
  "赌博",
  "越狱"
]);

export const CARD_TAG_VISUALS = Object.freeze({
  固有: { color: "#4f8cff", rgb: "79, 140, 255", icon: "./app/assets/固有.svg" },
  移动: { color: "#a8e8ff", rgb: "168, 232, 255", icon: "./app/assets/移动.svg" },
  揭示: { color: "#d7f25d", rgb: "215, 242, 93", icon: "./app/assets/揭示.svg" },
  改造: { color: "#f09945", rgb: "240, 153, 69", icon: "./app/assets/改造.svg" },
  任务: { color: "#7cc6ff", rgb: "124, 198, 255", icon: "./app/assets/任务.svg" },
  奖励: { color: "#ffdf72", rgb: "255, 223, 114", icon: "./app/assets/奖励.svg" },
  时间: { color: "#bb8bff", rgb: "187, 139, 255", icon: "./app/assets/时间.svg" },
  手牌: { color: "#ffca5d", rgb: "255, 202, 93", icon: "./app/assets/手牌.svg" },
  避险: { color: "#56dcb9", rgb: "86, 220, 185", icon: "./app/assets/防护.svg" },
  定位: { color: "#c6ced7", rgb: "198, 206, 215", icon: "./app/assets/情报.svg" },
  赌博: { color: "#ff5fb8", rgb: "255, 95, 184", icon: "./app/assets/赌博.svg" },
  越狱: { color: "#ff7760", rgb: "255, 119, 96", icon: "./app/assets/越狱.svg" }
});

export const CARD_RARITIES = Object.freeze(["常见", "稀有", "传奇"]);

export const CARD_RARITY_VISUALS = Object.freeze({
  常见: { color: "#6f9fbd", rgb: "111, 159, 189" },
  稀有: { color: "#7656c9", rgb: "118, 86, 201" },
  传奇: { color: "#b96832", rgb: "185, 104, 50" }
});

const CARD_TAG_ORDER = new Map(CARD_TAGS.map((tag, index) => [tag, index]));

export function compareCardTagSequences(leftTags, rightTags) {
  const length = Math.max(leftTags.length, rightTags.length);
  for (let index = 0; index < length; index += 1) {
    const leftOrder = leftTags[index] === undefined
      ? CARD_TAGS.length
      : CARD_TAG_ORDER.get(leftTags[index]);
    const rightOrder = rightTags[index] === undefined
      ? CARD_TAGS.length
      : CARD_TAG_ORDER.get(rightTags[index]);
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;
  }
  return 0;
}

export function compareCardsByTagOrder(leftCard, rightCard, selectedTag = "all") {
  if (selectedTag !== "all") {
    const leftPrimary = leftCard.primaryTag === selectedTag;
    const rightPrimary = rightCard.primaryTag === selectedTag;
    if (leftPrimary !== rightPrimary) return leftPrimary ? -1 : 1;
    return compareCardTagSequences(leftCard.tags.slice(1), rightCard.tags.slice(1));
  }
  return compareCardTagSequences(leftCard.tags, rightCard.tags);
}

export const BIG_STRIDE_CHARGE = 5;
export const SPRINT_MAX_STEPS = 5;

export const CARD_DEFINITIONS = {
  chisel: {
    name: "侦测箭",
    description: "揭示一个相邻的未揭示房间。",
    tags: ["揭示"],
    cost: 0,
    target: "adjacentUnrevealed",
    weight: 14
  },
  conjure: {
    name: "幸运女神在微笑",
    description: "获得两张随机卡牌。",
    tags: ["手牌", "赌博"],
    cost: 1,
    target: "instant",
    weight: 4
  },
  insideOutside: {
    name: "命运",
    description: "提示距离监狱边缘最近的方向，并将其标记为希望的出口。",
    tags: ["定位", "移动"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  hack: {
    name: "黑客入侵",
    description: "将任意已揭示通道房修改为 ABCDEF 全通房。",
    tags: ["改造"],
    cost: 1,
    target: "revealedPassage",
    weight: 4
  },
  excavate: {
    name: "光子投射器",
    description: "将一个已揭示房间中的多条独立通道互相连接。",
    tags: ["改造"],
    cost: 1,
    target: "revealedMultiple",
    weight: 10
  },
  homeNavigation: {
    name: "集结号令",
    description: "揭示距离当前位置最近的未揭示监牢房。",
    tags: ["揭示", "避险"],
    cost: 0,
    target: "instant",
    weight: 8
  },
  directedTeleport: {
    name: "曲境折跃",
    description: "直接移动到任意一个已揭示房间。",
    tags: ["移动"],
    cost: 2,
    target: "anyRevealed",
    weight: 4
  },
  boldLeap: {
    name: "喷射背包",
    description: "直接移动到距离不大于 4 的未揭示房间。",
    tags: ["移动"],
    cost: 2,
    target: "nearbyUnrevealed",
    weight: 6
  },
  sprint: {
    name: "动力冲刺",
    description: "选定方向并持续前进，直到该方向不再有可用通路，至多移动 5 格。",
    tags: ["移动", "赌博"],
    cost: 1,
    target: "direction",
    weight: 10
  },
  cloak: {
    name: "幽灵形态",
    description: "获得【草丛】状态，持续至下一天开始。【草丛】状态下，查房时不会被逮捕。",
    tags: ["避险"],
    cost: 1,
    target: "instant",
    weight: 6
  },
  lightAll: {
    name: "战术目镜",
    description: "揭示所有距离当前位置不大于 2 的房间。",
    tags: ["揭示"],
    cost: 1,
    target: "instant",
    weight: 8
  },
  navigationScout: {
    name: "猎鹰之灵",
    description: "选择距离不大于 4 的房间，揭示可达的最短通路；无路可达则免费。",
    tags: ["揭示"],
    cost: 1,
    target: "nearbyAny",
    weight: 6
  },
  rest: {
    name: "回城读条",
    description: "保持原地不动。",
    tags: ["时间"],
    cost: 1,
    target: "instant",
    weight: 0,
    innate: true,
    reusable: true
  },
  bigStride: {
    name: "疾跑",
    description: "进行一次免费的常规移动。使用后，累计进行 5 次常规移动才可再次使用。",
    tags: ["移动"],
    cost: 0,
    target: "direction",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  emergencyEvade: {
    name: "先知药剂",
    description: "任务：已揭示 8 个监牢房，已到达的监牢房额外计 1 个进度。完成后揭示所有监牢房，并变为「奥术跃迁」。",
    tags: ["任务", "揭示"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  oracleNetwork: {
    name: "奥术跃迁",
    description: "移动至任意一个已揭示监牢房。",
    tags: ["奖励", "移动"],
    cost: 1,
    target: "anyRevealedJail",
    weight: 0,
    innate: true,
    innateDerived: true,
    reusable: true
  },
  displacementBeacon: {
    name: "放置传送信标",
    description: "将当前房间标记为「真眼」，并将本牌变为「传送就绪」。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true
  },
  displacementTeleport: {
    name: "传送就绪",
    description: "移动到「真眼」房间。使用本牌或新一天开始时，移除「真眼」标记，并将本牌变回「放置传送信标」。",
    tags: ["移动"],
    cost: 0,
    target: "instant",
    weight: 0,
    innate: true,
    reusable: true
  },
  hiddenPocket: {
    name: "工作台",
    description: "任务：合计改造 10 个房间。完成后变为「创造模式」。",
    tags: ["任务", "改造"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  creativeMode: {
    name: "创造模式",
    description: "选择距离 5 格以内的任意房间，使该房间及周围 2 格范围内的房间都变为 ABCDEF 全通房。使用两张其他改造牌后可再次使用。",
    tags: ["奖励", "改造"],
    cost: 0,
    target: "withinFiveAny",
    weight: 0,
    innate: true,
    innateDerived: true,
    reusable: true
  },
  neverEmpty: {
    name: "探云手",
    description: "游戏开始时获得 1 层永久【妙手】状态。每层【妙手】使进入新房间时找到卡牌的概率额外增加 15%，至多 3 层。",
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
    name: "洞察",
    description: "游戏开始时确定「希望的出口」；本局该方向的视野范围增加 1 格。",
    tags: ["定位"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  perseverance: {
    name: "开牌时间",
    description: "被动：每天开始时，所有普通手牌变为「命运已做出了选择」。任务：使用 10 次赌博牌。完成后变为「命运在手」。",
    tags: ["任务", "赌博"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    setupSelectable: true,
    reusable: true,
    passive: true
  },
  loadedDice: {
    name: "命运在手",
    description: "被动：每天开始时，所有普通手牌变为「命运已做出了选择」并补满手牌。该牌现在只会得到有益结果，大奖几率提升至 5%。",
    tags: ["奖励", "赌博"],
    cost: 0,
    target: "passive",
    weight: 0,
    innate: true,
    innateDerived: true,
    reusable: true,
    passive: true
  },
  cardMaster: {
    name: "选牌大师",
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
    name: "火箭重锤",
    description: "无视通路，移动到一个任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 10,
    innateDerived: true
  },
  dashScout: {
    name: "精准弹幕",
    description: "选定一个方向，沿该方向持续揭示房间，直到该方向不再有通路。",
    tags: ["揭示", "赌博"],
    cost: 0,
    target: "direction",
    weight: 7
  },
  spinScout: {
    name: "审判",
    description: "揭示选定方向上的一个最小环路；若不存在环路，则揭示该方向最近的 3 个房间。",
    tags: ["揭示"],
    cost: 1,
    target: "direction",
    weight: 6
  },
  jumpJoker: {
    name: "震荡地雷",
    description: "移动到距离恰好为 2 的已揭示房间；若中间存在未揭示房间，再获得一张「震荡地雷」。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "distanceTwoRevealed",
    weight: 6
  },
  undergroundNetwork: {
    name: "深渊潜航",
    description: "仅在监牢房中可用，移动到任意一个已揭示监牢房。",
    tags: ["移动"],
    cost: 2,
    target: "anyRevealedJail",
    weight: 2
  },
  vipPassage: {
    name: "英雄登场",
    description: "直接移动到视野内任意一个房间。",
    tags: ["移动"],
    cost: 5,
    target: "visibleAny",
    weight: 1
  },
  hiddenTunnel: {
    name: "敌方水晶已被摧毁",
    description: "仅能在每天的第 1 回合使用，直接越狱成功。",
    tags: ["越狱"],
    cost: 0,
    target: "instant",
    weight: 0,
    uniqueRoomCard: true
  },
  wonderJourney: {
    name: "神奇旅程",
    description: "随机前往未知目的地，也可能回到起始点或直接越狱。",
    tags: ["移动", "越狱", "赌博"],
    cost: 3,
    target: "instant",
    weight: 4
  },
  artificialSun: {
    name: "日炎耀斑",
    description: "揭示所有视野内的房间。",
    tags: ["揭示"],
    cost: 6,
    target: "instant",
    weight: 1
  },
  inversion: {
    name: "超动力定位转换器",
    description: "直接移动到监狱中对称的房间。",
    tags: ["移动", "定位"],
    cost: 2,
    target: "instant",
    weight: 3
  },
  reassemble: {
    name: "构造与分解",
    description: "将一个已揭示房间中的每个出入口隔离为独立通路，并获得一张「黑客入侵」。",
    tags: ["改造", "手牌"],
    cost: 0,
    target: "anyRevealedIncludingCurrent",
    weight: 5
  },
  notDeadEnd: {
    name: "火箭重拳",
    description: "仅在当前只有一种常规移动选项时可用，移动到任意邻接房间。",
    tags: ["移动"],
    cost: 1,
    target: "adjacentAny",
    weight: 8
  },
  vacuum: {
    name: "战利品箱",
    description: "对 2 格范围内所有已揭示且尚未搜查的房间分别进行一次找牌判定。",
    tags: ["手牌"],
    cost: 2,
    target: "instant",
    weight: 5
  },
  goodBehavior: {
    name: "时光倒流",
    description: "使处刑倒计时天数增加 1 天。仅在监牢房中且没有其他普通手牌时可使用。",
    tags: ["时间"],
    cost: 3,
    target: "instant",
    weight: 2
  },
  surrender: {
    name: "发起投降",
    description: "弃掉所有其他普通手牌、失去所有状态并移动至最近的监牢房；若失去的卡牌数与状态数之和至少为 3，处刑倒计时增加 1 天。",
    tags: ["移动", "时间", "手牌"],
    cost: 1,
    target: "instant",
    weight: 2
  },
  backpackExpansion: {
    name: "第七件装备",
    description: "使普通手牌上限增加 1，最高为 8。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 5
  },
  desperateSprint: {
    name: "诸神黄昏",
    description: "移动到距离 N 格范围内的任意房间，N 为当前普通手牌数，随后弃掉所有普通手牌。",
    tags: ["移动", "手牌"],
    cost: 1,
    target: "handRangeAny",
    weight: 5
  },
  starMap: {
    name: "战争迷雾",
    description: "随机揭示当前视野内 25% 的未揭示房间，至少揭示 3 间。",
    tags: ["揭示"],
    cost: 2,
    target: "instant",
    weight: 5
  },
  searchTechnique: {
    name: "赏金猎人",
    description: "获得 1 层【妙手】状态。每层使进入新房间时找到卡牌的概率额外增加 15%，至多 3 层；当天结束时移除本牌获得的层数。",
    tags: ["手牌"],
    cost: 1,
    target: "instant",
    weight: 7
  },
  disguiseQueen: {
    name: "天生幻魅",
    description: "随机更换一张新的固有卡牌。",
    tags: ["手牌", "赌博"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  balanceThis: {
    name: "重新洗牌",
    description: "将所有其他普通手牌变化为随机卡牌。",
    tags: ["手牌", "赌博"],
    cost: 0,
    target: "instant",
    weight: 5
  },
  gamblingAbyss: {
    name: "午时已到",
    description: "弃掉所有普通手牌，每弃掉一张便获得一张「命运已做出了选择」，本牌也计入其中。",
    tags: ["手牌", "赌博"],
    cost: 0,
    target: "instant",
    weight: 4
  },
  gambleLife: {
    name: "命运已做出了选择",
    description: "产生意想不到的效果。持有此牌时，只能使用「命运已做出了选择」。",
    tags: ["赌博"],
    cost: 0,
    target: "instant",
    weight: 0,
    generatedOnly: true
  },
  flashBomb: {
    name: "脉冲炸弹",
    description: "揭示 N 格范围内的所有房间，N 为当前普通手牌数，随后弃掉所有普通手牌。",
    tags: ["揭示", "手牌"],
    cost: 1,
    target: "instant",
    weight: 4
  },
  chargedLeap: {
    name: "火箭跳跃",
    description: "移动到距离不大于 N 的任意房间。N 为充能数，初始为 0；持有时每使用一次「回城读条」充能 +1，查房时重置。",
    tags: ["移动"],
    cost: 1,
    target: "chargeRangeAny",
    weight: 4
  },
  dragonDrill: {
    name: "势不可挡",
    description: "揭示监狱中心，并随机选择一条至多两段的直线路径，揭示并打通路径上的所有房间。",
    tags: ["揭示", "改造", "定位"],
    cost: 5,
    target: "instant",
    weight: 2
  },
  reforger: {
    name: "活体锻炉",
    description: "随机重新组合一个邻接房间的内部通路。每张牌可使用 3 次。",
    tags: ["改造", "赌博"],
    cost: 0,
    target: "adjacentAny",
    weight: 6,
    uses: 3
  },
  cardboardBox: {
    name: "光学迷彩",
    description: "普通手牌上限变为 2，并永久获得【马甲】状态。【马甲】状态下查房不会被逮捕；进入监牢房时失去该状态。",
    tags: ["避险"],
    cost: 3,
    target: "instant",
    weight: 2
  },
  buildJail: {
    name: "冰墙",
    description: "选择一个具有至少 4 面通路的已揭示房间，连接其所有通路并将其改造成监牢房。",
    tags: ["改造", "避险"],
    cost: 2,
    target: "revealedFourOpen",
    weight: 5
  },
  lastingCompass: {
    name: "鹰眼",
    description: "获得【指南针】状态，实时指示希望的出口。查房被逮捕时失去；失去后希望的出口停留在最后方向。",
    tags: ["定位"],
    cost: 1,
    target: "instant",
    weight: 2
  },
  antiGravity: {
    name: "引力乱流",
    description: "获得【反重力】状态。非免费移动牌变为免费，免费移动牌变为 1 回合；使用 2 张非移动牌后移除。",
    tags: ["移动", "时间"],
    cost: 1,
    target: "instant",
    weight: 4
  },
  photonArchitect: {
    name: "秩序之光",
    description: "获得【光子建筑师】状态。改造牌费用减少 1 回合，且每使用一张改造牌便随机获得一张改造牌；被查房逮捕时移除。",
    tags: ["改造", "手牌", "时间"],
    cost: 1,
    target: "instant",
    weight: 2
  },
  cheatTime: {
    name: "穿梭未来",
    description: "下一张打出的普通手牌所消耗的回合数减少 1。",
    tags: ["时间"],
    cost: 0,
    target: "instant",
    weight: 6
  },
  wisdomEye: {
    name: "红外侦测",
    description: "获得【智瞳】状态。每次移动后，揭示 2 格内所有包含死路通路的房间；累计揭示 10 个房间后移除。",
    tags: ["揭示"],
    cost: 2,
    target: "instant",
    weight: 3
  }
};

const CARD_NAME_METADATA = {
  chisel: { source: "《守望先锋》中半藏用于暴露区域内敌人的“侦测箭”" },
  conjure: { source: "《英雄联盟》中卡牌大师的语音“幸运女神在微笑”" },
  insideOutside: { source: "《英雄联盟》中卡牌大师用于全图侦察与传送的终极技能“命运”" },
  hack: { source: "《守望先锋》中黑影以黑客能力瘫痪目标的核心玩法" },
  excavate: { source: "《守望先锋》中秩序之光用于连接并攻击目标的“光子投射器”" },
  homeNavigation: { source: "《守望先锋》中布丽吉塔召集队友推进的终极技能“集结号令”" },
  directedTeleport: { source: "《英雄联盟》中瑞兹进行群体传送的终极技能“曲境折跃”" },
  boldLeap: { source: "《守望先锋》中温斯顿跨越地形的“喷射背包”" },
  sprint: { source: "《守望先锋》中士兵：76持续高速移动的“动力冲刺”" },
  cloak: { source: "《守望先锋》中死神免疫伤害并穿行的“幽灵形态”" },
  lightAll: { source: "《守望先锋》中士兵：76自动锁定视野内目标的“战术目镜”" },
  navigationScout: { source: "《英雄联盟》中奎因用于侦察周围区域的“猎鹰之灵”" },
  rest: { source: "《英雄联盟》中英雄原地引导回城的玩家俗称“回城读条”" },
  bigStride: { source: "《英雄联盟》召唤师技能“疾跑”" },
  emergencyEvade: { source: "《英雄联盟》旧版消耗品“先知药剂”" },
  oracleNetwork: { source: "《英雄联盟》中伊泽瑞尔的位移技能“奥术跃迁”" },
  displacementBeacon: { source: "《守望先锋》中秩序之光放置传送设施的玩法" },
  displacementTeleport: { source: "《守望先锋》中秩序之光传送设施完成部署后的提示" },
  hiddenPocket: { source: "《我的世界》中用于合成物品的基础方块“工作台”" },
  creativeMode: { source: "《我的世界》中允许自由建造和飞行的“创造模式”" },
  neverEmpty: { source: "《英雄联盟》旧版天赋“探云手”" },
  clearGoal: { source: "《英雄联盟》旧版召唤师技能“洞察”" },
  perseverance: { source: "《炉石传说》中围绕抽牌与开局节奏的卡牌玩法" },
  loadedDice: { source: "《炉石传说》酒馆战棋中能影响随机结果的“掷骰”主题玩法" },
  cardMaster: { source: "《英雄联盟》中卡牌大师崔斯特的选牌主题" },
  wallSpoon: { source: "《守望先锋》中莱因哈特用于破阵的“火箭重锤”" },
  dashScout: { source: "《英雄联盟》中伊泽瑞尔贯穿地图的终极技能“精准弹幕”" },
  spinScout: { source: "《英雄联盟》中盖伦持续旋转攻击的技能“审判”" },
  jumpJoker: { source: "《守望先锋》中狂鼠可用于连续弹跳位移的“震荡地雷”" },
  undergroundNetwork: { source: "《英雄联盟》中塔姆跨越远距离的旧版终极技能“深渊潜航”" },
  vipPassage: { source: "《英雄联盟》中加里奥远距离支援友军的终极技能“英雄登场”" },
  hiddenTunnel: { source: "《英雄联盟》获胜时的系统播报“敌方水晶已被摧毁”" },
  wonderJourney: { source: "《英雄联盟》中巴德建立穿墙通道的技能“神奇旅程”" },
  artificialSun: { source: "《英雄联盟》中蕾欧娜照亮并控制区域的终极技能“日炎耀斑”" },
  inversion: { source: "《英雄联盟》中厄加特旧版交换位置的终极技能“超动力定位转换器”" },
  reassemble: { source: "《守望先锋》中秩序之光关于秩序、构造与分解的角色主题" },
  notDeadEnd: { source: "《守望先锋》中末日铁拳突破阻挡的“火箭重拳”" },
  vacuum: { source: "《守望先锋》早期版本用于获得外观物品的“战利品箱”" },
  goodBehavior: { source: "《英雄联盟》中基兰改变死亡时序的终极技能“时光倒流”" },
  surrender: { source: "《英雄联盟》对局中的“发起投降”功能" },
  backpackExpansion: { source: "《英雄联盟》玩家关于突破六格装备栏的“第七件装备”梗" },
  desperateSprint: { source: "《英雄联盟》中奥拉夫舍弃防守全力冲锋的终极技能“诸神黄昏”" },
  starMap: { source: "《英雄联盟》地图上的战争迷雾机制" },
  searchTechnique: { source: "《英雄联盟》旧版符文与天赋体系中的“赏金猎人”" },
  disguiseQueen: { source: "《英雄联盟》中妮蔻伪装成友军的被动技能“天生幻魅”" },
  balanceThis: { source: "《英雄联盟》中卡牌大师不断洗牌并选定卡牌的玩法" },
  gamblingAbyss: { source: "《守望先锋》中卡西迪终极技能的经典台词“午时已到”" },
  gambleLife: { source: "《英雄联盟》中卡牌大师关于命运与选择的角色台词" },
  flashBomb: { source: "《守望先锋》中猎空投掷并延时爆炸的终极技能“脉冲炸弹”" },
  chargedLeap: { source: "《英雄联盟》中崔丝塔娜的位移技能“火箭跳跃”" },
  dragonDrill: { source: "《英雄联盟》中赛恩沿直线冲破阻挡的终极技能“势不可挡”" },
  reforger: { source: "《英雄联盟》中奥恩打造与升级装备的被动技能“活体锻炉”" },
  cardboardBox: { source: "《守望先锋》中黑影长时间潜入敌后的光学隐形主题" },
  buildJail: { source: "《守望先锋》中美阻断道路并制造掩体的技能“冰墙”" },
  lastingCompass: { source: "《守望先锋》中半藏以“鹰眼”观察战场的角色意象" },
  antiGravity: { source: "《守望先锋》中西格玛令目标升空的终极技能“引力乱流”" },
  photonArchitect: { source: "《守望先锋》中以光子科技构筑战场的英雄“秩序之光”" },
  cheatTime: { source: "《英雄联盟》中基兰减少技能冷却的旧版技能“穿梭未来”" },
  wisdomEye: { source: "《守望先锋》中黑百合揭示敌方位置的终极技能“红外侦测”" }
};

for (const [cardId, metadata] of Object.entries(CARD_NAME_METADATA)) {
  CARD_DEFINITIONS[cardId].nameSource = metadata.source;
}

const CARD_PRIMARY_TAGS = {
  chisel: "揭示",
  conjure: "手牌",
  insideOutside: "定位",
  hack: "改造",
  excavate: "改造",
  homeNavigation: "揭示",
  directedTeleport: "移动",
  boldLeap: "移动",
  sprint: "移动",
  cloak: "避险",
  lightAll: "揭示",
  navigationScout: "揭示",
  rest: "固有",
  bigStride: "固有",
  emergencyEvade: "固有",
  oracleNetwork: "固有",
  displacementBeacon: "固有",
  displacementTeleport: "固有",
  hiddenPocket: "固有",
  creativeMode: "固有",
  neverEmpty: "固有",
  clearGoal: "固有",
  perseverance: "固有",
  loadedDice: "固有",
  cardMaster: "固有",
  wallSpoon: "移动",
  dashScout: "揭示",
  spinScout: "揭示",
  jumpJoker: "移动",
  undergroundNetwork: "移动",
  vipPassage: "移动",
  hiddenTunnel: "越狱",
  wonderJourney: "移动",
  artificialSun: "揭示",
  inversion: "移动",
  reassemble: "改造",
  notDeadEnd: "移动",
  vacuum: "手牌",
  goodBehavior: "时间",
  surrender: "时间",
  backpackExpansion: "手牌",
  desperateSprint: "移动",
  starMap: "揭示",
  searchTechnique: "手牌",
  disguiseQueen: "手牌",
  balanceThis: "手牌",
  gamblingAbyss: "手牌",
  gambleLife: "赌博",
  flashBomb: "揭示",
  chargedLeap: "移动",
  dragonDrill: "揭示",
  reforger: "改造",
  cardboardBox: "避险",
  buildJail: "改造",
  lastingCompass: "定位",
  antiGravity: "移动",
  photonArchitect: "改造",
  cheatTime: "时间",
  wisdomEye: "揭示"
};

for (const [cardId, card] of Object.entries(CARD_DEFINITIONS)) {
  card.primaryTag = CARD_PRIMARY_TAGS[cardId];
  if (card.innate && !card.tags.includes("固有")) {
    card.tags.push("固有");
  }
  card.tags = [
    card.primaryTag,
    ...card.tags.filter((tag) => tag !== card.primaryTag)
  ];
  if (card.innate || card.innateDerived || cardId === "gambleLife" || cardId === "hiddenTunnel") {
    card.rarity = "传奇";
  } else if (card.weight <= 2) {
    card.rarity = "传奇";
  } else if (card.weight <= 5) {
    card.rarity = "稀有";
  } else {
    card.rarity = "常见";
  }
}

export const BASE_ROOM_CARD_CHANCE = 0.5;
export const MAX_NIMBLE_HANDS_LAYERS = 3;

export function advanceBigStrideCharge(ready, progress) {
  if (ready) return { ready: true, progress: 0 };
  const nextProgress = Math.min(BIG_STRIDE_CHARGE, progress + 1);
  return nextProgress === BIG_STRIDE_CHARGE
    ? { ready: true, progress: 0 }
    : { ready: false, progress: nextProgress };
}

export function resolveCaughtHand(hand, innateCardId, random = Math.random) {
  return { hand: [], retainedCount: 0 };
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

export const FAVORABLE_GAMBLE_LIFE_OUTCOMES = [
  "fillHand",
  "addDay",
  "turnOne",
  "gainJourney",
  "revealNearby",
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

export function drawCardByTag(tag, random = Math.random) {
  const entries = randomCardEntries().filter(([, card]) => card.tags.includes(tag));
  return entries.length ? weightedCard(entries, random) : null;
}

export function effectiveCardCost(
  card,
  {
    antiGravity = false,
    photonArchitect = false,
    ordinaryHandDiscount = 0,
    isOrdinaryHand = false
  } = {}
) {
  let cost = card.cost;
  if (antiGravity && card.tags.includes("移动")) {
    cost = cost === 0 ? 1 : 0;
  }
  if (photonArchitect && card.tags.includes("改造")) {
    cost = Math.max(0, cost - 1);
  }
  if (isOrdinaryHand && ordinaryHandDiscount > 0) {
    cost = Math.max(0, cost - ordinaryHandDiscount);
  }
  return cost;
}

export function roomCardFindChance(nimbleHandsLayers = 0) {
  const layers = Math.min(
    MAX_NIMBLE_HANDS_LAYERS,
    Math.max(0, Math.floor(nimbleHandsLayers))
  );
  return BASE_ROOM_CARD_CHANCE + layers * 0.15;
}

export function gambleLifeOutcome(random = Math.random, favorableOnly = false) {
  const roll = random();
  if (favorableOnly) {
    if (roll >= 0.95) return "gainHiddenTunnel";
    const commonOutcomes = FAVORABLE_GAMBLE_LIFE_OUTCOMES.slice(0, -1);
    const commonChance = 0.95 / commonOutcomes.length;
    const commonIndex = Math.floor(roll / commonChance);
    return commonOutcomes[commonIndex] ?? "gainHiddenTunnel";
  }
  const commonOutcomes = GAMBLE_LIFE_OUTCOMES.slice(0, -1);
  const commonChance = 0.99 / commonOutcomes.length;
  const commonIndex = Math.floor(roll / commonChance);
  return commonOutcomes[commonIndex] ?? "gainHiddenTunnel";
}
