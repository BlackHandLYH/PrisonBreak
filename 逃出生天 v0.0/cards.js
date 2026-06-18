export const CARD_DEFINITIONS = {
  chisel: {
    name: "凿壁偷光",
    icon: "凿",
    description: "揭示一个相邻的未揭示房间。",
    cost: 0,
    target: "adjacentUnrevealed",
    deckCopies: 18,
    weight: 18
  },
  conjure: {
    name: "无中生有",
    icon: "生",
    description: "获得两张随机卡牌，不消耗普通牌库。",
    cost: 0,
    target: "instant",
    deckCopies: 5,
    weight: 5
  },
  insideOutside: {
    name: "里应外合",
    icon: "应",
    description: "提示距离监狱边缘最近的方向。",
    cost: 0,
    target: "instant",
    deckCopies: 8,
    weight: 8
  },
  hack: {
    name: "全能骇入",
    icon: "骇",
    description: "将任意已揭示通道房修改为 ABCDEF 全通房。",
    cost: 1,
    target: "revealedPassage",
    deckCopies: 4,
    weight: 4
  },
  excavate: {
    name: "挖掘通道",
    icon: "掘",
    description: "将一个已揭示房间中的多条独立通道互相连接。",
    cost: 0,
    target: "revealedMultiple",
    deckCopies: 10,
    weight: 10
  },
  homeNavigation: {
    name: "回家导航",
    icon: "家",
    description: "揭示距离当前位置最近的未揭示监牢房。",
    cost: 0,
    target: "instant",
    deckCopies: 8,
    weight: 8
  },
  directedTeleport: {
    name: "定向跃迁",
    icon: "定",
    description: "直接移动到任意一个已揭示房间。",
    cost: 2,
    target: "anyRevealed",
    deckCopies: 4,
    weight: 4
  },
  boldLeap: {
    name: "大胆跃迁",
    icon: "跃",
    description: "直接移动到距离不大于 4 的未揭示房间。",
    cost: 1,
    target: "nearbyUnrevealed",
    deckCopies: 6,
    weight: 6
  },
  sprint: {
    name: "全力冲刺",
    icon: "冲",
    description: "选定方向并持续前进，直到该方向不再有可用通路。",
    cost: 1,
    target: "direction",
    deckCopies: 10,
    weight: 10
  },
  cloak: {
    name: "隐身披肩",
    icon: "隐",
    description: "下一次在通道房遭遇查房时不会被逮捕。",
    cost: 2,
    target: "instant",
    deckCopies: 6,
    weight: 6
  },
  lightAll: {
    name: "都亮起来",
    icon: "亮",
    description: "揭示所有距离当前位置不大于 2 的房间。",
    cost: 1,
    target: "instant",
    deckCopies: 8,
    weight: 8
  },
  autoCruise: {
    name: "自动巡航",
    icon: "航",
    description: "选择距离不大于 4 的房间，揭示可达的最短通路；无路可达则免费。",
    cost: 2,
    target: "nearbyAny",
    deckCopies: 6,
    weight: 6
  }
};

function shuffle(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

export function createDeck(random = Math.random) {
  const cards = [];
  for (const [cardId, card] of Object.entries(CARD_DEFINITIONS)) {
    for (let copy = 0; copy < card.deckCopies; copy += 1) cards.push(cardId);
  }
  return shuffle(cards, random);
}

export function drawDeckCard(deck) {
  return deck.pop() ?? null;
}

export function drawUnlimitedCard(random = Math.random) {
  const entries = Object.entries(CARD_DEFINITIONS);
  const totalWeight = entries.reduce((total, [, card]) => total + card.weight, 0);
  let roll = random() * totalWeight;
  for (const [cardId, card] of entries) {
    roll -= card.weight;
    if (roll < 0) return cardId;
  }
  return entries.at(-1)[0];
}
