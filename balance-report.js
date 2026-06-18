import { CARD_DEFINITIONS, SETUP_INNATE_CARD_IDS } from "./cards.js";

function safeJson(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

function cardLabel(cardId) {
  return CARD_DEFINITIONS[cardId]?.name ?? cardId;
}

export function generateBalanceReport(summary) {
  const cardMeta = Object.fromEntries(
    Object.entries(CARD_DEFINITIONS).map(([cardId, card]) => [
      cardId,
      {
        id: cardId,
        name: cardLabel(cardId),
        description: card.description,
        cost: card.passive ? "被动" : card.cost === 0 ? "免费" : `${card.cost} 回合`,
        tags: card.tags,
        generatedOnly: Boolean(card.generatedOnly),
        uniqueRoomCard: Boolean(card.uniqueRoomCard)
      }
    ])
  );

  const embedded = safeJson({
    summary,
    cardMeta,
    innateIds: SETUP_INNATE_CARD_IDS
  });

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>逃出生天 · 批量模拟平衡报告</title>
  <style>
    :root {
      color-scheme: dark;
      --bg:#0d100c;--panel:#171c15;--panel2:#20261d;--line:#343c30;
      --text:#edf1df;--muted:#9da693;--acid:#d7f25d;--orange:#f09a45;
      --blue:#74cfff;--danger:#ed6a52;
    }
    *{box-sizing:border-box} body{margin:0;background:
      radial-gradient(circle at 70% 0,rgba(215,242,93,.08),transparent 32%),
      var(--bg);color:var(--text);font:14px/1.55 Inter,"Microsoft YaHei",sans-serif}
    header{padding:34px 5vw 28px;border-bottom:1px solid var(--line);
      background:rgba(10,13,9,.88);position:sticky;top:0;z-index:5;backdrop-filter:blur(14px)}
    h1,h2,h3,p{margin:0} h1{font-size:30px} header p{color:var(--muted);margin-top:7px}
    main{width:min(1500px,94vw);margin:26px auto 70px}.grid{display:grid;gap:14px}
    .summary-grid{grid-template-columns:repeat(6,minmax(150px,1fr))}
    .card{border:1px solid var(--line);background:linear-gradient(145deg,rgba(255,255,255,.025),transparent),var(--panel);padding:17px}
    .metric span{display:block;color:var(--muted);font-size:11px;letter-spacing:.09em}
    .metric strong{display:block;margin-top:5px;color:var(--acid);font-size:24px}
    section{margin-top:24px}.section-head{display:flex;justify-content:space-between;align-items:end;margin-bottom:10px}
    .section-head p{color:var(--muted);font-size:12px}.section-head h2{font-size:20px}
    .table-wrap{overflow:auto;border:1px solid var(--line);background:var(--panel)}
    table{width:100%;border-collapse:collapse;min-width:900px}
    th,td{padding:10px 12px;border-bottom:1px solid rgba(255,255,255,.06);text-align:right;white-space:nowrap}
    th{position:sticky;top:0;background:#22281f;color:var(--muted);font-size:11px;letter-spacing:.05em}
    th:first-child,td:first-child{text-align:left}tbody tr:hover{background:rgba(215,242,93,.035)}
    .name{font-weight:800;color:var(--text)}.sub{display:block;color:var(--muted);font-size:10px}
    .good{color:var(--acid)}.bad{color:#ff9a84}.warn{color:#ffc079}.blue{color:var(--blue)}
    .bar{display:inline-block;width:90px;height:7px;margin-left:7px;background:#30372c;vertical-align:middle}
    .bar i{display:block;height:100%;background:var(--acid)}.bar.orange i{background:var(--orange)}
    .two-col{grid-template-columns:1.15fr .85fr}.chart-row{display:grid;grid-template-columns:130px 1fr 70px;gap:10px;align-items:center;margin:8px 0}
    .chart-row>span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .chart-track{height:12px;background:#2c3328}.chart-track i{display:block;height:100%;background:linear-gradient(90deg,var(--blue),var(--acid))}
    .insights{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}.insight{padding:12px;border-left:3px solid var(--orange);background:rgba(240,154,69,.07)}
    .insight.danger{border-color:var(--danger);background:rgba(237,106,82,.07)}
    .insight.good{border-color:var(--acid);background:rgba(215,242,93,.06)}
    select{min-width:240px;padding:8px 10px;border:1px solid var(--line);color:var(--text);background:#20261d}
    .method{color:var(--muted);font-size:12px}.method code{color:var(--blue)}
    details{border:1px solid var(--line);background:var(--panel);padding:11px;margin-top:8px}
    summary{cursor:pointer;color:var(--acid);font-weight:800}.trace{margin-top:8px;color:var(--muted);font:11px/1.7 Consolas,monospace;white-space:pre-wrap}
    .pill{display:inline-block;margin:2px 3px 2px 0;padding:1px 5px;border:1px solid var(--line);color:var(--muted);font-size:9px}
    @media(max-width:1100px){.summary-grid{grid-template-columns:repeat(3,1fr)}.two-col,.insights{grid-template-columns:1fr}}
  </style>
</head>
<body>
  <header>
    <h1>逃出生天 · 批量模拟平衡报告</h1>
    <p id="reportSubtitle"></p>
  </header>
  <main>
    <div class="grid summary-grid" id="summaryCards"></div>

    <section>
      <div class="section-head"><div><h2>自动平衡提示</h2><p>仅表示启发式策略下的相关性，不等同于严格因果关系。</p></div></div>
      <div class="insights" id="insights"></div>
    </section>

    <section>
      <div class="section-head"><div><h2>固有卡牌表现</h2><p>胜率以开局选择该固有卡牌的全部对局为分母。</p></div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>固有卡牌</th><th>模拟局数</th><th>胜率</th><th>平均获胜天数</th><th>平均被捕</th><th>平均被捕失牌</th><th>平均进入房间</th></tr></thead>
        <tbody id="innateRows"></tbody>
      </table></div>
    </section>

    <section>
      <div class="section-head"><div><h2>普通卡牌表现</h2><p>“使用胜率”只统计至少使用过一次该牌的对局。</p></div></div>
      <div class="table-wrap"><table>
        <thead><tr><th>卡牌</th><th>平均获得/局</th><th>房间获得/局</th><th>平均使用/局</th><th>使用转化率</th><th>使用局数</th><th>使用胜率</th><th>相对全局</th><th>平均获胜天数</th></tr></thead>
        <tbody id="cardRows"></tbody>
      </table></div>
    </section>

    <section>
      <div class="section-head">
        <div><h2>固有牌 × 普通牌交叉分析</h2><p>选择一个开局固有牌，查看该条件下普通牌的使用结果。</p></div>
        <select id="innateSelect"></select>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>普通卡牌</th><th>使用局数</th><th>使用次数</th><th>使用胜率</th><th>相对该固有牌基准</th><th>平均获胜天数</th></tr></thead>
        <tbody id="crossRows"></tbody>
      </table></div>
    </section>

    <section class="grid two-col">
      <div class="card">
        <div class="section-head"><div><h2>胜利方式</h2><p>所有获胜对局的出口构成。</p></div></div>
        <div id="winMethods"></div>
      </div>
      <div class="card">
        <div class="section-head"><div><h2>失败原因</h2><p>用于发现死循环、无行动等模拟或规则异常。</p></div></div>
        <div id="lossReasons"></div>
      </div>
    </section>

    <section class="grid two-col">
      <div class="card">
        <div class="section-head"><div><h2>获胜天数分布</h2></div></div>
        <div id="winDays"></div>
      </div>
      <div class="card">
        <div class="section-head"><div><h2>其他全局指标</h2></div></div>
        <div class="table-wrap"><table style="min-width:0"><tbody id="extraMetrics"></tbody></table></div>
      </div>
    </section>

    <section>
      <div class="section-head"><div><h2>样本对局轨迹</h2><p>完整批次逐局摘要保存在 NDJSON 文件中；这里展示少量带行动轨迹的样本。</p></div></div>
      <div id="sampleGames"></div>
    </section>

    <section class="card method">
      <h2>模拟方法与限制</h2>
      <p id="methodText" style="margin-top:8px"></p>
    </section>
  </main>
  <script>
    const DATA = ${embedded};
    const S = DATA.summary;
    const M = DATA.cardMeta;
    const pct = value => Number.isFinite(value) ? (value * 100).toFixed(2) + "%" : "—";
    const num = (value, digits=2) => Number.isFinite(value) ? value.toFixed(digits) : "—";
    const rate = (a,b) => b ? a / b : NaN;
    const winDay = metric => metric.wins ? metric.winDaySum / metric.wins : NaN;
    const deltaClass = value => value > .05 ? "good" : value < -.05 ? "bad" : "";
    const methodNames = {
      edgeExit:"常规越过边缘",bigStrideExit:M.bigStride.name+"越狱",sprintExit:M.sprint.name+"越狱",
      hiddenTunnel:M.hiddenTunnel.name,wonderJourney:M.wonderJourney.name,execution:"处刑期限结束",
      gambleTime:M.gambleLife.name+"耗尽时间",actionLimit:"行动上限保护",noAction:"无可执行行动"
    };
    document.querySelector("#reportSubtitle").textContent =
      \`规则指纹 \${S.config.rulesHash.slice(0,12)} · 种子 \${S.config.seed} · \${S.totalGames.toLocaleString()} 局 · 耗时 \${num(S.config.durationSeconds,1)} 秒\`;

    const globalWinRate = rate(S.wins, S.totalGames);
    const summaryMetrics = [
      ["总模拟局数", S.totalGames.toLocaleString()],
      ["全局总胜率", pct(globalWinRate)],
      ["平均获胜天数", num(S.wins ? S.winDaySum/S.wins : NaN)],
      ["平均每局被捕", num(S.totals.captures/S.totalGames)],
      ["平均进入房间", num(S.totals.roomsEntered/S.totalGames)],
      ["平均获得卡牌", num(S.totals.cardsAcquired/S.totalGames)]
    ];
    document.querySelector("#summaryCards").innerHTML = summaryMetrics.map(([label,value]) =>
      \`<div class="card metric"><span>\${label}</span><strong>\${value}</strong></div>\`
    ).join("");

    const innateRows = DATA.innateIds.map(id => {
      const x = S.innates[id];
      const wr = rate(x.wins,x.games);
      return \`<tr>
        <td><span class="name">\${M[id].name}</span><span class="sub">\${M[id].description}</span></td>
        <td>\${x.games.toLocaleString()}</td>
        <td class="\${deltaClass(wr-globalWinRate)}">\${pct(wr)}<span class="bar"><i style="width:\${wr*100}%"></i></span></td>
        <td>\${num(winDay(x))}</td>
        <td>\${num(x.captures/x.games)}</td>
        <td>\${num(x.cardsLostToCapture/x.games)}</td>
        <td>\${num(x.roomsEntered/x.games)}</td>
      </tr>\`;
    }).join("");
    document.querySelector("#innateRows").innerHTML = innateRows;

    const ordinaryIds = Object.keys(S.cards);
    ordinaryIds.sort((a,b) => S.cards[b].used-S.cards[a].used || S.cards[b].acquired-S.cards[a].acquired);
    document.querySelector("#cardRows").innerHTML = ordinaryIds.map(id => {
      const x=S.cards[id], usedRate=rate(x.winsWhenUsed,x.gamesUsed);
      const utilization=rate(x.used,x.acquired), delta=usedRate-globalWinRate;
      const tags=M[id].tags.map(t=>\`<span class="pill">\${t}</span>\`).join("");
      return \`<tr>
        <td><span class="name">\${M[id].name}</span> \${tags}<span class="sub">\${M[id].cost} · \${M[id].description}</span></td>
        <td>\${num(x.acquired/S.totalGames,3)}</td>
        <td>\${num(x.acquiredRoom/S.totalGames,3)}</td>
        <td>\${num(x.used/S.totalGames,3)}</td>
        <td>\${pct(utilization)}</td>
        <td>\${x.gamesUsed.toLocaleString()}</td>
        <td class="\${deltaClass(delta)}">\${pct(usedRate)}</td>
        <td class="\${deltaClass(delta)}">\${Number.isFinite(delta)?(delta>=0?"+":"")+(delta*100).toFixed(2)+"pp":"—"}</td>
        <td>\${num(x.winsWhenUsed?x.winDaySumWhenUsed/x.winsWhenUsed:NaN)}</td>
      </tr>\`;
    }).join("");

    const select=document.querySelector("#innateSelect");
    select.innerHTML=DATA.innateIds.map(id=>\`<option value="\${id}">\${M[id].name}</option>\`).join("");
    function renderCross(){
      const innateId=select.value, base=S.innates[innateId], baseRate=rate(base.wins,base.games);
      const cross=S.cross[innateId];
      const ids=ordinaryIds.filter(id=>cross[id]?.gamesUsed).sort((a,b)=>cross[b].gamesUsed-cross[a].gamesUsed);
      document.querySelector("#crossRows").innerHTML=ids.map(id=>{
        const x=cross[id], wr=rate(x.winsWhenUsed,x.gamesUsed), delta=wr-baseRate;
        return \`<tr><td><span class="name">\${M[id].name}</span></td>
          <td>\${x.gamesUsed.toLocaleString()}</td><td>\${x.used.toLocaleString()}</td>
          <td class="\${deltaClass(delta)}">\${pct(wr)}</td>
          <td class="\${deltaClass(delta)}">\${(delta>=0?"+":"")+(delta*100).toFixed(2)}pp</td>
          <td>\${num(x.winsWhenUsed?x.winDaySumWhenUsed/x.winsWhenUsed:NaN)}</td></tr>\`;
      }).join("") || '<tr><td colspan="6">没有使用记录</td></tr>';
    }
    select.addEventListener("change",renderCross);renderCross();

    function renderBars(targetId, record, total){
      const entries=Object.entries(record).sort((a,b)=>b[1]-a[1]);
      const maximum=Math.max(1,...entries.map(([,v])=>v));
      document.querySelector(targetId).innerHTML=entries.map(([key,value])=>
        \`<div class="chart-row"><span>\${methodNames[key]||key}</span><span class="chart-track"><i style="width:\${value/maximum*100}%"></i></span><b>\${pct(value/total)}</b></div>\`
      ).join("") || '<p class="method">没有数据</p>';
    }
    renderBars("#winMethods",S.winMethods,Math.max(1,S.wins));
    renderBars("#lossReasons",S.lossReasons,Math.max(1,S.totalGames-S.wins));
    renderBars("#winDays",S.winDays,Math.max(1,S.wins));

    const extras=[
      ["平均每局使用卡牌",num(S.totals.cardsUsed/S.totalGames)],
      ["平均每局搜查次数",num(S.totals.searchAttempts/S.totalGames)],
      ["搜查成功率",pct(rate(S.totals.searchSuccesses,S.totals.searchAttempts))],
      ["平均每局查房次数",num(S.totals.inspections/S.totalGames)],
      ["平均每次被捕失牌",num(rate(S.totals.cardsLostToCapture,S.totals.captures))],
      ["平均揭示房间",num(S.totals.roomsRevealed/S.totalGames)],
      ["平均常规移动",num(S.totals.regularMoves/S.totalGames)],
      ["平均卡牌移动",num(S.totals.cardMoves/S.totalGames)],
      ["平均延长天数",num(S.totals.daysExtended/S.totalGames)],
      ["平均弃牌数",num(S.totals.cardsDiscarded/S.totalGames)]
    ];
    document.querySelector("#extraMetrics").innerHTML=extras.map(([a,b])=>\`<tr><td>\${a}</td><td><b>\${b}</b></td></tr>\`).join("");

    const insights=[];
    for(const id of DATA.innateIds){
      const x=S.innates[id], wr=rate(x.wins,x.games), delta=wr-globalWinRate;
      if(Math.abs(delta)>=.06) insights.push({kind:delta>0?"good":"danger",text:\`\${M[id].name}胜率\${delta>0?"高于":"低于"}全局 \${Math.abs(delta*100).toFixed(1)} 个百分点。\`});
    }
    for(const id of ordinaryIds){
      const x=S.cards[id], wr=rate(x.winsWhenUsed,x.gamesUsed), delta=wr-globalWinRate, util=rate(x.used,x.acquired);
      if(x.gamesUsed>=Math.max(100,S.totalGames*.005)&&Math.abs(delta)>=.1)
        insights.push({kind:delta>0?"good":"danger",text:\`\${M[id].name}的使用局胜率\${delta>0?"高":"低"}于全局 \${Math.abs(delta*100).toFixed(1)}pp（\${x.gamesUsed.toLocaleString()} 局使用）。\`});
      if(x.acquired>=Math.max(200,S.totalGames*.01)&&util<.12)
        insights.push({kind:"danger",text:\`\${M[id].name}仅有 \${pct(util)} 的获得量转化为实际使用，可能用途过窄或费用偏高。\`});
    }
    if(!insights.length) insights.push({kind:"good",text:"当前阈值下未发现显著离群项；仍应结合不同策略版本复测。"});
    document.querySelector("#insights").innerHTML=insights.slice(0,16).map(x=>\`<div class="insight \${x.kind}">\${x.text}</div>\`).join("");

    document.querySelector("#sampleGames").innerHTML=S.sampleGames.map((g,index)=>{
      const title=\`样本 \${index+1} · \${M[g.innateCardId].name} · \${g.won?"胜利":"失败"} · 第 \${g.day} 天\`;
      return \`<details><summary>\${title}</summary><div class="trace">\${(g.trace||[]).join("\\n")||"未记录行动轨迹"}</div></details>\`;
    }).join("");

    document.querySelector("#methodText").innerHTML =
      \`模拟器直接导入当前目录的 <code>cards.js</code> 与 <code>engine.js</code>，使用 \${S.config.boardTemplates} 张预生成边长 \${S.config.sideLength} 的棋盘模板。
      每局的房间卡牌由独立种子固定，开局固有牌按等量轮换。自动玩家采用“定向探索、日末避险、手牌压力用牌、定位与移动优先”的启发式策略。
      统计结果适合发现相对强弱、低使用率和规则异常，但会受策略模型影响；高胜率卡牌也可能只是更常在优势局中被使用。完整逐局摘要文件：<code>\${S.config.detailsFile||"未输出"}</code>。\`;
  </script>
</body>
</html>`;
}
