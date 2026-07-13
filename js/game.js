"use strict";

/* ================= НАСТРОЙКИ ================= */

const DEFAULT_SETTINGS = { cards: 2, speed: "mid", voice: true, sound: true, hints: true, bet: 5 };
const SPEED_MS = { slow: 9000, mid: 6500, fast: 4500 };
const PLAYERS = 5; // бабушка + 4 бота: банк = ставка × 5

let settings = loadSettings();

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem("loto-settings"));
    return { ...DEFAULT_SETTINGS, ...s };
  } catch { return { ...DEFAULT_SETTINGS }; }
}
function saveSettings() {
  localStorage.setItem("loto-settings", JSON.stringify(settings));
}

/* ================= МОНЕТЫ ================= */

let money = loadMoney();

function loadMoney() {
  const v = parseInt(localStorage.getItem("loto-money"), 10);
  return Number.isFinite(v) && v >= 0 ? v : 200;
}
function saveMoney() {
  localStorage.setItem("loto-money", String(money));
}

/* ================= УТИЛИТЫ ================= */

const $ = (id) => document.getElementById(id);
const rand = (n) => Math.floor(Math.random() * n);

function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ================= ГЕНЕРАЦИЯ КАРТОЧКИ =================
   Классическая карточка русского лото: 3 ряда × 9 колонок,
   в каждом ряду 5 чисел, колонка k — числа десятка k. */

function generateCard() {
  // сколько чисел в каждой колонке (1–3, всего 15)
  const counts = Array(9).fill(1);
  let extra = 6;
  while (extra > 0) {
    const i = rand(9);
    if (counts[i] < 3) { counts[i]++; extra--; }
  }

  // распределяем по рядам: в каждом ряду ровно 5 чисел
  const rowsNeed = [5, 5, 5];
  const colRows = Array(9);
  const order = [...Array(9).keys()].sort((a, b) => counts[b] - counts[a]);
  for (const c of order) {
    const rows = shuffle([0, 1, 2])
      .sort((a, b) => rowsNeed[b] - rowsNeed[a])
      .slice(0, counts[c]);
    rows.forEach((r) => rowsNeed[r]--);
    colRows[c] = rows.sort((a, b) => a - b);
  }

  // подставляем числа (в колонке — по возрастанию сверху вниз)
  const grid = [Array(9).fill(null), Array(9).fill(null), Array(9).fill(null)];
  for (let c = 0; c < 9; c++) {
    const lo = c === 0 ? 1 : c * 10;
    const hi = c === 8 ? 90 : c * 10 + 9;
    const pool = [];
    for (let n = lo; n <= hi; n++) pool.push(n);
    const nums = shuffle(pool).slice(0, counts[c]).sort((a, b) => a - b);
    colRows[c].forEach((r, i) => { grid[r][c] = nums[i]; });
  }
  return grid;
}

/* ================= БОЧОНОК (SVG) ================= */

let svgSeq = 0;

function barrelSVG(num) {
  const id = "brl" + (++svgSeq);
  return `<svg viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <radialGradient id="${id}f" cx="38%" cy="30%" r="78%">
      <stop offset="0" stop-color="#ffeecb"/><stop offset=".5" stop-color="#edc98e"/>
      <stop offset=".82" stop-color="#d3a262"/><stop offset="1" stop-color="#b07f42"/>
    </radialGradient>
    <linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#93622f"/><stop offset=".55" stop-color="#6d4218"/><stop offset="1" stop-color="#4a2a0c"/>
    </linearGradient>
  </defs>
  <circle cx="60" cy="62.5" r="56.5" fill="rgba(28,12,0,.4)"/>
  <circle cx="60" cy="59" r="56.5" fill="url(#${id}r)"/>
  <circle cx="60" cy="59" r="48.5" fill="url(#${id}f)"/>
  <g fill="none" stroke="#7a4b1d">
    <circle cx="60" cy="59" r="48.5" stroke-opacity=".55" stroke-width="2"/>
    <circle cx="60" cy="59" r="42" stroke-opacity=".28" stroke-width="2.4"/>
    <path d="M25 45 Q60 34 95 45" stroke-opacity=".18" stroke-width="2"/>
    <path d="M22 62 Q60 52 98 62" stroke-opacity=".14" stroke-width="2"/>
    <path d="M27 80 Q60 72 93 80" stroke-opacity=".16" stroke-width="2"/>
  </g>
  <ellipse cx="41" cy="33" rx="17" ry="8.5" fill="#fff" opacity=".4" transform="rotate(-28 41 33)"/>
  <text x="60" y="63" text-anchor="middle" dominant-baseline="central"
    font-family="Arial, sans-serif" font-weight="900" font-size="48"
    fill="rgba(255,248,225,.8)">${num}</text>
  <text x="60" y="60" text-anchor="middle" dominant-baseline="central"
    font-family="Arial, sans-serif" font-weight="900" font-size="48"
    fill="#3a2306" class="barrel-num">${num}</text>
</svg>`;
}

