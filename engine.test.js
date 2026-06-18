import test from "node:test";
import assert from "node:assert/strict";
import {
  SIDES,
  DIRECTIONS,
  createBoard,
  chooseStartingJail,
  cellKey,
  neighborOf,
  groupForSide,
  patternLabel,
  hasDeadEndPassage,
  isNonCrossingPattern,
  edgeDistance,
  computeVisibility,
  traverse,
  outsideExitSides,
  directionTowardCell,
  arrivalSidesFromSource,
  nearestEdgeSides,
  nearestJail,
  cellsBetweenDistanceTwo,
  isCellInDirection,
  findShortestPath,
  findSmallestCycleInDirection,
  makeRoomFullyOpen,
  isolateRoomPassages,
  randomizeRoomPassages,
  convertRoomToJail,
  twoSegmentStraightRoutes,
  digRoute,
  advanceClock,
  resolveInspection
} from "./engine.js";

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function reachableRoomKeys(board, startCell) {
  const queue = [[cellKey(startCell.q, startCell.r), 0]];
  const visitedStates = new Set([`${queue[0][0]}|0`]);
  const rooms = new Set([queue[0][0]]);
  let reachesOutside = false;

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const [key, groupIndex] = queue[cursor];
    const cell = board.cells.get(key);
    for (const side of cell.groups[groupIndex]) {
      const neighbor = neighborOf(cell, side);
      const neighborKey = cellKey(neighbor.q, neighbor.r);
      const target = board.cells.get(neighborKey);
      if (!target) {
        reachesOutside = true;
        continue;
      }
      const targetGroup = groupForSide(target, DIRECTIONS[side].opposite);
      if (targetGroup === -1) continue;
      const stateKey = `${neighborKey}|${targetGroup}`;
      if (visitedStates.has(stateKey)) continue;
      visitedStates.add(stateKey);
      rooms.add(neighborKey);
      queue.push([neighborKey, targetGroup]);
    }
  }
  return { rooms, reachesOutside };
}

test("board side is clamped to 50 and uses the hex cell formula", () => {
  const board = createBoard(20, 0.1, seededRandom(1));
  assert.equal(board.sideLength, 50);
  assert.equal(board.radius, 49);
  assert.equal(board.cells.size, 1 + 3 * 49 * 50);
});

test("jail ratio, starting position, and initial room state follow the new rules", () => {
  const board = createBoard(50, 0.1, seededRandom(2));
  assert.equal(board.jailKeys.length, Math.round(board.cells.size * 0.1));

  for (const key of board.jailKeys) {
    const jail = board.cells.get(key);
    assert.equal(jail.roomType, "jail");
    assert.equal(jail.groups.length, 1);
    assert.ok(jail.groups[0].length >= 4);
    assert.equal(new Set(jail.groups[0]).size, jail.groups[0].length);
  }
  assert.ok(board.jailKeys.some((key) => patternLabel(board.cells.get(key).groups) !== "ABCDEF"));

  const start = chooseStartingJail(board, 15, seededRandom(3));
  assert.ok(edgeDistance(board, start) >= 15);
  assert.equal(start.revealed, false);
  assert.equal(start.entered, false);
  assert.equal(start.cardCollected, false);
  assert.equal(start.cardAvailable, false);
});

test("all interior doors are reciprocal and all room patterns are non-crossing", () => {
  const board = createBoard(50, 0.12, seededRandom(4));
  for (const cell of board.cells.values()) {
    assert.equal(isNonCrossingPattern(cell.groups), true, patternLabel(cell.groups));
    for (const side of cell.groups.flat()) {
      const neighbor = neighborOf(cell, side);
      const target = board.cells.get(cellKey(neighbor.q, neighbor.r));
      if (!target) continue;
      assert.notEqual(
        groupForSide(target, DIRECTIONS[side].opposite),
        -1,
        `${cellKey(cell.q, cell.r)} ${side}`
      );
    }
  }
});

