(function () {
  "use strict";

  var COLS = 5;
  var ROWS = 7;
  var BOTTOM = ROWS - 1;
  var NOTES = window.RHYTHM_NOTES;
  var BEST_KEY = "rhythmpop.best";

  var MODES = {
    practice: { label: "练习", count: 2, factor: 1.15, cues: "pre" },
    standard: { label: "标准", count: 2, factor: 1, cues: "hot" },
    master: { label: "大师", count: 3, factor: 0.82, cues: "none" }
  };

  var BASE_BEAT = 0.9;
  var MIN_BEAT = 0.42;
  var STEP_SCORE = 150;
  var STEP_TIME = 0.03;

  var audio = new window.RhythmAudio();

  var dom = {
    app: document.getElementById("app"),
    board: document.getElementById("board"),
    keys: document.getElementById("keys"),
    fx: document.getElementById("fx"),
    score: document.getElementById("score"),
    combo: document.getElementById("combo"),
    bpm: document.getElementById("bpm"),
    mute: document.getElementById("mute"),
    muteIcon: document.getElementById("muteIcon"),
    judgeGlow: document.getElementById("judgeGlow"),
    toast: document.getElementById("toast"),
    menu: document.getElementById("menu"),
    over: document.getElementById("over"),
    bestMenu: document.getElementById("bestMenu"),
    overScore: document.getElementById("overScore"),
    overCombo: document.getElementById("overCombo"),
    overBest: document.getElementById("overBest"),
    newBest: document.getElementById("newBest"),
    retry: document.getElementById("retry"),
    back: document.getElementById("back")
  };

  var state = {
    mode: "standard",
    playing: false,
    score: 0,
    combo: 0,
    maxCombo: 0,
    best: readBest(),
    grid: [],
    cells: [],
    keys: [],
    nextBeatAt: 0,
    beatIndex: 0,
    interval: BASE_BEAT,
    tickScheduled: false,
    hiddenAt: 0,
    toastTimer: 0
  };

  function readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (err) {
      return 0;
    }
  }

  function writeBest(value) {
    try {
      localStorage.setItem(BEST_KEY, String(value));
    } catch (err) {
      /* 忽略存储失败 */
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function shuffled(list) {
    var arr = list.slice();
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function buildBoard() {
    var frag = document.createDocumentFragment();
    for (var r = 0; r < ROWS; r++) {
      state.grid[r] = [];
      state.cells[r] = [];
      for (var c = 0; c < COLS; c++) {
        var cell = document.createElement("div");
        cell.className = "cell" + (r === BOTTOM ? " cell--judge" : "");
        cell.dataset.row = r;
        cell.dataset.col = c;
        state.grid[r][c] = null;
        state.cells[r][c] = cell;
        frag.appendChild(cell);
      }
    }
    dom.board.appendChild(frag);
  }

  function buildKeys() {
    var frag = document.createDocumentFragment();
    NOTES.forEach(function (note, index) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key";
      btn.dataset.index = index;
      btn.setAttribute("aria-label", "按键 " + note.name + "，音高 " + note.freq + " 赫兹");
      btn.style.setProperty("--kc", note.color);
      var name = document.createElement("span");
      name.className = "key-note";
      name.textContent = note.name;
      var dot = document.createElement("span");
      dot.className = "key-dot";
      btn.appendChild(name);
      btn.appendChild(dot);
      state.keys.push(btn);
      frag.appendChild(btn);
    });
    dom.keys.appendChild(frag);
  }

  function setMutedUi() {
    dom.mute.classList.toggle("is-off", audio.muted);
    dom.mute.setAttribute("aria-pressed", audio.muted ? "true" : "false");
  }

  function showToast(message, duration) {
    dom.toast.textContent = message;
    dom.toast.classList.add("is-show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      dom.toast.classList.remove("is-show");
    }, duration || 1100);
  }

  function renderHud() {
    dom.score.textContent = state.score;
    dom.combo.textContent = state.combo;
    dom.combo.classList.remove("bump");
    void dom.combo.offsetWidth;
    dom.combo.classList.add("bump");
    dom.bpm.textContent = Math.round(60 / state.interval);
  }

  function renderBest() {
    dom.bestMenu.textContent = state.best;
  }

  function beatInterval() {
    var cfg = MODES[state.mode] || MODES.standard;
    var raw = BASE_BEAT * cfg.factor - Math.floor(state.score / STEP_SCORE) * STEP_TIME;
    return clamp(raw, MIN_BEAT, 2);
  }

  function makeCard(color) {
    var el = document.createElement("div");
    el.className = "card c" + color + " is-new";
    el.setAttribute("aria-hidden", "true");
    return { color: color, el: el, row: -1, col: -1, missed: false };
  }

  function placeCard(card, row, col) {
    state.grid[row][col] = card;
    card.row = row;
    card.col = col;
    state.cells[row][col].appendChild(card.el);
  }

  function clearBoard() {
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var card = state.grid[r][c];
        if (card) {
          card.el.remove();
          state.grid[r][c] = null;
        }
      }
    }
    dom.judgeGlow.classList.remove("is-hot", "is-pre");
    dom.app.classList.remove("is-shake");
  }

  function spawnRow() {
    var free = [];
    for (var c = 0; c < COLS; c++) {
      if (!state.grid[0][c]) free.push(c);
    }
    if (!free.length) return false;
    var count = Math.min(MODES[state.mode].count, free.length);
    var cols = shuffled(free).slice(0, count);
    var colors = shuffled([0, 1, 2, 3, 4]).slice(0, count);
    for (var i = 0; i < count; i++) {
      placeCard(makeCard(colors[i]), 0, cols[i]);
    }
    return true;
  }

  function settleMisses() {
    var colors = [];
    for (var c = 0; c < COLS; c++) {
      var card = state.grid[BOTTOM][c];
      if (card && !card.missed) {
        card.missed = true;
        card.el.classList.add("is-missed");
        if (colors.indexOf(card.color) === -1) colors.push(card.color);
      }
    }
    return colors;
  }

  function shiftDown() {
    for (var r = BOTTOM; r >= 1; r--) {
      for (var c = 0; c < COLS; c++) {
        var card = state.grid[r - 1][c];
        if (card && !state.grid[r][c]) {
          state.grid[r - 1][c] = null;
          placeCard(card, r, c);
        }
      }
    }
  }

  function rowHasAny(row) {
    for (var c = 0; c < COLS; c++) {
      if (state.grid[row][c]) return true;
    }
    return false;
  }

  function hasPending(row) {
    for (var c = 0; c < COLS; c++) {
      var card = state.grid[row][c];
      if (card && !card.missed) return true;
    }
    return false;
  }

  function refreshHints() {
    var cues = MODES[state.mode].cues;
    for (var r = 0; r < ROWS; r++) {
      for (var c = 0; c < COLS; c++) {
        var card = state.grid[r][c];
        if (card) card.el.classList.toggle("is-pre", cues === "pre" && r === BOTTOM - 1);
      }
    }
    dom.judgeGlow.classList.toggle("is-pre", cues === "pre" && rowHasAny(BOTTOM - 1));
    dom.judgeGlow.classList.toggle("is-hot", cues === "hot" && hasPending(BOTTOM));
  }

  function startGame(mode) {
    if (!MODES[mode]) mode = "standard";
    audio.resume();
    state.mode = mode;
    state.playing = true;
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.beatIndex = 0;
    state.hiddenAt = 0;
    state.tickScheduled = false;
    state.interval = beatInterval();
    clearBoard();
    dom.menu.classList.add("hidden");
    dom.over.classList.add("hidden");
    dom.newBest.classList.add("hidden");
    state.nextBeatAt = audio.now() + state.interval;
    spawnRow();
    refreshHints();
    renderHud();
    renderBest();
    showToast(MODES[mode].label + "模式 · 开始", 900);
  }

  function gameOver() {
    if (!state.playing) return;
    state.playing = false;
    audio.playMiss();
    var isNew = state.score > state.best && state.score > 0;
    if (isNew) {
      state.best = state.score;
      writeBest(state.best);
    }
    dom.overScore.textContent = state.score;
    dom.overCombo.textContent = state.maxCombo;
    dom.overBest.textContent = state.best;
    dom.bestMenu.textContent = state.best;
    dom.newBest.classList.toggle("hidden", !isNew);
    dom.judgeGlow.classList.remove("is-hot", "is-pre");
    dom.app.classList.remove("is-shake");
    void dom.app.offsetWidth;
    dom.app.classList.add("is-shake");
    setTimeout(function () {
      if (!state.playing) dom.over.classList.remove("hidden");
    }, 420);
  }

  function loop() {
    if (state.playing) {
      var now = audio.now();
      var guard = 0;
      while (state.playing && now >= state.nextBeatAt && guard < 3) {
        guard++;
        processBeat();
      }
      if (state.playing && !state.tickScheduled && state.nextBeatAt - now < 0.14) {
        audio.tickAt(state.nextBeatAt, state.beatIndex % 4 === 0);
        state.tickScheduled = true;
      }
    }
    requestAnimationFrame(loop);
  }

  function processBeat() {
    state.beatIndex++;
    var missed = settleMisses();
    if (missed.length) {
      state.combo = 0;
      audio.playMiss();
      missed.forEach(flashKey);
      renderHud();
      showToast("漏拍 · 连击中断", 800);
    }
    shiftDown();
    if (!spawnRow()) {
      gameOver();
      return;
    }
    state.interval = beatInterval();
    state.nextBeatAt += state.interval;
    state.tickScheduled = false;
    dom.bpm.textContent = Math.round(60 / state.interval);
    refreshHints();
  }

  document.addEventListener("visibilitychange", function () {
    if (!state.playing) return;
    if (document.hidden) {
      state.hiddenAt = audio.now();
    } else if (state.hiddenAt) {
      state.nextBeatAt += Math.max(0, audio.now() - state.hiddenAt);
      state.hiddenAt = 0;
      state.tickScheduled = false;
      audio.resume();
    }
  });

  /* ---------- 输入 ---------- */
  var KEYMAP = { a: 0, s: 1, d: 2, f: 3, g: 4, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4 };

  function removeCard(card) {
    state.grid[card.row][card.col] = null;
    card.el.remove();
  }

  function flashKey(index) {
    var el = state.keys[index];
    if (!el) return;
    el.classList.remove("is-miss");
    void el.offsetWidth;
    el.classList.add("is-miss");
    setTimeout(function () {
      el.classList.remove("is-miss");
    }, 540);
  }

  function pressKey(index) {
    if (!state.playing) return;
    audio.playKey(index);
    var keyEl = state.keys[index];
    if (keyEl) {
      var kr = keyEl.getBoundingClientRect();
      noteTrail(kr.left + kr.width / 2, kr.top + kr.height * 0.3, NOTES[index].color);
    }
    var cleared = 0;
    for (var c = 0; c < COLS; c++) {
      var card = state.grid[BOTTOM][c];
      if (!card || card.color !== index) continue;
      var rect = card.el.getBoundingClientRect();
      removeCard(card);
      burst(rect, NOTES[index].color);
      var value = Math.round(10 * (1 + state.combo * 0.1));
      state.score += value;
      scorePop(rect, NOTES[index].color, "+" + value, state.combo >= 5);
      state.combo++;
      if (state.combo > state.maxCombo) state.maxCombo = state.combo;
      cleared++;
    }
    if (!cleared) return;
    audio.playClear(state.combo);
    renderHud();
    refreshHints();
  }

  function bindKeys() {
    state.keys.forEach(function (btn) {
      var idx = Number(btn.dataset.index);
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        btn.classList.add("is-down");
        pressKey(idx);
      });
      btn.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });
    });

    function releaseAll() {
      state.keys.forEach(function (btn) {
        btn.classList.remove("is-down");
      });
    }
    window.addEventListener("pointerup", releaseAll);
    window.addEventListener("pointercancel", releaseAll);
    window.addEventListener("blur", releaseAll);

    window.addEventListener("keydown", function (e) {
      if (e.repeat) return;
      var idx = KEYMAP[e.key.toLowerCase()];
      if (idx === undefined) return;
      e.preventDefault();
      state.keys[idx].classList.add("is-down");
      pressKey(idx);
    });
    window.addEventListener("keyup", function (e) {
      var idx = KEYMAP[e.key.toLowerCase()];
      if (idx !== undefined) state.keys[idx].classList.remove("is-down");
    });
  }

  /* ---------- 特效 ---------- */
  function fxEl(className, x, y, color) {
    var el = document.createElement("div");
    el.className = className;
    el.style.left = x + "px";
    el.style.top = y + "px";
    if (color) el.style.setProperty("--sc", color);
    el.addEventListener("animationend", function () {
      el.remove();
    });
    dom.fx.appendChild(el);
    return el;
  }

  function burst(rect, color) {
    for (var i = 0; i < 4; i++) {
      var size = 6 + Math.random() * 8;
      var el = fxEl(
        "shard",
        rect.left + rect.width * (0.2 + Math.random() * 0.6),
        rect.top + rect.height * (0.2 + Math.random() * 0.6),
        color
      );
      el.style.width = size + "px";
      el.style.height = size + "px";
      el.style.setProperty("--dx", Math.round((Math.random() * 2 - 1) * 72) + "px");
      el.style.setProperty("--dy", Math.round((Math.random() * -1.1 + 0.25) * 72) + "px");
      el.style.setProperty("--rot", Math.round((Math.random() * 2 - 1) * 300) + "deg");
    }
  }

  function scorePop(rect, color, text, big) {
    var el = fxEl("score-pop", rect.left + rect.width / 2, rect.top + rect.height / 2, color);
    el.textContent = text;
    el.style.setProperty("--fs", (big ? 23 : 18) + "px");
  }

  function noteTrail(x, y, color) {
    var el = fxEl("note-trail", x, y, color);
    el.textContent = "♪";
  }

  /* ---------- 面板 ---------- */
  function bindUi() {
    dom.mute.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      audio.setMuted(!audio.muted);
      setMutedUi();
      if (!audio.muted) audio.playKey(2);
    });

    Array.prototype.forEach.call(document.querySelectorAll(".mode-btn"), function (btn) {
      btn.addEventListener("click", function () {
        startGame(btn.dataset.mode);
      });
    });

    dom.retry.addEventListener("click", function () {
      startGame(state.mode);
    });

    dom.back.addEventListener("click", function () {
      state.playing = false;
      state.score = 0;
      state.combo = 0;
      clearBoard();
      dom.over.classList.add("hidden");
      dom.menu.classList.remove("hidden");
      renderHud();
      renderBest();
    });
  }

  function init() {
    buildBoard();
    buildKeys();
    bindKeys();
    bindUi();
    setMutedUi();
    renderBest();
    requestAnimationFrame(loop);
  }

  init();
  window.__rhythmState = state;
})();