function setBarrelNum(container, num) {
  container.querySelectorAll("text").forEach((t) => { t.textContent = num; });
}

/* ================= ЗВУК ================= */

let audioCtx = null;
function ac() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type = "sine", vol = 0.25, when = 0) {
  if (!settings.sound) return;
  try {
    const ctx = ac();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  } catch { /* звук недоступен — не мешаем игре */ }
}

const sndDraw = () => { tone(520, 0.12, "triangle", 0.3); tone(720, 0.18, "triangle", 0.25, 0.07); };
const sndChip = () => tone(300, 0.09, "square", 0.18);
const sndWrong = () => tone(140, 0.25, "sawtooth", 0.15);
const sndWin = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, "triangle", 0.3, i * 0.18));
const sndLose = () => [330, 262, 196].forEach((f, i) => tone(f, 0.4, "sine", 0.25, i * 0.25));

/* голос диктора */
function speak(text) {
  if (!settings.voice || !("speechSynthesis" in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "ru-RU";
    u.rate = 0.92;
    speechSynthesis.speak(u);
  } catch { /* нет голоса — играем без диктора */ }
}

/* ================= БОТЫ ================= */

const BOT_POOL = [
  { name: "Мари",    emoji: "🌸", color: "#e58fb1", f: true },
  { name: "Верунь",  emoji: "🐦", color: "#7ab7e0", f: true },
  { name: "АнЭд",    emoji: "🏍️", color: "#9ac37a", f: false },
  { name: "Галина",  emoji: "🌻", color: "#e0c05e", f: true },
  { name: "Людмила", emoji: "🐈", color: "#c9a3e0", f: true },
  { name: "Наташа",  emoji: "🍒", color: "#e08f7a", f: true },
];

/* ================= СОСТОЯНИЕ ИГРЫ ================= */

let game = null; // null когда не играем

function newGame() {
  const bots = shuffle([...BOT_POOL]).slice(0, PLAYERS - 1).map((b) => {
    const grid = generateCard();
    const nums = new Set(grid.flat().filter(Boolean));
    return { ...b, nums, remaining: 15, coins: 30 + rand(920) };
  });

  const cards = [];
  for (let i = 0; i < settings.cards; i++) {
    const grid = generateCard();
    cards.push({
      grid,
      marked: [Array(9).fill(false), Array(9).fill(false), Array(9).fill(false)],
      remaining: 15,
    });
  }

  game = {
    bag: shuffle(Array.from({ length: 90 }, (_, i) => i + 1)),
    drawn: new Set(),
    recent: [],
    current: null,
    cards,
    bots,
    bet: settings.bet,
    pot: settings.bet * PLAYERS,
    state: "playing", // playing | paused | over
    timer: null,
  };
}

/* ================= ОТРИСОВКА ================= */

function renderBots() {
  const wrap = $("bots");
  wrap.innerHTML = "";

  // сначала — сама игрока ("Вы")
  const meLeft = Math.min(...game.cards.map((c) => c.remaining));
  const me = document.createElement("div");
  me.className = "bot wood-plate me";
  me.id = "bot-me";
  me.innerHTML = `
    <div class="bot-ava" style="background:#f0d9a8">🌷<i class="bot-coins">${money}</i></div>
    <div class="bot-name">Вы</div>
    <div class="bot-left">🃏 ${meLeft}</div>`;
  wrap.appendChild(me);

  game.bots.forEach((b, i) => {
    const el = document.createElement("div");
    el.className = "bot wood-plate";
    el.id = "bot-" + i;
    el.innerHTML = `
      <div class="bot-ava" style="background:${b.color}">${b.emoji}<i class="bot-coins">${b.coins}</i></div>
      <div class="bot-name">${b.name}</div>
      <div class="bot-left">🃏 ${b.remaining}</div>`;
    wrap.appendChild(el);
  });
}

function updateBot(i) {
  const b = game.bots[i];
  const el = $("bot-" + i);
  if (!el) return;
  el.querySelector(".bot-left").textContent = "🃏 " + b.remaining;
  el.classList.remove("flash");
  void el.offsetWidth; // перезапуск анимации
  el.classList.add("flash");
  setTimeout(() => el.classList.remove("flash"), 400);
}

function updateMe() {
  const el = $("bot-me");
  if (!el) return;
  const meLeft = Math.min(...game.cards.map((c) => c.remaining));
  el.querySelector(".bot-left").textContent = "🃏 " + meLeft;
}

function renderCards() {
  const wrap = $("cards");
  wrap.innerHTML = "";
  game.cards.forEach((card, ci) => {
    const cardEl = document.createElement("div");
    cardEl.className = "card";
    const gridEl = document.createElement("div");
    gridEl.className = "card-grid";
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 9; c++) {
        const n = card.grid[r][c];
        const cell = document.createElement("div");
        if (n === null) {
          cell.className = "cell empty";
        } else {
          cell.className = "cell";
          cell.textContent = n;
          cell.dataset.card = ci;
          cell.dataset.row = r;
          cell.dataset.col = c;
          cell.dataset.num = n;
        }
        gridEl.appendChild(cell);
      }
    }
    cardEl.appendChild(gridEl);
    wrap.appendChild(cardEl);
  });
}

