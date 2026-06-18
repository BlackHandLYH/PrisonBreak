import {
  createHash
} from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  writeFileSync,
  writeSync
} from "node:fs";
import { dirname, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import {
  CARD_DEFINITIONS,
  SETUP_INNATE_CARD_IDS
} from "./cards.js";
import {
  createBoardTemplates,
  mixSeed,
  simulateGame
} from "./simulation-core.js";
import { generateBalanceReport } from "./balance-report.js";

function parseArguments(argv) {
  const options = {
    games: 100000,
    boards: 16,
    seed: 20260615,
    sideLength: 50,
    jailRatio: 0.1,
    output: "balance-report.html",
    summary: "balance-summary.json",
    details: "balance-games.ndjson",
    traceSamples: 24,
    progressEvery: 5000
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const next = argv[index + 1];
    if (argument === "--games") options.games = Number(next), index += 1;
    else if (argument === "--boards") options.boards = Number(next), index += 1;
    else if (argument === "--seed") options.seed = Number(next), index += 1;
    else if (argument === "--side") options.sideLength = Number(next), index += 1;
    else if (argument === "--jail-ratio") options.jailRatio = Number(next), index += 1;
    else if (argument === "--output") options.output = next, index += 1;
    else if (argument === "--summary") options.summary = next, index += 1;
    else if (argument === "--details") options.details = next, index += 1;
    else if (argument === "--trace-samples") options.traceSamples = Number(next), index += 1;
    else if (argument === "--progress-every") options.progressEvery = Number(next), index += 1;
    else if (argument === "--no-details") options.details = null;
    else if (argument === "--help") options.help = true;
  }
  return options;
}

function printHelp() {
  console.log(`用法：node balance-sim.js [选项]

--games N            模拟局数，默认 100000
--boards N           预生成棋盘模板数，默认 16
--seed N             随机种子，默认 20260615
--side N             棋盘边长，默认 50
--jail-ratio N       监牢比例，默认 0.1
--output FILE        HTML 报告，默认 balance-report.html
--summary FILE       JSON 汇总，默认 balance-summary.json
--details FILE       逐局 NDJSON，默认 balance-games.ndjson
--no-details         不输出逐局摘要
--trace-samples N    HTML 内行动轨迹样本数，默认 24
--progress-every N   进度输出间隔，默认 5000`);
}

function emptyInnateMetric() {
  return {
    games: 0,
    wins: 0,
    winDaySum: 0,
    captures: 0,
    cardsLostToCapture: 0,
    roomsEntered: 0
  };
}

function emptyCardMetric() {
  return {
    acquired: 0,
    acquiredStart: 0,
    acquiredRoom: 0,
    acquiredGenerated: 0,
    gamesAcquired: 0,
    used: 0,
    gamesUsed: 0,
    winsWhenUsed: 0,
    winDaySumWhenUsed: 0
  };
}

function emptyCrossMetric() {
  return {
    used: 0,
    gamesUsed: 0,
    winsWhenUsed: 0,
    winDaySumWhenUsed: 0
  };
}

function createSummary(options, rulesHash) {
  const ordinaryIds = Object.entries(CARD_DEFINITIONS)
    .filter(([, card]) => !card.innate)
    .map(([cardId]) => cardId);
  return {
    config: {
      games: options.games,
      boardTemplates: options.boards,
      seed: options.seed,
      sideLength: options.sideLength,
      jailRatio: options.jailRatio,
      rulesHash,
      detailsFile: options.details,
      strategy: "heuristic-v1",
      durationSeconds: 0
    },
    totalGames: 0,
    wins: 0,
    winDaySum: 0,
    innates: Object.fromEntries(SETUP_INNATE_CARD_IDS.map((id) => [id, emptyInnateMetric()])),
    cards: Object.fromEntries(ordinaryIds.map((id) => [id, emptyCardMetric()])),
    cross: Object.fromEntries(SETUP_INNATE_CARD_IDS.map((innateId) => [
      innateId,
      Object.fromEntries(ordinaryIds.map((cardId) => [cardId, emptyCrossMetric()]))
    ])),
    totals: {
      captures: 0,
      cardsLostToCapture: 0,
      roomsEntered: 0,
      roomsRevealed: 0,
      cardsAcquired: 0,
      cardsUsed: 0,
      searchAttempts: 0,
      searchSuccesses: 0,
      inspections: 0,
      regularMoves: 0,
      cardMoves: 0,
      daysExtended: 0,
      cardsDiscarded: 0
    },
    winMethods: {},
    lossReasons: {},
    winDays: {},
    gambleOutcomes: {},
    sampleGames: []
  };
}

function add(record, key, amount = 1) {
  record[key] = (record[key] ?? 0) + amount;
}

function aggregateGame(summary, game, traceLimit) {
  summary.totalGames += 1;
  if (game.won) {
    summary.wins += 1;
    summary.winDaySum += game.day;
    add(summary.winMethods, game.resultMethod);
    add(summary.winDays, String(game.day));
  } else {
    add(summary.lossReasons, game.resultMethod);
  }

  const innate = summary.innates[game.innateCardId];
  innate.games += 1;
  innate.captures += game.captures;
  innate.cardsLostToCapture += game.cardsLostToCapture;
  innate.roomsEntered += game.roomsEntered;
  if (game.won) {
    innate.wins += 1;
    innate.winDaySum += game.day;
  }

  const totalAcquired = Object.values(game.acquired).reduce((sum, value) => sum + value, 0);
  const totalUsed = Object.values(game.used).reduce((sum, value) => sum + value, 0);
  summary.totals.captures += game.captures;
  summary.totals.cardsLostToCapture += game.cardsLostToCapture;
  summary.totals.roomsEntered += game.roomsEntered;
  summary.totals.roomsRevealed += game.roomsRevealed;
  summary.totals.cardsAcquired += totalAcquired;
  summary.totals.cardsUsed += totalUsed;
  summary.totals.searchAttempts += game.searchAttempts;
  summary.totals.searchSuccesses += game.searchSuccesses;
  summary.totals.inspections += game.inspections;
  summary.totals.regularMoves += game.regularMoves;
  summary.totals.cardMoves += game.cardMoves;
  summary.totals.daysExtended += game.daysExtended;
  summary.totals.cardsDiscarded += game.cardsDiscarded;

  for (const [outcome, count] of Object.entries(game.gambleOutcomes)) {
    add(summary.gambleOutcomes, outcome, count);
  }

  for (const cardId of Object.keys(summary.cards)) {
    const acquired = game.acquired[cardId] ?? 0;
    const used = game.used[cardId] ?? 0;
    const metric = summary.cards[cardId];
    metric.acquired += acquired;
    metric.acquiredStart += game.acquiredBySource.start[cardId] ?? 0;
    metric.acquiredRoom += game.acquiredBySource.room[cardId] ?? 0;
    metric.acquiredGenerated += game.acquiredBySource.generated[cardId] ?? 0;
    metric.used += used;
    if (acquired > 0) metric.gamesAcquired += 1;
    if (used > 0) {
      metric.gamesUsed += 1;
      if (game.won) {
        metric.winsWhenUsed += 1;
        metric.winDaySumWhenUsed += game.day;
      }
      const cross = summary.cross[game.innateCardId][cardId];
      cross.used += used;
      cross.gamesUsed += 1;
      if (game.won) {
        cross.winsWhenUsed += 1;
        cross.winDaySumWhenUsed += game.day;
      }
    }
  }

  if (game.trace && summary.sampleGames.length < traceLimit) {
    summary.sampleGames.push({
      seed: game.seed,
      boardId: game.boardId,
      innateCardId: game.innateCardId,
      won: game.won,
      day: game.day,
      turn: game.turn,
      resultMethod: game.resultMethod,
      trace: game.trace
    });
  }
}

function compactGame(game) {
  return {
    seed: game.seed,
    boardId: game.boardId,
    innateCardId: game.innateCardId,
    finalInnateCardId: game.finalInnateCardId,
    won: game.won,
    resultMethod: game.resultMethod,
    day: game.day,
    turn: game.turn,
    maximumDays: game.maximumDays,
    captures: game.captures,
    cardsLostToCapture: game.cardsLostToCapture,
    roomsEntered: game.roomsEntered,
    roomsRevealed: game.roomsRevealed,
    searchAttempts: game.searchAttempts,
    searchSuccesses: game.searchSuccesses,
    acquired: game.acquired,
    used: game.used
  };
}

function rulesHash() {
  const hash = createHash("sha256");
  for (const file of ["cards.js", "engine.js", "game.js", "simulation-core.js"]) {
    hash.update(file);
    hash.update(readFileSync(resolve(file)));
  }
  return hash.digest("hex");
}

function ensureParent(file) {
  mkdirSync(dirname(resolve(file)), { recursive: true });
}

const options = parseArguments(process.argv.slice(2));
if (options.help) {
  printHelp();
  process.exit(0);
}
if (!Number.isInteger(options.games) || options.games <= 0) throw new Error("--games 必须是正整数");
if (!Number.isInteger(options.boards) || options.boards <= 0) throw new Error("--boards 必须是正整数");

const startedAt = performance.now();
console.log(`生成 ${options.boards} 张棋盘模板...`);
const templates = createBoardTemplates({
  count: options.boards,
  seed: options.seed,
  sideLength: options.sideLength,
  jailRatio: options.jailRatio
});
const summary = createSummary(options, rulesHash());

let detailsFd = null;
let detailBuffer = "";
if (options.details) {
  ensureParent(options.details);
  detailsFd = openSync(resolve(options.details), "w");
}

const tracesPerInnate = Math.max(1, Math.ceil(options.traceSamples / SETUP_INNATE_CARD_IDS.length));
const tracedByInnate = Object.fromEntries(SETUP_INNATE_CARD_IDS.map((id) => [id, 0]));

for (let index = 0; index < options.games; index += 1) {
  const innateCardId = SETUP_INNATE_CARD_IDS[index % SETUP_INNATE_CARD_IDS.length];
  const template = templates[mixSeed(options.seed, index) % templates.length];
  const seed = mixSeed(options.seed, index + 100003);
  const trace = tracedByInnate[innateCardId] < tracesPerInnate;
  if (trace) tracedByInnate[innateCardId] += 1;
  const game = simulateGame(template, { seed, innateCardId, trace });
  aggregateGame(summary, game, options.traceSamples);

  if (detailsFd !== null) {
    detailBuffer += `${JSON.stringify(compactGame(game))}\n`;
    if (detailBuffer.length >= 1024 * 1024) {
      writeSync(detailsFd, detailBuffer);
      detailBuffer = "";
    }
  }
  if (options.progressEvery > 0 && (index + 1) % options.progressEvery === 0) {
    const elapsed = (performance.now() - startedAt) / 1000;
    const rate = (index + 1) / Math.max(elapsed, 0.001);
    console.log(
      `${(index + 1).toLocaleString()} / ${options.games.toLocaleString()}`
      + ` · ${rate.toFixed(0)} 局/秒 · 当前胜率 ${(summary.wins / summary.totalGames * 100).toFixed(2)}%`
    );
  }
}

if (detailsFd !== null) {
  if (detailBuffer) writeSync(detailsFd, detailBuffer);
  closeSync(detailsFd);
}

summary.config.durationSeconds = (performance.now() - startedAt) / 1000;
ensureParent(options.summary);
ensureParent(options.output);
writeFileSync(resolve(options.summary), JSON.stringify(summary, null, 2), "utf8");
writeFileSync(resolve(options.output), generateBalanceReport(summary), "utf8");

console.log(`完成 ${summary.totalGames.toLocaleString()} 局，胜率 ${(summary.wins / summary.totalGames * 100).toFixed(2)}%。`);
console.log(`HTML：${resolve(options.output)}`);
console.log(`汇总：${resolve(options.summary)}`);
if (options.details) console.log(`逐局：${resolve(options.details)}`);

