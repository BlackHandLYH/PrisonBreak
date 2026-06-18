export const SIDES = ["A", "B", "C", "D", "E", "F"];

export const DIRECTIONS = {
  A: { q: 0, r: -1, opposite: "D", label: "上" },
  B: { q: 1, r: -1, opposite: "E", label: "右上" },
  C: { q: 1, r: 0, opposite: "F", label: "右下" },
  D: { q: 0, r: 1, opposite: "A", label: "下" },
  E: { q: -1, r: 1, opposite: "B", label: "左下" },
  F: { q: -1, r: 0, opposite: "C", label: "左上" }
};

export function cellKey(q, r) {
  return `${q},${r}`;
}

export function hexDistance(a, b = { q: 0, r: 0 }) {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function neighborOf(cell, side) {
  const direction = DIRECTIONS[side];
  return { q: cell.q + direction.q, r: cell.r + direction.r };
}

export function normalizeGroups(groups) {
  return groups
    .map((group) => [...new Set(group)].sort((a, b) => SIDES.indexOf(a) - SIDES.indexOf(b)))
    .filter((group) => group.length > 0)
    .sort((a, b) => SIDES.indexOf(a[0]) - SIDES.indexOf(b[0]));
}

export function patternLabel(groups) {
  return normalizeGroups(groups).map((group) => group.join("")).join("/");
}

export function groupForSide(cell, side) {
  return cell.groups.findIndex((group) => group.includes(side));
}

export function allOpenSides(cell) {
  return [...new Set(cell.groups.flat())];
}

function groupsCross(firstGroup, secondGroup) {
  const first = firstGroup.map((side) => SIDES.indexOf(side));
  const second = secondGroup.map((side) => SIDES.indexOf(side));

  for (let a = 0; a < first.length; a += 1) {
    for (let b = a + 1; b < first.length; b += 1) {
      const firstStart = Math.min(first[a], first[b]);
      const firstEnd = Math.max(first[a], first[b]);
      for (let c = 0; c < second.length; c += 1) {
        for (let d = c + 1; d < second.length; d += 1) {
          const secondStart = Math.min(second[c], second[d]);
          const secondEnd = Math.max(second[c], second[d]);
          if (
            (firstStart < secondStart && secondStart < firstEnd && firstEnd < secondEnd) ||
            (secondStart < firstStart && firstStart < secondEnd && secondEnd < firstEnd)
          ) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

export function isNonCrossingPattern(groups) {
  const normalized = normalizeGroups(groups);
  for (let first = 0; first < normalized.length; first += 1) {
    for (let second = first + 1; second < normalized.length; second += 1) {
      if (groupsCross(normalized[first], normalized[second])) return false;
    }
  }
  return true;
}

function resolveCrossings(groups) {
  const resolved = normalizeGroups(groups);
  let changed = true;

  while (changed) {
    changed = false;
    for (let first = 0; first < resolved.length && !changed; first += 1) {
      for (let second = first + 1; second < resolved.length; second += 1) {
        if (!groupsCross(resolved[first], resolved[second])) continue;
        resolved[first] = [...new Set([...resolved[first], ...resolved[second]])];
        resolved.splice(second, 1);
        changed = true;
        break;
      }
    }
  }
  return normalizeGroups(resolved);
}

export function bridgeRoom(cell) {
  const sides = allOpenSides(cell);
  if (sides.length) cell.groups = [normalizeGroups([sides])[0]];
}

export function addSideToRoom(cell, side) {
  if (groupForSide(cell, side) !== -1) return false;
  cell.groups = resolveCrossings([...cell.groups, [side]]);
  return true;
}

export function makeRoomFullyOpen(board, cell) {
  cell.groups = [SIDES.slice()];
  for (const side of SIDES) {
    const neighbor = neighborOf(cell, side);
    const target = board.cells.get(cellKey(neighbor.q, neighbor.r));
    if (target) addSideToRoom(target, DIRECTIONS[side].opposite);
  }
}

function shuffled(values, random) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function addConnection(connections, backbone, from, side, isBackbone = false) {
  const target = neighborOf(from, side);
  const fromKey = cellKey(from.q, from.r);
  const targetKey = cellKey(target.q, target.r);
  connections.get(fromKey).add(side);
  connections.get(targetKey).add(DIRECTIONS[side].opposite);
  if (isBackbone) {
    backbone.get(fromKey).add(side);
    backbone.get(targetKey).add(DIRECTIONS[side].opposite);
  }
}

function partitionExtras(extraSides, random) {
  const extras = shuffled(extraSides, random);
  if (extras.length <= 1) return extras.map((side) => [side]);

  const groups = [];
  let index = 0;
  while (index < extras.length) {
    const remaining = extras.length - index;
    const shouldPair = remaining >= 2 && random() < 0.62;
    const shouldBranch = remaining >= 3 && random() < 0.2;
    const size = shouldBranch ? 3 : shouldPair ? 2 : 1;
    groups.push(extras.slice(index, index + size));
    index += size;
  }
  return groups;
}

function createPassageGroups(backboneSides, openSides, random) {
  const mainGroup = [...backboneSides];
  const extras = [...openSides].filter((side) => !backboneSides.has(side));
  const groups = [];
  if (mainGroup.length) groups.push(mainGroup);
  groups.push(...partitionExtras(extras, random));
  return resolveCrossings(groups);
}

export function edgeDistance(board, cell) {
  return board.radius - Math.max(Math.abs(cell.q), Math.abs(cell.r), Math.abs(cell.q + cell.r));
}

export function isBoundaryExit(board, cell, side) {
  const neighbor = neighborOf(cell, side);
  return !board.cells.has(cellKey(neighbor.q, neighbor.r));
}

function boundaryWalls(board) {
  const walls = [];
  for (const cell of board.cells.values()) {
    if (edgeDistance(board, cell) !== 0) continue;
    for (const side of SIDES) {
      if (isBoundaryExit(board, cell, side)) walls.push({ cell, side });
    }
  }
  return walls;
}

export function createBoard(sideLength = 50, jailRatio = 0.1, random = Math.random) {
  const normalizedSideLength = Math.max(50, Math.floor(sideLength));
  const normalizedJailRatio = Math.min(0.35, Math.max(0.01, jailRatio));
  const radius = normalizedSideLength - 1;
  const cells = new Map();
  const connections = new Map();
  const backbone = new Map();
  const externalOpen = new Map();

  for (let q = -radius; q <= radius; q += 1) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r += 1) {
      const key = cellKey(q, r);
      cells.set(key, {
        q,
        r,
        groups: [],
        roomType: "passage",
        revealed: false,
        entered: false,
        cardCollected: false
      });
      connections.set(key, new Set());
      backbone.set(key, new Set());
      externalOpen.set(key, new Set());
    }
  }

  const center = { q: 0, r: 0 };
  for (const cell of cells.values()) {
    const distance = hexDistance(cell, center);
    if (distance === 0) continue;
    const closerSides = SIDES.filter((side) => {
      const neighbor = neighborOf(cell, side);
      return cells.has(cellKey(neighbor.q, neighbor.r)) && hexDistance(neighbor, center) === distance - 1;
    });
    const side = closerSides[Math.floor(random() * closerSides.length)];
    addConnection(connections, backbone, cell, side, true);
  }

  for (const cell of cells.values()) {
    const fromKey = cellKey(cell.q, cell.r);
    for (const side of ["A", "B", "C"]) {
      const neighbor = neighborOf(cell, side);
      const targetKey = cellKey(neighbor.q, neighbor.r);
      if (!cells.has(targetKey) || fromKey > targetKey || connections.get(fromKey).has(side)) continue;
      if (random() < 0.28) addConnection(connections, backbone, cell, side, false);
    }
  }

  const allCells = shuffled([...cells.values()], random);
  const jailCount = Math.max(1, Math.round(cells.size * normalizedJailRatio));
  const jailKeys = [];
  for (let index = 0; index < jailCount; index += 1) {
    const jail = allCells[index];
    jail.roomType = "jail";
    jailKeys.push(cellKey(jail.q, jail.r));
    for (const side of SIDES) {
      const neighbor = neighborOf(jail, side);
      if (cells.has(cellKey(neighbor.q, neighbor.r))) {
        addConnection(connections, backbone, jail, side, true);
      } else {
        externalOpen.get(cellKey(jail.q, jail.r)).add(side);
      }
    }
  }

  const candidateExits = shuffled(
    boundaryWalls({ radius, cells }).filter(({ cell }) => cell.roomType === "passage"),
    random
  );
  const explicitExitCount = Math.min(candidateExits.length, Math.max(12, Math.round(normalizedSideLength * 0.35)));
  for (let index = 0; index < explicitExitCount; index += 1) {
    const { cell, side } = candidateExits[index];
    const key = cellKey(cell.q, cell.r);
    externalOpen.get(key).add(side);
    backbone.get(key).add(side);
  }

  for (const cell of cells.values()) {
    const key = cellKey(cell.q, cell.r);
    if (cell.roomType === "jail") {
      cell.groups = [SIDES.slice()];
      continue;
    }
    const openSides = new Set([...connections.get(key), ...externalOpen.get(key)]);
    cell.groups = createPassageGroups(backbone.get(key), openSides, random);
  }

  return {
    sideLength: normalizedSideLength,
    radius,
    jailRatio: normalizedJailRatio,
    cells,
    jailKeys
  };
}

export function chooseStartingJail(board, minimumEdgeDistance = 15, random = Math.random) {
  const candidates = board.jailKeys
    .map((key) => board.cells.get(key))
    .filter((cell) => edgeDistance(board, cell) >= minimumEdgeDistance);
  const pool = candidates.length ? candidates : board.jailKeys.map((key) => board.cells.get(key));
  return pool[Math.floor(random() * pool.length)];
}

export function chooseRandomJail(board, random = Math.random, excludeKey = null) {
  const pool = excludeKey && board.jailKeys.length > 1
    ? board.jailKeys.filter((key) => key !== excludeKey)
    : board.jailKeys;
  return board.cells.get(pool[Math.floor(random() * pool.length)]);
}

export function availableSidesAfterEntry(cell, entrySide) {
  const index = groupForSide(cell, entrySide);
  return index === -1 ? [] : [...cell.groups[index]];
}

export function traverse(board, cell, accessibleSides, side) {
  if (!accessibleSides.has(side) || groupForSide(cell, side) === -1) return null;
  const neighbor = neighborOf(cell, side);
  const target = board.cells.get(cellKey(neighbor.q, neighbor.r));
  if (!target) return { escaped: true, side };
  const entrySide = DIRECTIONS[side].opposite;
  const targetGroup = groupForSide(target, entrySide);
  if (targetGroup === -1) return null;
  return {
    escaped: false,
    target,
    entrySide,
    accessibleSides: new Set(target.groups[targetGroup])
  };
}

export function nearestEdgeSides(board, cell) {
  let minimum = Infinity;
  const sides = [];
  for (const side of SIDES) {
    const neighbor = neighborOf(cell, side);
    const distance = board.cells.has(cellKey(neighbor.q, neighbor.r))
      ? edgeDistance(board, neighbor)
      : -1;
    if (distance < minimum) {
      minimum = distance;
      sides.length = 0;
      sides.push(side);
    } else if (distance === minimum) {
      sides.push(side);
    }
  }
  return sides;
}

export function nearestUnrevealedJail(board, fromCell) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const key of board.jailKeys) {
    const cell = board.cells.get(key);
    if (cell.revealed) continue;
    const distance = hexDistance(fromCell, cell);
    if (distance < nearestDistance) {
      nearest = cell;
      nearestDistance = distance;
    }
  }
  return nearest;
}

export function cellsWithinDistance(board, origin, maximumDistance) {
  const result = [];
  for (let dq = -maximumDistance; dq <= maximumDistance; dq += 1) {
    const drMin = Math.max(-maximumDistance, -dq - maximumDistance);
    const drMax = Math.min(maximumDistance, -dq + maximumDistance);
    for (let dr = drMin; dr <= drMax; dr += 1) {
      const cell = board.cells.get(cellKey(origin.q + dq, origin.r + dr));
      if (cell) result.push(cell);
    }
  }
  return result;
}

export function computeVisibility(board, trailKeys, currentKey, pinnedKeys = new Set()) {
  const visibility = new Map();
  const anchors = new Set([...trailKeys, currentKey]);

  for (const key of anchors) {
    const anchor = board.cells.get(key);
    if (!anchor) continue;
    for (const cell of cellsWithinDistance(board, anchor, 4)) {
      const distance = hexDistance(anchor, cell);
      const opacity = distance <= 2 ? 1 : distance === 3 ? 0.6 : 0.3;
      const targetKey = cellKey(cell.q, cell.r);
      visibility.set(targetKey, Math.max(visibility.get(targetKey) ?? 0, opacity));
    }
  }
  for (const key of pinnedKeys) {
    if (board.cells.has(key)) visibility.set(key, 1);
  }
  return visibility;
}

function startingGroups(cell, accessibleSides) {
  const indices = new Set();
  for (const side of accessibleSides) {
    const index = groupForSide(cell, side);
    if (index !== -1) indices.add(index);
  }
  return [...indices];
}

export function findShortestPath(board, startCell, accessibleSides, targetCell) {
  const startKey = cellKey(startCell.q, startCell.r);
  const targetKey = cellKey(targetCell.q, targetCell.r);
  if (startKey === targetKey) return [startKey];

  const queue = [];
  const parent = new Map();
  const visited = new Set();
  for (const groupIndex of startingGroups(startCell, accessibleSides)) {
    const stateKey = `${startKey}|${groupIndex}`;
    queue.push([startKey, groupIndex]);
    visited.add(stateKey);
    parent.set(stateKey, null);
  }

  let destinationState = null;
  for (let cursor = 0; cursor < queue.length && !destinationState; cursor += 1) {
    const [key, groupIndex] = queue[cursor];
    const cell = board.cells.get(key);
    const group = cell.groups[groupIndex];
    for (const side of group) {
      const neighbor = neighborOf(cell, side);
      const neighborKey = cellKey(neighbor.q, neighbor.r);
      const target = board.cells.get(neighborKey);
      if (!target) continue;
      const targetGroup = groupForSide(target, DIRECTIONS[side].opposite);
      if (targetGroup === -1) continue;
      const targetState = `${neighborKey}|${targetGroup}`;
      if (visited.has(targetState)) continue;
      visited.add(targetState);
      parent.set(targetState, `${key}|${groupIndex}`);
      queue.push([neighborKey, targetGroup]);
      if (neighborKey === targetKey) {
        destinationState = targetState;
        break;
      }
    }
  }

  if (!destinationState) return null;
  const reversed = [];
  let stateKey = destinationState;
  while (stateKey) {
    const separator = stateKey.lastIndexOf("|");
    reversed.push(stateKey.slice(0, separator));
    stateKey = parent.get(stateKey);
  }
  return [...new Set(reversed.reverse())];
}

export function advanceClock(day, turn, cost, maximumDays = 10, roundsPerDay = 12) {
  if (cost <= 0) return { day, turn, dayEnded: false, gameEnded: false };
  if (turn + cost <= roundsPerDay) {
    return { day, turn: turn + cost, dayEnded: false, gameEnded: false };
  }
  if (day >= maximumDays) {
    return { day, turn: roundsPerDay, dayEnded: true, gameEnded: true };
  }
  return { day: day + 1, turn: 1, dayEnded: true, gameEnded: false };
}

export function resolveInspection(roomType, cloakCharges) {
  if (roomType === "jail") {
    return { outcome: "safe", cloakCharges };
  }
  if (cloakCharges > 0) {
    return { outcome: "cloaked", cloakCharges: cloakCharges - 1 };
  }
  return { outcome: "caught", cloakCharges: 0 };
}