function updateHints() {
  document.querySelectorAll(".cell[data-num]").forEach((cell) => {
    const n = +cell.dataset.num;
    const on = settings.hints &&
      game.drawn.has(n) &&
      !cell.classList.contains("marked");
    cell.classList.toggle("hint", on);
  });
}

function updateTop() {
  $("bagCount").textContent = game.bag.length;
  $("recent").innerHTML = game.recent.slice(-3).map(barrelSVG).join("");
}

/* ================= ХОД ИГРЫ ================= */

function scheduleNext(delay) {
  clearTimeout(game.timer);
  game.timer = setTimeout(drawNumber, delay);
}

function drawNumber() {
  if (!game || game.state !== "playing") return;
  if (game.bag.length === 0) return; // все бочонки вышли — ждём, пока кто-то закроет карточку

  if (game.current !== null) game.recent.push(game.current);
  const n = game.bag.pop();
  game.current = n;
  game.drawn.add(n);

  const barrel = $("barrel");
  setBarrelNum(barrel, n);
  barrel.classList.remove("pop");
  void barrel.offsetWidth;
  barrel.classList.add("pop");

  sndDraw();
  speak(String(n));
  updateTop();
  updateHints();

  // боты отмечают с задержкой — у бабушки есть фора
  game.bots.forEach((b, i) => {
    if (!b.nums.has(n)) return;
    const delay = 1500 + rand(2500);
    setTimeout(() => {
      if (!game || game.state === "over" || !b.nums.has(n)) return;
      b.nums.delete(n);
      b.remaining--;
      updateBot(i);
      if (b.remaining === 0) botWins(b);
    }, delay);
  });

  scheduleNext(SPEED_MS[settings.speed]);
}

