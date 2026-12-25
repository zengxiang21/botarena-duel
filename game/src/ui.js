// BotArena interface: five functional screens driven by the real duel engine.
// Arena (live duel), Replay, Leaderboard, Version comparison, Developer (interface + JSON log I/O).
import { START_CAPACITY, COST_PER_UNIT, ORDER_COUNT, runDuel, generateOrders } from './engine.js';
import { BUILTIN_BOTS, VERSION_BOTS, botByName } from './bots.js';
import { LEAGUE_SEEDS, COMPARE_SEEDS, computeLeaderboard, compareVersions, exportLog, importLog } from './analysis.js';

const TABS = ['arena', 'replay', 'leaderboard', 'compare', 'developer'];
const DEFAULT_SEED = 2026;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = String(text);
  return node;
}

function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function nameOrList(name) {
  return name === null ? '—' : name;
}

/** Static rules panel, always visible so the sealed-bid rules are unambiguous. */
function rulesBanner() {
  const box = el('div', 'rules');
  box.innerHTML = '<strong>Sealed-bid rules</strong> · 30 orders · 1–5 units · 24 capacity each · cost 3/unit · '
    + 'valid bid is an integer in (cost, ceiling] within capacity · lowest valid bid wins · '
    + 'equal bids: <strong>seat A priority</strong>, then seat B · no valid bid: nobody · '
    + 'same order sequence played twice with seats swapped · higher total wins.';
  return box;
}