test("passage room categories follow the intended broad distribution", () => {
  const board = createBoard(50, 0.1, seededRandom(5));
  const categories = { full: 0, deadEnd: 0, single: 0, independent: 0, branch: 0 };
  let passageCount = 0;

  for (const cell of board.cells.values()) {
    if (cell.roomType !== "passage") continue;
    passageCount += 1;
    const openCount = new Set(cell.groups.flat()).size;
    if (patternLabel(cell.groups) === "ABCDEF") categories.full += 1;
    else if (cell.groups.length === 1 && openCount === 1) categories.deadEnd += 1;
    else if (cell.groups.length === 1 && openCount === 2) categories.single += 1;
    else if (cell.groups.length > 1) categories.independent += 1;
    else if (cell.groups.some((group) => group.length >= 3)) categories.branch += 1;
  }

  assert.ok(categories.full / passageCount < 0.03);
  assert.ok(categories.deadEnd / passageCount > 0.03 && categories.deadEnd / passageCount < 0.18);
  assert.ok(categories.single / passageCount > 0.12 && categories.single / passageCount < 0.35);
  assert.ok(categories.independent / passageCount > 0.2);
  assert.ok(categories.branch / passageCount > 0.2);
});

test("the connected backbone reaches every room and at least one outside exit", () => {
  const board = createBoard(50, 0.1, seededRandom(6));
  const start = chooseStartingJail(board, 15, seededRandom(7));
  const reachable = reachableRoomKeys(board, start);
  assert.equal(reachable.rooms.size, board.cells.size);
  assert.equal(reachable.reachesOutside, true);
});

test("local visibility uses full, 60%, and 30% opacity through radius four", () => {
  const board = createBoard(50, 0.1, seededRandom(8));
  const start = chooseStartingJail(board, 15, seededRandom(9));
  const key = cellKey(start.q, start.r);
  const visibility = computeVisibility(board, new Set([key]), key);
  const counts = { 1: 0, 0.6: 0, 0.3: 0 };
  for (const opacity of visibility.values()) counts[opacity] += 1;

  assert.equal(visibility.size, 61);
  assert.equal(counts[1], 19);
  assert.equal(counts[0.6], 18);
  assert.equal(counts[0.3], 24);
});

test("clear goal extends visibility by one cell only toward the hope exit", () => {
  const board = createBoard(50, 0.1, seededRandom(19));
  const origin = board.cells.get(cellKey(0, 0));
  const key = cellKey(origin.q, origin.r);
  const visibility = computeVisibility(board, new Set([key]), key, new Set(), "C");

  assert.equal(visibility.get(cellKey(5, 0)), 0.3);
  assert.equal(visibility.has(cellKey(-5, 0)), false);
});

test("normal traversal respects the current internal channel", () => {
  const board = createBoard(50, 0.1, seededRandom(10));
  const start = chooseStartingJail(board, 15, seededRandom(11));
  const validSide = start.groups[0].find((side) => {
    const next = neighborOf(start, side);
    return board.cells.has(cellKey(next.q, next.r));
  });
  const result = traverse(board, start, new Set(SIDES), validSide);
  assert.ok(result && !result.escaped);
  assert.ok(result.accessibleSides.has(DIRECTIONS[validSide].opposite));
  assert.equal(traverse(board, start, new Set(), validSide), null);
});

test("dead-end passage detection recognizes isolated single-side branches", () => {
  assert.equal(hasDeadEndPassage({ groups: [["A"], ["B", "D", "F"]] }), true);
  assert.equal(hasDeadEndPassage({ groups: [["A", "B"], ["D", "F"]] }), false);
  assert.equal(hasDeadEndPassage({ groups: [["A", "B", "C", "D"]] }), false);
});

test("outside exit directions only include accessible passages leaving the board", () => {
  const cell = {
    q: 0,
    r: 0,
    groups: [["A", "B"], ["C"]]
  };
  const board = { cells: new Map([[cellKey(0, 0), cell]]) };

  assert.deepEqual(outsideExitSides(board, cell, new Set(["A", "C"])), ["A", "C"]);
  assert.deepEqual(outsideExitSides(board, cell, new Set(["B"])), ["B"]);
  assert.deepEqual(outsideExitSides(board, cell, new Set()), []);
});