function onCellTap(cell) {
  if (!game || game.state !== "playing") return;
  const n = +cell.dataset.num;
  const card = game.cards[+cell.dataset.card];
  const r = +cell.dataset.row, c = +cell.dataset.col;
  if (card.marked[r][c]) return;

  if (game.drawn.has(n)) {
    card.marked[r][c] = true;
    card.remaining--;
    cell.classList.add("marked");
    cell.classList.remove("hint");
    sndChip();
    updateMe();
    if (card.remaining === 0) playerWins();
  } else {
    cell.classList.remove("wrong");
    void cell.offsetWidth;
    cell.classList.add("wrong");
    sndWrong();
  }
}

/* ================= КОНЕЦ ИГРЫ ================= */

function endGame() {
  game.state = "over";
  clearTimeout(game.timer);
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}

function showEndMoney(delta) {
  const el = $("endMoney");
  el.textContent = (delta > 0 ? "+" : "−") + Math.abs(delta) + " 🪙";
  el.className = "end-money " + (delta > 0 ? "win" : "lose");
  $("endBalance").textContent = money;
}

function playerWins() {
  if (game.state === "over") return;
  endGame();
  money += game.pot;
  saveMoney();
  $("endEmoji").textContent = "🎉";
  $("endText").textContent = "Вы выиграли!";
  showEndMoney(game.pot - game.bet);
  $("endOverlay").classList.remove("hidden");
  sndWin();
  speak("Поздравляем! Вы выиграли!");
  confetti();
}

function botWins(bot) {
  if (game.state === "over") return;
  endGame();
  $("endEmoji").textContent = "😊";
  $("endText").textContent = `Выиграл${bot.f ? "а" : ""} ${bot.name}. Повезёт в следующий раз!`;
  showEndMoney(-game.bet);
  $("endOverlay").classList.remove("hidden");
  sndLose();
}

function confetti() {
  const colors = ["#8d55c4", "#e8a94f", "#e58fb1", "#7ab7e0", "#9ac37a", "#ffd98a"];
  for (let i = 0; i < 80; i++) {
    const el = document.createElement("div");
    el.className = "confetti";
    el.style.left = rand(100) + "vw";
    el.style.background = colors[rand(colors.length)];
    el.style.animationDuration = 2.2 + Math.random() * 2 + "s";
    el.style.animationDelay = Math.random() * 0.8 + "s";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 5500);
  }
}

/* ================= ПАУЗА / ВЫХОД ================= */

function setPaused(paused) {
  if (!game || game.state === "over") return;
  game.state = paused ? "paused" : "playing";
  $("btnPause").textContent = paused ? "▶" : "⏸";
  $("pausedBanner").classList.toggle("hidden", !paused);
  if (paused) {
    clearTimeout(game.timer);
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  } else {
    scheduleNext(1200);
  }
}

function exitToMenu() {
  if (game) { endGame(); game = null; }
  $("endOverlay").classList.add("hidden");
  $("exitOverlay").classList.add("hidden");
  $("boardOverlay").classList.add("hidden");
  $("gameScreen").classList.add("hidden");
  $("startScreen").classList.remove("hidden");
  syncMenu();
  releaseWakeLock();
}

/* ================= НЕ ГАСИТЬ ЭКРАН ================= */

let wakeLock = null;
async function requestWakeLock() {
  try { wakeLock = await navigator.wakeLock.request("screen"); } catch { /* не поддерживается */ }
}
function releaseWakeLock() {
  try { wakeLock && wakeLock.release(); } catch { /* уже снят */ }
  wakeLock = null;
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && game && game.state !== "over") requestWakeLock();
});

/* ================= СТАРТ ИГРЫ ================= */