export function createApp(root) {
  const state = {
    tab: 'arena',
    botA: 'Sprint',
    botB: 'Taktik',
    seed: DEFAULT_SEED,
    playing: false,
    timer: null,
    step: 0,
    log: null,
    replaySeed: DEFAULT_SEED,
    replayBotA: 'Sprint',
    replayBotB: 'Taktik',
    replayStep: 0,
    leaderboard: computeLeaderboard(),
    versionX: 'Taktik v1',
    versionY: 'Taktik v2',
    compareOpponents: ['Sprint', 'Marge', 'Guard'],
    compareData: null,
    imported: null,
    importError: '',
    customJs: '// Return an integer bid, or null to pass.\nfunction bid(state, seed) {\n  const floor = state.cost + 1;\n  if (floor > state.ceiling || state.size > state.capacity) return null;\n  return Math.min(state.ceiling, floor + 2);\n}\n',
    customName: 'Custom v1',
    customBots: [],
  };

  const header = el('header', 'topbar');
  header.appendChild(el('div', 'brand', 'BOTARENA'));
  header.appendChild(el('div', 'subtitle', 'Deterministic sealed-bid duels · replayable · offline'));
  const tabs = el('nav', 'tabs');
  for (const tab of TABS) {
    const button = el('button', 'tab', tab === 'arena' ? 'Arena' : tab === 'replay' ? 'Replay'
      : tab === 'leaderboard' ? 'Leaderboard' : tab === 'compare' ? 'Version comparison' : 'Developer');
    button.dataset.tab = tab;
    button.addEventListener('click', () => {
      stopPlayback();
      state.tab = tab;
      paint();
    });
    tabs.appendChild(button);
  }
  header.appendChild(tabs);
  root.appendChild(header);
  root.appendChild(rulesBanner());
  const main = el('main', 'main');
  root.appendChild(main);

  function stopPlayback() {
    state.playing = false;
    if (state.timer !== null) { clearInterval(state.timer); state.timer = null; }
  }

  function selectedBots() {
    const custom = state.customBots.find((b) => b.name === state.botA || b.name === state.botB);
    return [
      botByName(state.botA, state.customBots) ?? custom ?? BUILTIN_BOTS[0],
      botByName(state.botB, state.customBots) ?? custom ?? BUILTIN_BOTS[2],
    ];
  }

  function startDuel() {
    stopPlayback();
    const [a, b] = selectedBots();
    const seed = Number.parseInt(String(state.seed), 10) || DEFAULT_SEED;
    state.log = runDuel(a, b, seed);
    state.step = 0;
    state.playing = true;
    state.timer = setInterval(() => {
      if (state.step >= ORDER_COUNT * 2) { stopPlayback(); paint(); return; }
      state.step += 1;
      if (state.step >= ORDER_COUNT * 2) stopPlayback();
      paint();
    }, 900);
    paint();
  }

  function stepDuel(delta) {
    stopPlayback();
    const [a, b] = selectedBots();
    const seed = Number.parseInt(String(state.seed), 10) || DEFAULT_SEED;
    if (!state.log || state.log.seed !== seed || state.log.botA !== a.name || state.log.botB !== b.name) {
      state.log = runDuel(a, b, seed);
      state.step = 0;
    }
    state.step = Math.max(0, Math.min(ORDER_COUNT * 2, state.step + delta));
    paint();
  }

  function selectField(label, value, options, onChange) {
    const wrap = el('label', 'field');
    wrap.appendChild(el('span', 'field-label', label));
    const select = el('select');
    for (const option of options) {
      const item = el('option', '', option);
      item.value = option;
      if (option === value) item.selected = true;
      select.appendChild(item);
    }
    select.addEventListener('change', () => onChange(select.value));
    wrap.appendChild(select);
    return wrap;
  }

  function seedField(label, value, onChange) {
    const wrap = el('label', 'field');
    wrap.appendChild(el('span', 'field-label', label));
    const input = el('input');
    input.type = 'number';
    input.value = String(value);
    input.min = '1';
    input.addEventListener('change', () => onChange(input.value));
    wrap.appendChild(input);
    return wrap;
  }

  function scoreStrip(log, stepCount) {
    const strip = el('div', 'score-strip');
    const shown = Math.max(0, Math.min(ORDER_COUNT * 2, stepCount));
    const leg = shown <= ORDER_COUNT ? log.legs[0] : log.legs[1];
    const local = shown <= ORDER_COUNT ? shown : shown - ORDER_COUNT;
    let scoreA = 0;
    let scoreB = 0;
    let capA = START_CAPACITY;
    let capB = START_CAPACITY;
    for (let i = 0; i < local; i += 1) {
      const s = leg.steps[i];
      scoreA = s.scoreA;
      scoreB = s.scoreB;
      capA = s.capacityA;
      capB = s.capacityB;
    }
    const finished = shown === ORDER_COUNT * 2;
    if (finished) { scoreA = log.totals.A; scoreB = log.totals.B; }
    strip.appendChild(el('div', 'score-card', `${log.botA} · ${finished ? log.totals.A : scoreA} pts`));
    strip.appendChild(el('div', 'score-card muted', `order ${shown} / ${ORDER_COUNT * 2} · leg ${shown <= ORDER_COUNT ? 1 : 2} · cap A ${capA} / cap B ${capB}`));
    strip.appendChild(el('div', 'score-card', `${log.botB} · ${finished ? log.totals.B : scoreB} pts`));
    return strip;
  }

  function orderTable(log, legIndex, stepCount, showWhy) {
    const leg = log.legs[legIndex];
    const table = el('table', 'orders');
    const head = el('tr');
    for (const title of ['#', 'Size', 'Ceiling', `Bid ${leg.leftName}`, `Bid ${leg.rightName}`, 'Winner', 'Profit', 'Cap A/B', 'Score A/B']) {
      head.appendChild(el('th', '', title));
    }
    if (showWhy) head.appendChild(el('th', '', 'Why'));
    table.appendChild(head);
    const limit = Math.min(ORDER_COUNT, stepCount);
    for (let i = 0; i < limit; i += 1) {
      const s = leg.steps[i];
      const row = el('tr', s.winner === null ? 'nobody' : '');
      const winnerName = s.winner === null ? 'nobody' : legIndex === 0
        ? (s.winner === 0 ? leg.leftName : leg.rightName)
        : (s.winner === 0 ? leg.rightName : leg.leftName);
      const values = [i + 1, s.size, s.ceiling, nameOrList(s.bidA), nameOrList(s.bidB), winnerName, s.profit,
        `${s.capacityA}/${s.capacityB}`, `${s.scoreA}/${s.scoreB}`];
      for (const value of values) row.appendChild(el('td', '', value));
      if (showWhy) row.appendChild(el('td', 'why', s.reason));
      table.appendChild(row);
    }
    return table;
  }

  function renderArena() {
    clear(main);
    const controls = el('div', 'controls');
    const names = [...BUILTIN_BOTS, ...VERSION_BOTS, ...state.customBots].map((b) => b.name);
    controls.appendChild(selectField('Seat A', state.botA, names, (v) => { stopPlayback(); state.botA = v; state.log = null; paint(); }));
    controls.appendChild(selectField('Seat B', state.botB, names, (v) => { stopPlayback(); state.botB = v; state.log = null; paint(); }));
    controls.appendChild(seedField('Seed', state.seed, (v) => { stopPlayback(); state.seed = v; state.log = null; paint(); }));
    const buttons = el('div', 'buttons');
    const play = el('button', 'primary', state.playing ? 'Pause' : 'Play');
    play.addEventListener('click', () => {
      if (state.playing) { stopPlayback(); paint(); }
      else if (!state.log || state.step >= ORDER_COUNT * 2) startDuel();
      else { state.playing = true; state.timer = setInterval(() => {
        if (state.step >= ORDER_COUNT * 2) { stopPlayback(); paint(); return; }
        state.step += 1;
        if (state.step >= ORDER_COUNT * 2) stopPlayback();
        paint();
      }, 900); paint(); }
    });
    const back = el('button', '', '◀ Step back');
    back.addEventListener('click', () => stepDuel(-1));
    const forward = el('button', '', 'Step forward ▶');
    forward.addEventListener('click', () => stepDuel(1));
    const reset = el('button', '', 'Reset');
    reset.addEventListener('click', () => { stopPlayback(); state.step = 0; state.log = null; paint(); });
    buttons.append(play, back, forward, reset);
    controls.appendChild(buttons);
    main.appendChild(controls);

    const [a, b] = selectedBots();
    const seed = Number.parseInt(String(state.seed), 10) || DEFAULT_SEED;
    if (!state.log || state.log.seed !== seed || state.log.botA !== a.name || state.log.botB !== b.name) {
      state.log = runDuel(a, b, seed);
    }
    const log = state.log;
    const meta = el('div', 'meta big-meta');
    meta.innerHTML = `<span>SEED <strong>${log.seed}</strong></span><span>LOG HASH <strong>${log.hash}</strong></span>`;
    main.appendChild(meta);
    main.appendChild(scoreStrip(log, state.step));
    const legIndex = state.step <= ORDER_COUNT ? 0 : 1;
    const local = state.step <= ORDER_COUNT ? state.step : state.step - ORDER_COUNT;
    main.appendChild(el('h2', '', `Leg ${legIndex + 1} · ${log.legs[legIndex].seatLabel} · ${log.legs[legIndex].leftName} (left) vs ${log.legs[legIndex].rightName} (right)`));
    main.appendChild(orderTable(log, legIndex, local, false));
    if (state.step === ORDER_COUNT * 2) {
      main.appendChild(el('div', 'result', `Final: ${log.botA} ${log.totals.A} — ${log.totals.B} ${log.botB} · ${log.outcome === 'draw' ? 'Draw' : `${log.outcome} wins`} · ${log.hash}`));
    }
  }

  function renderReplay() {
    clear(main);
    const controls = el('div', 'controls');
    const names = [...BUILTIN_BOTS, ...VERSION_BOTS, ...state.customBots].map((b) => b.name);
    controls.appendChild(selectField('Seat A', state.replayBotA, names, (v) => { state.replayBotA = v; state.replayStep = 0; paint(); }));
    controls.appendChild(selectField('Seat B', state.replayBotB, names, (v) => { state.replayBotB = v; state.replayStep = 0; paint(); }));
    controls.appendChild(seedField('Seed', state.replaySeed, (v) => { state.replaySeed = v; state.replayStep = 0; paint(); }));
    const buttons = el('div', 'buttons');
    const prev = el('button', '', '◀ Previous order');
    prev.addEventListener('click', () => { state.replayStep = Math.max(0, state.replayStep - 1); paint(); });
    const next = el('button', '', 'Next order ▶');
    next.addEventListener('click', () => { state.replayStep = Math.min(ORDER_COUNT * 2, state.replayStep + 1); paint(); });
    const openLive = el('button', 'primary', 'Open in Arena');
    openLive.addEventListener('click', () => {
      state.botA = state.replayBotA; state.botB = state.replayBotB; state.seed = state.replaySeed;
      state.step = state.replayStep; state.log = null; state.tab = 'arena'; paint();
    });
    buttons.append(prev, next, openLive);
    controls.appendChild(buttons);
    main.appendChild(controls);

    const a = botByName(state.replayBotA, state.customBots) ?? BUILTIN_BOTS[0];
    const b = botByName(state.replayBotB, state.customBots) ?? BUILTIN_BOTS[2];
    const seed = Number.parseInt(String(state.replaySeed), 10) || DEFAULT_SEED;
    const log = runDuel(a, b, seed);
    const bigMeta = el('div', 'meta big-meta only-key');
    bigMeta.innerHTML = `<span>SEED <strong>${log.seed}</strong></span><span>LOG HASH <strong>${log.hash}</strong></span><span>${log.botA} vs ${log.botB}</span>`;
    main.appendChild(bigMeta);
    main.appendChild(scoreStrip(log, state.replayStep));
    const legIndex = state.replayStep <= ORDER_COUNT ? 0 : 1;
    const local = state.replayStep <= ORDER_COUNT ? state.replayStep : state.replayStep - ORDER_COUNT;
    main.appendChild(el('h2', '', `Replay · leg ${legIndex + 1} (${log.legs[legIndex].seatLabel}) · step ${state.replayStep} of ${ORDER_COUNT * 2}`));
    main.appendChild(orderTable(log, legIndex, local, true));
    if (local > 0) {
      const s = log.legs[legIndex].steps[local - 1];
      const winner = s.winner === null ? 'nobody' : (legIndex === 0 ? (s.winner === 0 ? log.botA : log.botB) : (s.winner === 0 ? log.botB : log.botA));
      main.appendChild(el('div', 'result', `Order ${local}: size ${s.size}, ceiling ${s.ceiling}, cost ${s.cost}; bids ${nameOrList(s.bidA)} vs ${nameOrList(s.bidB)}; ${winner} won (${s.reason}) for ${s.profit} pts`));
    }
  }

  function renderLeaderboard() {
    clear(main);
    main.appendChild(el('h2', '', 'Round-robin leaderboard · all built-in bots · both seat orders'));
    main.appendChild(el('p', 'hint', `Each pair plays both seat orders on seeds ${LEAGUE_SEEDS.join(', ')}. 3 points per win, 1 per draw. Average score is per duel.`));
    const table = el('table', 'orders');
    const head = el('tr');
    for (const title of ['Rank', 'Bot', 'W', 'D', 'L', 'League pts', 'Avg score']) head.appendChild(el('th', '', title));
    table.appendChild(head);
    state.leaderboard.forEach((row, i) => {
      const tr = el('tr', i === 0 ? 'highlight' : '');
      for (const value of [i + 1, row.name, row.wins, row.draws, row.losses, row.points, row.avgScore.toFixed(1)]) tr.appendChild(el('td', '', value));
      table.appendChild(tr);
    });
    main.appendChild(table);
    const cards = el('div', 'bot-cards');
    for (const bot of BUILTIN_BOTS) {
      const card = el('div', 'bot-card');
      card.appendChild(el('strong', '', bot.name));
      card.appendChild(el('div', 'hint', bot.summary));
      cards.appendChild(card);
    }
    main.appendChild(cards);
  }

  function renderCompare() {
    clear(main);
    const names = [...BUILTIN_BOTS, ...VERSION_BOTS].map((b) => b.name);
    const controls = el('div', 'controls');
    controls.appendChild(selectField('Version X (baseline)', state.versionX, names, (v) => { state.versionX = v; state.compareData = null; paint(); }));
    controls.appendChild(selectField('Version Y (candidate)', state.versionY, names, (v) => { state.versionY = v; state.compareData = null; paint(); }));
    controls.appendChild(seedField('Opponent seed base', state.replaySeed, (v) => { state.replaySeed = v; state.compareData = null; paint(); }));
    main.appendChild(controls);
    const x = botByName(state.versionX, BUILTIN_BOTS) ?? VERSION_BOTS[0];
    const y = botByName(state.versionY, BUILTIN_BOTS) ?? VERSION_BOTS[1];
    const opponents = state.compareOpponents.map((n) => botByName(n, BUILTIN_BOTS)).filter(Boolean);
    const seeds = COMPARE_SEEDS.map((s) => (Number.parseInt(String(state.replaySeed), 10) || DEFAULT_SEED) + s - COMPARE_SEEDS[0]);
    const data = compareVersions(x, y, opponents, seeds);
    main.appendChild(el('div', 'result', `${x.name} → ${y.name}: candidate better in ${data.winsY}, baseline better in ${data.winsX}, level in ${data.draws}; total delta ${data.sumDelta >= 0 ? '+' : ''}${data.sumDelta} pts; ${data.changedOrders.length} changed orders`));
    const table = el('table', 'orders');
    const head = el('tr');
    for (const title of ['Opponent', 'Seed', `${x.name} score`, `${y.name} score`, 'Δ', `${x.name} hash`, `${y.name} hash`]) head.appendChild(el('th', '', title));
    table.appendChild(head);
    const wrap = el('div', 'compare-summary');
    wrap.appendChild(table);
    for (const run of data.runs) {
      const tr = el('tr', run.delta > 0 ? 'highlight' : run.delta < 0 ? 'nobody' : '');
      for (const value of [run.opponent, run.seed, run.xScore, run.yScore, `${run.delta >= 0 ? '+' : ''}${run.delta}`, run.xHash, run.yHash]) tr.appendChild(el('td', '', value));
      table.appendChild(tr);
    }
    main.appendChild(wrap);
    main.appendChild(el('h2', '', 'Orders where the result changed'));
    const changed = el('table', 'orders');
    const chead = el('tr');
    for (const title of ['Opponent', 'Seed', 'Leg', 'Order', 'Size', 'Ceiling', `Bid ${x.name}`, `Bid ${y.name}`, `${x.name} winner`, `${y.name} winner`]) chead.appendChild(el('th', '', title));
    changed.appendChild(chead);
    for (const c of data.changedOrders.slice(0, 60)) {
      const tr = el('tr');
      for (const value of [c.opponent, c.seed, c.leg + 1, c.order, c.size, c.ceiling, nameOrList(c.xBidA), nameOrList(c.yBidA), nameOrList(c.xWinner), nameOrList(c.yWinner)]) tr.appendChild(el('td', '', value));
      changed.appendChild(tr);
    }
    main.appendChild(changed);
  }

  function renderDeveloper() {
    clear(main);
    main.appendChild(el('h2', '', 'Developer page · bot interface and duel-log JSON'));
    const code = el('pre', 'code',
      '// A bot is { name, bid(state, seed) } returning an integer or null to pass.\n'
      + '// state = { size, ceiling, cost, capacity, ordersLeft, orderIndex, totalOrders, seed }\n'
      + '// Valid: integer bid in (cost, ceiling], size <= capacity. Lowest valid wins; equal bids: seat A.\n'
      + '// runDuel(botA, botB, seed) -> { seed, hash, legs, totals, outcome }\n'
      + '// exportLog(log) -> JSON string · importLog(text) -> { ok, log?, error? }');
    main.appendChild(code);
    const devGrid = el('div', 'dev-grid');
    const left = el('div', 'dev-pane');
    left.appendChild(el('h3', '', 'Custom bot source (JavaScript)'));
    const area = el('textarea', 'code-area');
    area.value = state.customJs;
    area.addEventListener('input', () => { state.customJs = area.value; });
    left.appendChild(area);
    const compile = el('button', 'primary', 'Load custom bot');
    compile.addEventListener('click', () => {
      try {
        const botSource = state.customJs.replace(/\breturn\b/g, '').replace(/function\s+bid\s*\(/, 'function customBid(');
        const factory = new Function(`${botSource}\nreturn { name: ${JSON.stringify(state.customName)}, bid: customBid };`);
        const bot = factory();
        if (typeof bot.bid !== 'function') throw new Error('bid(state, seed) is required');
        state.customBots = [bot];
        state.importError = `Loaded custom bot ${bot.name}`;
      } catch (error) {
        state.importError = `Compile error: ${error.message}`;
      }
      paint();
    });
    left.appendChild(compile);
    if (state.importError) left.appendChild(el('p', 'hint', state.importError));
    const right = el('div', 'dev-pane');
    right.appendChild(el('h3', '', 'Duel log JSON · export and import'));
    const current = state.log ?? runDuel(...selectedBots(), Number.parseInt(String(state.seed), 10) || DEFAULT_SEED);
    const text = el('textarea', 'code-area');
    text.value = exportLog(current);
    right.appendChild(text);
    const exportBtn = el('button', '', 'Download log JSON');
    exportBtn.addEventListener('click', () => {
      const blob = new Blob([text.value], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `botarena-${current.seed}-${current.hash}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    });
    const importBtn = el('button', 'primary', 'Import log JSON and replay');
    importBtn.addEventListener('click', () => {
      const parsed = importLog(text.value);
      if (!parsed.ok) { state.importError = `Import failed: ${parsed.error}`; paint(); return; }
      state.log = parsed.log;
      state.seed = parsed.log.seed;
      state.botA = parsed.log.botA;
      state.botB = parsed.log.botB;
      state.step = ORDER_COUNT * 2;
      state.tab = 'replay';
      state.replaySeed = parsed.log.seed;
      state.replayBotA = parsed.log.botA;
      state.replayBotB = parsed.log.botB;
      state.replayStep = ORDER_COUNT * 2;
      paint();
    });
    right.append(exportBtn, importBtn);
    if (state.importError) right.appendChild(el('p', 'hint', state.importError));
    devGrid.append(left, right);
    main.appendChild(devGrid);
  }

  function paint() {
    for (const button of tabs.children) button.classList.toggle('active', button.dataset.tab === state.tab);
    if (state.tab === 'arena') renderArena();
    else if (state.tab === 'replay') renderReplay();
    else if (state.tab === 'leaderboard') renderLeaderboard();
    else if (state.tab === 'compare') renderCompare();
    else renderDeveloper();
    window.__shotReady = true;
  }

  return { paint, state, stopPlayback };
}

/** Build a page state for a deterministic screenshot scene, driven by the same engine. */
export function stageShot(name) {
  const a = botByName(name === 'replay' ? 'Marge' : 'Sprint') ?? BUILTIN_BOTS[0];
  const b = botByName(name === 'compare' ? 'Guard' : 'Taktik') ?? BUILTIN_BOTS[2];
  const seed = 2026;
  return {
    tab: name === 'leaderboard' ? 'leaderboard' : name === 'compare' ? 'compare'
      : name === 'replay' ? 'replay' : 'arena',
    botA: a.name, botB: b.name, seed,
    step: name === 'arena' ? 23 : ORDER_COUNT * 2,
    replayBotA: a.name, replayBotB: b.name, replaySeed: seed,
    replayStep: 17,
  };
}

export { generateOrders, COST_PER_UNIT };
