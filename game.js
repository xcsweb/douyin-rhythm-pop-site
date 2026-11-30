(function () {
  "use strict";

  var NOTES = window.RHYTHM_NOTES;

  var STACK_MAX = 8;
  var TRAVEL_BEATS = 4;
  var NORMAL_BEAT = 0.62;
  var TUTORIAL_BEAT = 1.05;
  var TUTORIAL_ROWS = 3;
  var TUTORIAL_COLOR = 2;
  var TEMPO_RAMP = 0.96;
  var PERFECT_WINDOW = 0.13;
  var MISS_GRACE = 0.18;
  var SCORE_PERFECT = 100;
  var SCORE_GOOD = 50;

  var BEST_KEY = "rhythmpop.best.v2";
  var TUTORIAL_KEY = "rhythmpop.tutorial.v1";

  var audio = new window.RhythmAudio();

  var dom = {
    app: document.getElementById("app"),
    lane: document.getElementById("lane"),
    stackBars: document.getElementById("stackBars"),
    hitLine: document.getElementById("hitLine"),
    keys: document.getElementById("keys"),
    fx: document.getElementById("fx"),
    score: document.getElementById("score"),
    combo: document.getElementById("combo"),
    bestHud: document.getElementById("bestHud"),
    mute: document.getElementById("mute"),
    muteIcon: document.getElementById("muteIcon"),
    start: document.getElementById("start"),
    startBtn: document.getElementById("startBtn"),
    bestMenu: document.getElementById("bestMenu"),
    over: document.getElementById("over"),
    overScore: document.getElementById("overScore"),
    overCombo: document.getElementById("overCombo"),
    overBest: document.getElementById("overBest"),
    newBest: document.getElementById("newBest"),
    retry: document.getElementById("retry")
  };

  var state = {
    playing: false,
    score: 0,
    combo: 0,
    maxCombo: 0,
    best: readNumber(BEST_KEY),
    stack: 0,
    rows: [],
    cues: [],
    rowSeq: 0,
    nextBeatAt: 0,
    interval: NORMAL_BEAT,
    tutorial: false,
    tutorialSpawned: 0,
    tutorialResolved: 0,
    laneH: 240,
    hiddenAt: 0,
    lastColor: -1,
    keys: []
  };

  function readNumber(key) {
    try {
      return Number(localStorage.getItem(key)) || 0;
    } catch (err) {
      return 0;
    }
  }

  function writeNumber(key, value) {
    try {
      localStorage.setItem(key, String(value));
    } catch (err) {
      /* 忽略存储失败 */
    }
  }

  function tutorialDone() {
    try {
      return localStorage.getItem(TUTORIAL_KEY) === "1";
    } catch (err) {
      return false;
    }
  }

  function markTutorialDone() {
    try {
      localStorage.setItem(TUTORIAL_KEY, "1");
    } catch (err) {
      /* 忽略存储失败 */
    }
  }

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /* ---------- 构建 ---------- */
  function buildKeys() {
    NOTES.forEach(function (note, index) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key";
      btn.dataset.index = String(index);
      btn.style.setProperty("--c", note.color);
      btn.setAttribute("aria-label", "音键 " + note.name + "，符号 " + note.symbol);

      var arrow = document.createElement("span");
      arrow.className = "key-arrow";
      arrow.textContent = "▼";

      var sym = document.createElement("span");
      sym.className = "key-sym";
      sym.textContent = note.symbol;

      btn.appendChild(arrow);
      btn.appendChild(sym);
      state.keys.push(btn);
      dom.keys.appendChild(btn);
    });
  }

  function measureLane() {
    state.laneH = dom.lane.clientHeight || 240;
  }

  function renderHud() {
    dom.score.textContent = state.score;
    dom.combo.textContent = state.combo;
    dom.bestHud.textContent = state.best;
  }

  function renderBest() {
    dom.bestHud.textContent = state.best;
    dom.bestMenu.textContent = state.best;
  }

  function setMutedUi() {
    dom.mute.classList.toggle("is-off", audio.muted);
    dom.mute.setAttribute("aria-pressed", audio.muted ? "true" : "false");
  }

  /* ---------- 节奏数据 ---------- */
  function pickColor() {
    var c = Math.floor(Math.random() * NOTES.length);
    if (c === state.lastColor) {
      c = (c + 1 + Math.floor(Math.random() * (NOTES.length - 1))) % NOTES.length;
    }
    state.lastColor = c;
    return c;
  }

  function nextColor() {
    if (state.tutorial && state.tutorialSpawned < TUTORIAL_ROWS) {
      state.tutorialSpawned++;
      state.lastColor = TUTORIAL_COLOR;
      return TUTORIAL_COLOR;
    }
    return pickColor();
  }

  function addRow(color, arriveAt, spawnAt) {
    var note = NOTES[color];
    var el = document.createElement("div");
    el.className = "row";
    el.style.setProperty("--c", note.color);
    el.style.visibility = "hidden";
    for (var i = 0; i < 3; i++) {
      var sym = document.createElement("span");
      sym.className = "row-sym";
      sym.textContent = note.symbol;
      el.appendChild(sym);
    }
    dom.lane.appendChild(el);

    var row = {
      color: color,
      el: el,
      done: false,
      arriveAt: arriveAt,
      spawnAt: spawnAt,
      h: el.offsetHeight || 34
    };
    state.rows.push(row);
    state.cues.push({ at: arriveAt, row: row });
    return row;
  }

  function targetRow() {
    var target = null;
    for (var i = 0; i < state.rows.length; i++) {
      var row = state.rows[i];
      if (row.done) continue;
      if (!target || row.arriveAt < target.arriveAt) target = row;
    }
    return target;
  }

  /* ---------- 击打线与堆积 ---------- */
  function pulseLine(strong) {
    var el = dom.hitLine;
    el.classList.remove("is-beat", "is-hit");
    void el.offsetWidth;
    el.classList.add(strong ? "is-hit" : "is-beat");
  }

  function pushStack() {
    state.stack++;
    var bar = document.createElement("div");
    bar.className = "stack-bar";
    dom.stackBars.appendChild(bar);
  }

  function clearStack() {
    state.stack = 0;
    dom.stackBars.innerHTML = "";
  }

  function bumpCombo() {
    dom.combo.classList.remove("bump");
    void dom.combo.offsetWidth;
    dom.combo.classList.add("bump");
  }

  /* ---------- 教学 ---------- */
  function updateTutorialArrow() {
    state.keys.forEach(function (btn, index) {
      btn.classList.toggle("is-target", state.playing && state.tutorial && index === TUTORIAL_COLOR);
    });
  }

  function hideArrow() {
    state.keys.forEach(function (btn) {
      btn.classList.remove("is-target");
    });
  }

  function endTutorial() {
    state.tutorial = false;
    markTutorialDone();
    hideArrow();
  }

  function resolveTutorialRow() {
    if (!state.tutorial) return;
    state.tutorialResolved++;
    if (state.tutorialResolved >= TUTORIAL_ROWS) endTutorial();
  }

  /* ---------- 命中与漏拍 ---------- */
  function removeRow(row) {
    row.done = true;
    var index = state.rows.indexOf(row);
    if (index >= 0) state.rows.splice(index, 1);
  }

  function flyNotes(row) {
    var rect = row.el.getBoundingClientRect();
    var note = NOTES[row.color];
    for (var i = 0; i < 5; i++) {
      var el = document.createElement("span");
      el.className = "fx-note";
      el.textContent = note.symbol;
      el.style.left = rect.left + rect.width * (0.14 + Math.random() * 0.72) + "px";
      el.style.top = rect.top + rect.height / 2 + "px";
      el.style.color = note.color;
      el.style.setProperty("--dx", Math.round((Math.random() * 2 - 1) * 30) + "px");
      el.style.animationDelay = i * 22 + "ms";
      el.addEventListener("animationend", function () {
        this.remove();
      });
      dom.fx.appendChild(el);
    }
  }

  function clearRow(row) {
    var el = row.el;
    var base = el.style.transform || "translate3d(0,0,0)";
    removeRow(row);
    el.style.zIndex = "3";
    try {
      var anim = el.animate(
        [
          { transform: base, opacity: 1 },
          { transform: "translate3d(0,-84px,0) scale(0.9)", opacity: 0 }
        ],
        { duration: 300, easing: "cubic-bezier(0.2, 0.8, 0.3, 1)" }
      );
      anim.onfinish = function () {
        el.remove();
      };
    } catch (err) {
      el.remove();
    }
  }

  function missRow(row) {
    if (row.done) return;
    removeRow(row);
    row.el.classList.add("is-miss");
    var el = row.el;
    setTimeout(function () {
      el.remove();
    }, 320);

    state.combo = 0;
    audio.playMiss();
    pushStack();
    resolveTutorialRow();
    easeTempo();
    renderHud();

    if (state.stack >= STACK_MAX) gameOver();
  }

  function pressKey(index) {
    if (!state.playing) return;
    var target = targetRow();
    var now = audio.now();
    var canHit =
      target &&
      target.color === index &&
      now >= target.spawnAt &&
      now <= target.arriveAt + MISS_GRACE;

    if (!canHit) {
      audio.playKey(index);
      wiggleKey(index);
      return;
    }

    var offset = now - target.arriveAt;
    var perfect = Math.abs(offset) <= PERFECT_WINDOW;
    state.score += perfect ? SCORE_PERFECT : SCORE_GOOD;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;

    flyNotes(target);
    clearRow(target);
    audio.playHit(index, perfect);
    pulseLine(true);
    resolveTutorialRow();
    easeTempo();
    bumpCombo();
    renderHud();
  }

  function wiggleKey(index) {
    var btn = state.keys[index];
    if (!btn) return;
    btn.classList.remove("is-wrong");
    void btn.offsetWidth;
    btn.classList.add("is-wrong");
  }

  /* ---------- 主循环 ---------- */
  function spawnBeats(now) {
    var guard = 0;
    while (now >= state.nextBeatAt && guard < 4) {
      guard++;
      var beatAt = state.nextBeatAt;
      var arriveAt = beatAt + TRAVEL_BEATS * state.interval;
      addRow(nextColor(), arriveAt, beatAt);
      state.nextBeatAt += state.interval;
    }
  }

  function fireCues(now) {
    for (var i = state.cues.length - 1; i >= 0; i--) {
      var cue = state.cues[i];
      if (now < cue.at) continue;
      state.cues.splice(i, 1);
      pulseLine(false);
      if (cue.row && !cue.row.done) audio.playBeat(cue.row.color);
    }
  }

  function checkMisses(now) {
    for (var i = state.rows.length - 1; i >= 0; i--) {
      var row = state.rows[i];
      if (!row.done && now > row.arriveAt + MISS_GRACE) missRow(row);
    }
  }

  function paintRows(now) {
    var laneH = state.laneH;
    for (var i = 0; i < state.rows.length; i++) {
      var row = state.rows[i];
      if (row.done) continue;
      var duration = row.arriveAt - row.spawnAt;
      if (duration <= 0) continue;
      var progress = (now - row.spawnAt) / duration;
      if (progress < 0) {
        row.el.style.visibility = "hidden";
        continue;
      }
      row.el.style.visibility = "visible";
      var y = progress * laneH - row.h;
      row.el.style.transform = "translate3d(0," + y.toFixed(2) + "px,0)";
      row.el.style.opacity = progress > 1 ? String(clamp(1 - (progress - 1) * 4, 0, 1)) : "1";
    }
  }

  function easeTempo() {
    if (state.interval > NORMAL_BEAT) {
      state.interval = Math.max(NORMAL_BEAT, state.interval * TEMPO_RAMP);
    }
  }

  function loop() {
    if (state.playing) {
      var now = audio.now();
      spawnBeats(now);
      fireCues(now);
      checkMisses(now);
      paintRows(now);
    }
    requestAnimationFrame(loop);
  }

  /* ---------- 流程 ---------- */
  function resetRound() {
    state.rows.forEach(function (row) {
      row.el.remove();
    });
    state.rows = [];
    state.cues = [];
    state.score = 0;
    state.combo = 0;
    state.maxCombo = 0;
    state.stack = 0;
    dom.lane.innerHTML = "";
    dom.stackBars.innerHTML = "";
    hideArrow();
  }

  function startGame() {
    audio.resume();
    resetRound();

    state.playing = true;
    state.tutorial = !tutorialDone();
    state.tutorialSpawned = 0;
    state.tutorialResolved = 0;
    state.lastColor = -1;
    state.interval = state.tutorial ? TUTORIAL_BEAT : NORMAL_BEAT;

    dom.start.classList.add("hidden");
    dom.over.classList.add("hidden");
    dom.newBest.classList.add("hidden");
    dom.app.classList.remove("is-shake");

    measureLane();
    renderBest();
    renderHud();

    var t0 = audio.now() + 0.5;
    state.nextBeatAt = t0;

    for (var k = 1; k <= TUTORIAL_ROWS; k++) {
      var arriveAt = t0 + k * state.interval;
      addRow(nextColor(), arriveAt, arriveAt - TRAVEL_BEATS * state.interval);
    }

    updateTutorialArrow();
  }

  function gameOver() {
    if (!state.playing) return;
    state.playing = false;
    audio.playMiss();

    var isNew = state.score > state.best;
    if (isNew) {
      state.best = state.score;
      writeNumber(BEST_KEY, state.best);
    }

    dom.overScore.textContent = state.score;
    dom.overCombo.textContent = state.maxCombo;
    dom.overBest.textContent = state.best;
    dom.newBest.classList.toggle("hidden", !isNew);
    renderBest();
    hideArrow();

    dom.app.classList.remove("is-shake");
    void dom.app.offsetWidth;
    dom.app.classList.add("is-shake");

    setTimeout(function () {
      if (!state.playing) dom.over.classList.remove("hidden");
    }, 380);
  }

  document.addEventListener("visibilitychange", function () {
    if (!state.playing) return;
    var now = audio.now();
    if (document.hidden) {
      state.hiddenAt = now;
      return;
    }
    if (state.hiddenAt) {
      var delta = Math.max(0, now - state.hiddenAt);
      state.hiddenAt = 0;
      state.nextBeatAt += delta;
      state.rows.forEach(function (row) {
        row.spawnAt += delta;
        row.arriveAt += delta;
      });
      state.cues.forEach(function (cue) {
        cue.at += delta;
      });
      audio.resume();
    }
  });

  /* ---------- 输入 ---------- */
  function bindInput() {
    state.keys.forEach(function (btn) {
      var index = Number(btn.dataset.index);
      btn.addEventListener("pointerdown", function (e) {
        e.preventDefault();
        btn.classList.add("is-down");
        pressKey(index);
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

    var keymap = { a: 0, s: 1, d: 2, f: 3, g: 4, "1": 0, "2": 1, "3": 2, "4": 3, "5": 4 };

    window.addEventListener("keydown", function (e) {
      if (e.repeat) return;
      var index = keymap[e.key.toLowerCase()];
      if (index === undefined) return;
      e.preventDefault();
      state.keys[index].classList.add("is-down");
      pressKey(index);
    });

    window.addEventListener("keyup", function (e) {
      var index = keymap[e.key.toLowerCase()];
      if (index !== undefined) state.keys[index].classList.remove("is-down");
    });
  }

  function bindUi() {
    dom.mute.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      audio.setMuted(!audio.muted);
      setMutedUi();
      if (!audio.muted) audio.playKey(2);
    });

    dom.startBtn.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      startGame();
    });

    dom.retry.addEventListener("click", function () {
      audio.ensure();
      audio.resume();
      startGame();
    });
  }

  function init() {
    buildKeys();
    bindInput();
    bindUi();
    measureLane();
    window.addEventListener("resize", measureLane);
    setMutedUi();
    renderBest();
    renderHud();
    requestAnimationFrame(loop);
  }

  init();
  window.__rhythmpop = state;
})();