function startGame() {
  // не хватает монет на ставку — в меню за подарком
  settings.bet = Math.max(1, Math.min(settings.bet, money));
  if (money < settings.bet || money < 1) { exitToMenu(); return; }

  newGame();
  money -= game.bet;
  saveMoney();

  $("startScreen").classList.add("hidden");
  $("gameScreen").classList.remove("hidden");
  $("endOverlay").classList.add("hidden");
  $("barrel").innerHTML = barrelSVG("–");
  $("potView").textContent = game.pot;
  $("btnPause").textContent = "⏸";
  $("pausedBanner").classList.add("hidden");
  renderBots();
  renderCards();
  updateTop();
  requestWakeLock();
  ac(); // разблокируем звук по жесту пользователя
  speak("Игра начинается!");
  scheduleNext(2500);
}

/* ================= ТАБЛО ЧИСЕЛ ================= */

function showBoard() {
  const grid = $("boardGrid");
  grid.innerHTML = "";
  for (let n = 1; n <= 90; n++) {
    const el = document.createElement("span");
    el.textContent = n;
    if (game.drawn.has(n)) el.classList.add("drawn");
    if (n === game.current) el.classList.add("cur");
    grid.appendChild(el);
  }
  setPaused(true);
  $("boardOverlay").classList.remove("hidden");
}

/* ================= МЕНЮ: БАЛАНС И СТАВКА ================= */

function syncMenu() {
  settings.bet = Math.max(1, Math.min(settings.bet, Math.max(1, money)));
  $("menuBalance").textContent = money;
  $("betValue").textContent = settings.bet;
  $("potPreview").textContent = settings.bet * PLAYERS;
  $("btnGift").classList.toggle("hidden", money >= 5);
  $("btnPlay").disabled = money < 1;
}

/* ================= НАСТРОЙКИ UI ================= */

function bindSegmented(id, key, parse) {
  const el = $(id);
  const sync = () => {
    el.querySelectorAll("button").forEach((b) =>
      b.classList.toggle("on", parse(b.dataset.v) === settings[key]));
  };
  el.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    settings[key] = parse(b.dataset.v);
    saveSettings();
    sync();
  });
  sync();
}

function bindToggle(id, key) {
  const el = $(id);
  const sync = () => el.classList.toggle("on", settings[key]);
  el.addEventListener("click", () => {
    settings[key] = !settings[key];
    saveSettings();
    sync();
  });
  sync();
}

/* ================= ИНИЦИАЛИЗАЦИЯ ================= */

function init() {
  bindSegmented("setCards", "cards", Number);
  bindSegmented("setSpeed", "speed", String);
  bindToggle("setVoice", "voice");
  bindToggle("setSound", "sound");
  bindToggle("setHints", "hints");

  // логотип-бочонок и ставка
  $("menuBarrel").innerHTML = barrelSVG(90);
  document.querySelectorAll(".tile").forEach((t) => {
    t.addEventListener("click", () => {
      settings.bet += +t.dataset.d;
      saveSettings();
      syncMenu();
      sndChip();
    });
  });
  $("btnGift").addEventListener("click", () => {
    money += 100;
    saveMoney();
    syncMenu();
    sndWin();
  });
  syncMenu();

  $("btnPlay").addEventListener("click", startGame);
  $("btnAgain").addEventListener("click", startGame);
  $("btnMenu").addEventListener("click", exitToMenu);

  $("btnPause").addEventListener("click", () => setPaused(game && game.state === "playing"));
  $("btnExit").addEventListener("click", () => {
    setPaused(true);
    $("exitOverlay").classList.remove("hidden");
  });
  $("btnExitNo").addEventListener("click", () => {
    $("exitOverlay").classList.add("hidden");
    setPaused(false);
  });
  $("btnExitYes").addEventListener("click", exitToMenu);

  $("btnBoard").addEventListener("click", showBoard);
  $("btnBoardClose").addEventListener("click", () => {
    $("boardOverlay").classList.add("hidden");
    setPaused(false);
  });

  // повторить число по нажатию на бочонок
  $("barrel").addEventListener("click", () => {
    if (game && game.current !== null) speak(String(game.current));
  });

  $("cards").addEventListener("click", (e) => {
    const cell = e.target.closest(".cell[data-num]");
    if (cell) onCellTap(cell);
  });

  // офлайн-режим
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => { /* офлайн-кэш недоступен */ });
  }
}

init();