test("card movement enters the target branch facing the source room", () => {
  const target = {
    q: 0,
    r: 0,
    groups: [["B"], ["C", "F"], ["E"]]
  };
  const sourceFromB = { q: 2, r: -2 };

  assert.equal(directionTowardCell(target, sourceFromB), "B");
  assert.deepEqual(arrivalSidesFromSource(target, sourceFromB), ["B"]);
  assert.deepEqual(
    arrivalSidesFromSource(target, neighborOf(target, "A"), () => 0.5),
    ["C", "F"]
  );
});

test("nearest edge hint always selects a direction that reduces edge distance", () => {
  const board = createBoard(50, 0.1, seededRandom(12));
  const start = chooseStartingJail(board, 15, seededRandom(13));
  const currentDistance = edgeDistance(board, start);
  const sides = nearestEdgeSides(board, start);
  assert.ok(sides.length >= 1);
  for (const side of sides) {
    const next = neighborOf(start, side);
    assert.ok(edgeDistance(board, next) < currentDistance);
  }
});

test("shortest path follows room channels and can reach remote rooms", () => {
  const board = createBoard(50, 0.1, seededRandom(14));
  const start = chooseStartingJail(board, 15, seededRandom(15));
  const target = board.cells.get(board.jailKeys.find((key) => key !== cellKey(start.q, start.r)));
  const path = findShortestPath(board, start, new Set(SIDES), target);
  assert.ok(path);
  assert.equal(path[0], cellKey(start.q, start.r));
  assert.equal(path.at(-1), cellKey(target.q, target.r));
});

test("full-room hacking preserves reciprocal doors", () => {
  const board = createBoard(50, 0.1, seededRandom(16));
  const target = [...board.cells.values()].find((cell) =>
    cell.roomType === "passage" && edgeDistance(board, cell) > 0
  );
  makeRoomFullyOpen(board, target);
  assert.equal(patternLabel(target.groups), "ABCDEF");
  for (const side of SIDES) {
    const neighbor = neighborOf(target, side);
    const cell = board.cells.get(cellKey(neighbor.q, neighbor.r));
    assert.notEqual(groupForSide(cell, DIRECTIONS[side].opposite), -1);
  }
});

test("isolating a room preserves every reciprocal door while separating its passages", () => {
  const board = createBoard(50, 0.1, seededRandom(17));
  const target = board.cells.get(board.jailKeys.find((key) => {
    const cell = board.cells.get(key);
    return edgeDistance(board, cell) > 0;
  }));
  const targetKey = cellKey(target.q, target.r);
  const originalSides = [...target.groups[0]];
  isolateRoomPassages(board, target);

  assert.deepEqual(target.groups, originalSides.map((side) => [side]));
  assert.equal(target.roomType, "passage");
  assert.equal(board.jailKeys.includes(targetKey), false);
  for (const side of originalSides) {
    const neighbor = neighborOf(target, side);
    const cell = board.cells.get(cellKey(neighbor.q, neighbor.r));
    assert.notEqual(groupForSide(cell, DIRECTIONS[side].opposite), -1);
  }
});

test("isolating grouped passages keeps their entrances and splits every side", () => {
  const cell = {
    q: 0,
    r: 0,
    roomType: "passage",
    groups: [["A", "B", "C"], ["D", "F"]]
  };
  const board = { jailKeys: [], cells: new Map([[cellKey(0, 0), cell]]) };
  isolateRoomPassages(board, cell);
  assert.equal(patternLabel(cell.groups), "A/B/C/D/F");
});

test("reforging preserves every doorway and produces a non-crossing pattern", () => {
  const cell = {
    q: 0,
    r: 0,
    roomType: "passage",
    groups: [["A", "B", "D"], ["E", "F"]]
  };
  const originalSides = new Set(cell.groups.flat());
  randomizeRoomPassages(cell, seededRandom(22));
  assert.deepEqual(new Set(cell.groups.flat()), originalSides);
  assert.equal(isNonCrossingPattern(cell.groups), true);
});

test("building a jail joins all passages and registers the new jail", () => {
  const cell = {
    q: 0,
    r: 0,
    roomType: "passage",
    groups: [["A", "B"], ["D", "E"]]
  };
  const board = { jailKeys: [], cells: new Map([[cellKey(0, 0), cell]]) };
  convertRoomToJail(board, cell);
  assert.equal(cell.roomType, "jail");
  assert.equal(patternLabel(cell.groups), "ABDE");
  assert.deepEqual(board.jailKeys, ["0,0"]);
});

test("dragon drill routes use one straight line or one of two shortest bends", () => {
  const board = createBoard(50, 0.1, seededRandom(23));
  const center = board.cells.get(cellKey(0, 0));
  const angled = board.cells.get(cellKey(3, -1));
  const straight = board.cells.get(cellKey(0, 5));
  const angledRoutes = twoSegmentStraightRoutes(board, angled, center);
  const straightRoutes = twoSegmentStraightRoutes(board, straight, center);

  assert.equal(angledRoutes.length, 2);
  assert.ok(angledRoutes.every((route) => route.length === 4));
  assert.equal(straightRoutes.length, 1);
  assert.equal(straightRoutes[0].length, 6);

  digRoute(board, angledRoutes[0]);
  for (let index = 0; index < angledRoutes[0].length - 1; index += 1) {
    const from = board.cells.get(angledRoutes[0][index]);
    const to = board.cells.get(angledRoutes[0][index + 1]);
    const side = SIDES.find((candidate) => {
      const neighbor = neighborOf(from, candidate);
      return neighbor.q === to.q && neighbor.r === to.r;
    });
    assert.notEqual(groupForSide(from, side), -1);
    assert.notEqual(groupForSide(to, DIRECTIONS[side].opposite), -1);
    assert.equal(from.revealed, true);
    assert.equal(to.revealed, true);
  }
});

test("direction and distance-two helpers identify legal card targets", () => {
  const board = createBoard(50, 0.1, seededRandom(18));
  const origin = board.cells.get(cellKey(0, 0));
  const target = board.cells.get(cellKey(2, 0));
  assert.equal(isCellInDirection(origin, target, "C"), true);
  assert.equal(isCellInDirection(origin, target, "F"), false);
  assert.deepEqual(
    cellsBetweenDistanceTwo(board, origin, target).map((cell) => cellKey(cell.q, cell.r)),
    [cellKey(1, 0)]
  );
  assert.ok(nearestJail(board, origin));
});

test("directional cycle search returns the smallest loop through that exit", () => {
  const cells = new Map([
    ["0,0", { q: 0, r: 0, groups: [["B", "C"]] }],
    ["1,-1", { q: 1, r: -1, groups: [["D", "E"]] }],
    ["1,0", { q: 1, r: 0, groups: [["A", "F"]] }]
  ]);
  const board = { cells };
  assert.deepEqual(
    findSmallestCycleInDirection(board, cells.get("0,0"), new Set(["B", "C"]), "B"),
    ["0,0", "1,-1", "1,0"]
  );
  assert.equal(
    findSmallestCycleInDirection(board, cells.get("0,0"), new Set(["B", "C"]), "A"),
    null
  );
});

test("round costs stop at day boundaries and never spill into the next day", () => {
  assert.deepEqual(advanceClock(3, 8, 2), {
    day: 3, turn: 10, dayEnded: false, gameEnded: false
  });
  assert.deepEqual(advanceClock(3, 12, 2), {
    day: 4, turn: 1, dayEnded: true, gameEnded: false
  });
  assert.deepEqual(advanceClock(10, 12, 1), {
    day: 10, turn: 12, dayEnded: true, gameEnded: true
  });
  assert.deepEqual(advanceClock(5, 7, 0), {
    day: 5, turn: 7, dayEnded: false, gameEnded: false
  });
});

test("inspection is safe in jail, consumes cloak in passages, and otherwise catches the player", () => {
  assert.deepEqual(resolveInspection("jail", 2), {
    outcome: "safe", cloakCharges: 2
  });
  assert.deepEqual(resolveInspection("passage", 2), {
    outcome: "cloaked", cloakCharges: 1
  });
  assert.deepEqual(resolveInspection("passage", 0), {
    outcome: "caught", cloakCharges: 0
  });
});
