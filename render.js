(function () {
  "use strict";

  /* ===================== 设计空间 ===================== */
  var W = 390, H = 844, WATER = 664, KEY_H = 104;
  var LANES = [48.75, 146.25, 243.75, 341.25];

  var PRESETS = {
    neon: {
      key: "neon", name: "霓虹夜雨",
      bg: [2, 3, 9], bg2: [5, 7, 20], deep: [10, 14, 40], water: [10, 52, 86],
      c1: [0, 238, 255], c2: [255, 45, 200], c3: [160, 255, 80], c4: [150, 90, 255],
      warm: [255, 190, 120], glow: [90, 255, 255], style: "rain"
    },
    deep: {
      key: "deep", name: "深海底光",
      bg: [1, 3, 9], bg2: [3, 8, 24], deep: [6, 16, 42], water: [8, 46, 72],
      c1: [0, 228, 214], c2: [80, 96, 255], c3: [120, 255, 205], c4: [170, 80, 255],
      warm: [130, 255, 230], glow: [120, 255, 240], style: "plankton"
    },
    magma: {
      key: "magma", name: "赤色岩浆",
      bg: [8, 2, 8], bg2: [24, 5, 16], deep: [42, 8, 20], water: [88, 14, 26],
      c1: [255, 92, 40], c2: [255, 28, 96], c3: [255, 196, 60], c4: [255, 70, 190],
      warm: [255, 200, 130], glow: [255, 120, 70], style: "ember"
    },
    tree: {
      key: "tree", name: "神树",
      bg: [3, 7, 8], bg2: [6, 15, 14], deep: [8, 26, 22], water: [12, 44, 34],
      c1: [255, 206, 120], c2: [120, 235, 255], c3: [150, 255, 170], c4: [255, 246, 210],
      warm: [255, 232, 180], glow: [255, 220, 150], style: "ritual"
    }
  };

  var SECTION_TINTS = [
    [0, 220, 255], [60, 100, 255], [255, 40, 200], [255, 190, 255], [30, 140, 190]
  ];

  function rgb(c) { return "rgb(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + ")"; }
  function rgba(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function clonep(p) {
    var o = {};
    for (var k in p) o[k] = Array.isArray(p[k]) ? p[k].slice() : p[k];
    return o;
  }

  var palette = clonep(PRESETS.neon);
  var target = clonep(PRESETS.neon);

  /* ===================== 画布 ===================== */
  var canvas = null, ctx = null, wrap = null, uiEl = null;
  var cssW = 390, cssH = 844, dpr = 1, scale = 1, ox = 0, oy = 0;
  var isMobile = matchMedia("(max-width: 720px)").matches || navigator.maxTouchPoints > 1;
  var dprCap = isMobile ? 1.0 : 2;
  var quality = 1;
  var glowSprite = null;

  /* ===================== 运行时状态 ===================== */
  var particles = [], splashes = [];
  var keyFlash = [0, 0, 0, 0];
  var flash = 0, camPulse = 0, shake = 0, waveLag = 0;
  var tAnim = 0, lowV = 0, spawnAcc = 0;
  var bpm = 100, songT = 0, playing = false, paused = false;
  var notes = [], showKeys = false;
  var tapMode = false, cards = null;
  var bursts = [];
  var spectrumData = null, rgbSplit = 0, tier = -1;
  var TAP_TINTS = [[0, 220, 255], [60, 100, 255], [255, 40, 200], [255, 190, 255]];
  var TREE_TINTS = [[120, 235, 255], [150, 255, 170], [255, 206, 120], [255, 246, 210]];
  var tapTheme = "neon";
  var treeTips = [];
  var skin = "river";
  var VP = { x: W / 2, y: 300 };
  var section = -1, sectionKick = 0, tintCol = SECTION_TINTS[0];
  var whiteFlash = 0;
  var degraded = false, fpsAcc = 0, fpsN = 0;

  function maxParticles() { return Math.round((isMobile ? 110 : 260) * quality); }

  function makeGlow() {
    glowSprite = document.createElement("canvas");
    glowSprite.width = glowSprite.height = 128;
    var g = glowSprite.getContext("2d");
    var rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    rg.addColorStop(0, "rgba(255,255,255,.95)");
    rg.addColorStop(0.35, "rgba(255,255,255,.42)");
    rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
  }

  function resize() {
    if (!canvas || !wrap) return;
    var r = wrap.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = Math.min(cssW / W, cssH / H);
    ox = (cssW - W * scale) / 2;
    oy = (cssH - H * scale) / 2;
    if (uiEl) uiEl.style.transform = "translate(" + ox + "px," + oy + "px) scale(" + scale + ")";
  }

  /* ===================== 粒子 ===================== */
  function laneColor(i) { return [palette.c1, palette.c2, palette.c3, palette.c4][i % 4]; }

  function spawnAmbient() {
    if (particles.length >= maxParticles()) return;
    var style = palette.style;
    var lane = (Math.random() * 4) | 0;
    var col = Math.random() < 0.55 ? laneColor(lane) : palette.glow;
    var p;
    if (tapMode && tapTheme === "tree") {
      p = {
        x: Math.random() * W, y: -14,
        vx: (Math.random() - 0.5) * 14, vy: 90 + Math.random() * 130,
        life: 2.2 + Math.random() * 2.4, size: 1 + Math.random() * 1.8,
        kind: "streak", layer: "ambient", bright: 0.62, trail: 0.055,
        col: Math.random() < 0.62 ? palette.c1 : palette.c4
      };
    } else if (tapMode) {
      p = {
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 10, vy: -3 - Math.random() * 12,
        life: 3 + Math.random() * 5, size: 0.6 + Math.random() * 1.5,
        kind: "dust", layer: "ambient", col: col
      };
    } else if (style === "rain") {
      p = { x: Math.random() * W, y: -10 + Math.random() * WATER, vx: (Math.random() - 0.5) * 26, vy: 130 + Math.random() * 180, life: 1.1 + Math.random() * 1.6, size: 0.8 + Math.random() * 1.2, kind: "streak", layer: "ambient", col: col };
    } else if (style === "plankton") {
      p = { x: Math.random() * W, y: Math.random() * WATER, vx: (Math.random() - 0.5) * 9, vy: -5 - Math.random() * 15, life: 3 + Math.random() * 4, size: 0.9 + Math.random() * 1.8, kind: "dot", layer: "ambient", col: col };
    } else {
      p = { x: Math.random() * W, y: WATER * (0.18 + Math.random() * 0.82), vx: (Math.random() - 0.5) * 16, vy: -20 - Math.random() * 46, life: 1.4 + Math.random() * 2.2, size: 0.8 + Math.random() * 1.5, kind: "ember", layer: "ambient", col: col };
    }
    p.max = p.life;
    particles.push(p);
  }

  function addSplashParticles(x, lane, big) {
    var n = Math.round((big ? 18 : 10) * quality);
    var cap = maxParticles() + 48;
    for (var i = 0; i < n && particles.length < cap; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      var sp = (big ? 130 : 85) + Math.random() * (big ? 200 : 130);
      var p = {
        x: x + (Math.random() - 0.5) * 26, y: WATER - 2,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.55, size: 1 + Math.random() * 2.1,
        kind: "drop", layer: "fx",
        col: Math.random() < 0.55 ? laneColor(lane) : palette.warm
      };
      p.max = p.life;
      particles.push(p);
    }
  }

  function updateParticles(dt) {
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "drop") { p.vy += 520 * dt; p.vx *= 0.992; }
      else if (p.kind === "ember") { p.vy += 12 * dt; p.x += Math.sin(p.y * 0.03 + p.life * 4) * 8 * dt; }
      else if (p.kind === "plankton") { p.x += Math.sin(p.y * 0.02 + p.life) * 6 * dt; }
      if (p.y < -60 || p.y > H + 60 || p.x < -50 || p.x > W + 50) particles.splice(i, 1);
    }
  }

  function drawParticles(layer) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      if (p.layer !== layer) continue;
      var a = clamp(p.life / p.max, 0, 1);
      var alpha = p.kind === "streak" ? a * (p.bright || 0.34) : (p.kind === "drop" ? a * 0.9 : a * 0.5);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = rgb(p.col);
      ctx.strokeStyle = rgb(p.col);
      if (p.kind === "streak") {
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        var trail = p.trail || 0.028;
        ctx.lineTo(p.x - p.vx * trail, p.y - p.vy * trail);
        ctx.stroke();
      } else if (p.kind === "ember") {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.35;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.03); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ===================== 背景与水流 ===================== */
  function drawBackground(t, low) {
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(palette.bg));
    bg.addColorStop(0.48, rgb(palette.bg2));
    bg.addColorStop(0.78, rgb(palette.deep));
    bg.addColorStop(1, rgb(palette.bg));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    var top = ctx.createRadialGradient(W * 0.5, 120, 0, W * 0.5, 120, 330);
    top.addColorStop(0, rgba(palette.c1, 0.10 + low * 0.10));
    top.addColorStop(0.55, rgba(palette.c4, 0.045));
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, W, 520);

    var bottom = ctx.createRadialGradient(W * 0.5, WATER, 10, W * 0.5, WATER, 300);
    bottom.addColorStop(0, rgba(palette.water, 0.32 + low * 0.10));
    bottom.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = bottom;
    ctx.fillRect(0, 300, W, 440);
  }

  function drawRiver(t, low) {
    var top = 86, bottom = WATER;
    var base = ctx.createLinearGradient(0, top, 0, bottom);
    base.addColorStop(0, rgba(palette.deep, 0));
    base.addColorStop(0.25, rgba(palette.deep, 0.42));
    base.addColorStop(0.72, rgba(palette.water, 0.52));
    base.addColorStop(1, rgba(palette.water, 0.82));
    ctx.fillStyle = base;
    ctx.fillRect(0, top, W, bottom - top);

    for (var l = 0; l < 4; l++) {
      var cx = LANES[l];
      var col = laneColor(l);
      var band = ctx.createLinearGradient(cx - 38, 0, cx + 38, 0);
      band.addColorStop(0, rgba(col, 0));
      band.addColorStop(0.5, rgba(col, 0.075 + low * 0.018));
      band.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = band;
      ctx.fillRect(cx - 38, top, 76, bottom - top);

      for (var k = 0; k < 2; k++) {
        ctx.beginPath();
        for (var y = top; y <= bottom; y += 14) {
          var wob = Math.sin(y * (0.019 + k * 0.003) + t * (1.5 + k * 0.5) + l * 1.7 + k * 2.3) * (5 + k * 3);
          var x = cx + wob;
          if (y === top) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(col, 0.10 + k * 0.04);
        ctx.lineWidth = 1 + k * 0.4;
        if (k === 1) { ctx.setLineDash([16, 30]); ctx.lineDashOffset = -t * 38; }
        else ctx.setLineDash([]);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < 5; i++) {
      var yy0 = 170 + i * 92 + Math.sin(t * 0.8 + i) * 8;
      ctx.beginPath();
      for (var xx = 0; xx <= W; xx += 10) {
        var yv = yy0 + Math.sin(xx * 0.032 + t * 1.1 + i * 1.3) * 3;
        if (xx === 0) ctx.moveTo(xx, yv); else ctx.lineTo(xx, yv);
      }
      ctx.strokeStyle = rgba(palette.glow, 0.035 + (i % 2) * 0.012);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();

    var left = ctx.createLinearGradient(0, 0, 70, 0);
    left.addColorStop(0, "rgba(0,0,0,.42)");
    left.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = left; ctx.fillRect(0, top, 70, bottom - top);
    var right = ctx.createLinearGradient(W - 70, 0, W, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.42)");
    ctx.fillStyle = right; ctx.fillRect(W - 70, top, 70, bottom - top);
  }

  /* ===================== 音符 ===================== */
  function drawNotes() {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      var p = n.p;
      if (p < -0.08 || p > 1.3) continue;
      var col = laneColor(n.lane);
      var x = LANES[n.lane] + Math.sin(p * 7 + n.lane * 1.7) * 1.8;
      var yc = -16 + (WATER + 16) * p;
      var alpha = clamp(yc / 92, 0, 1);
      if (p > 1) alpha *= clamp(1 - (p - 1) / 0.3, 0, 1);
      if (n.fade != null) alpha *= n.fade;
      if (alpha <= 0.01) continue;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.5 * alpha;
      ctx.drawImage(glowSprite, x - 52, yc - 52, 104, 104);
      ctx.restore();

      if (!degraded) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.17 * alpha;
        ctx.fillStyle = "rgb(255,40,90)";
        roundRect(x - 32 + 1.5, yc - 16, 64, 32, 16);
        ctx.fill();
        ctx.fillStyle = "rgb(30,220,255)";
        roundRect(x - 32 - 1.5, yc - 16, 64, 32, 16);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(x, yc);
      ctx.rotate(Math.sin(p * 8 + n.lane) * 0.05);
      var body = ctx.createLinearGradient(0, -16, 0, 16);
      body.addColorStop(0, rgba([255, 255, 255], 0.94 * alpha));
      body.addColorStop(0.34, rgba(col, 0.98 * alpha));
      body.addColorStop(1, rgba(col, 0.8 * alpha));
      ctx.fillStyle = body;
      roundRect(-32, -16, 64, 32, 16);
      ctx.fill();
      ctx.strokeStyle = rgba([255, 255, 255], 0.5 * alpha);
      ctx.lineWidth = 1;
      roundRect(-32, -16, 64, 32, 16);
      ctx.stroke();
      ctx.fillStyle = rgba([255, 255, 255], 0.5 * alpha);
      roundRect(-22, -11, 44, 4, 2);
      ctx.fill();
      if (n.accent) {
        ctx.fillStyle = rgba([255, 255, 255], 0.75 * alpha);
        ctx.beginPath();
        ctx.arc(0, 6, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /* ===================== 视差光带 ===================== */
  function drawParallax(t, low) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var cols = [palette.c1, palette.c4, palette.c2];
    for (var i = 0; i < 3; i++) {
      var y = 156 + i * 148 + Math.sin(t * (0.21 + i * 0.07) + i * 2.1) * 28;
      var x = W * 0.5 + Math.sin(t * (0.12 + i * 0.05) + i * 1.7) * 96;
      var g = ctx.createLinearGradient(x - 250, y, x + 250, y);
      g.addColorStop(0, rgba(cols[i], 0));
      g.addColorStop(0.5, rgba(cols[i], 0.045 + low * 0.028));
      g.addColorStop(1, rgba(cols[i], 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, y - 44, W, 88);
    }
    ctx.restore();
  }

  /* ===================== 迎面光弹 ===================== */
  function projBullet(lane, t) {
    var spread = Math.pow(clamp(t, 0, 1.15), 1.5);
    var x = VP.x + (LANES[lane] - VP.x) * spread;
    var y = VP.y + (WATER - VP.y) * Math.pow(clamp(t, 0, 1.25), 1.35);
    var s = 0.1 + 1.02 * Math.pow(clamp(t, 0, 1), 2.0);
    if (t > 1) s *= 1 + (t - 1) * 0.85;
    return { x: x, y: y, s: s, rot: Math.atan2(y - VP.y, x - VP.x) };
  }

  /* 隧道背景：星射线 + 收敛导轨 + 前推横纹，制造迎面速度感 */
  function drawTunnel(t, low) {
    var cone = ctx.createRadialGradient(VP.x, VP.y, 6, VP.x, VP.y, 430);
    cone.addColorStop(0, rgba(palette.glow, 0.16 + low * 0.05));
    cone.addColorStop(0.34, rgba(palette.deep, 0.55));
    cone.addColorStop(1, rgba(palette.deep, 0));
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, W, WATER);

    ctx.save();
    ctx.globalCompositeOperation = "lighter";

    var N = degraded ? 14 : 26;
    for (var i = 0; i < N; i++) {
      var ang = (i / N) * Math.PI * 2 + 0.2;
      var ph = ((t * 0.42 + i * 0.371) % 1 + 1) % 1;
      var r0 = 26 + ph * ph * 540;
      var r1 = r0 + 16 + ph * 96;
      var x0 = VP.x + Math.cos(ang) * r0;
      var y0 = VP.y + Math.sin(ang) * r0;
      var x1 = VP.x + Math.cos(ang) * r1;
      var y1 = VP.y + Math.sin(ang) * r1;
      if (y0 > WATER + 40) continue;
      ctx.strokeStyle = rgba(palette.glow, 0.15 * (1 - ph));
      ctx.lineWidth = 0.8 + ph * 1.4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    for (var l = 0; l < 4; l++) {
      var col = laneColor(l);
      for (var sd = -1; sd <= 1; sd += 2) {
        var farX = VP.x + (LANES[l] + sd * 5 - VP.x) * 0.04;
        var nearX = LANES[l] + sd * 46;
        ctx.strokeStyle = rgba(col, 0.13);
        ctx.lineWidth = 1;
        ctx.setLineDash([16, 28]);
        ctx.lineDashOffset = -t * 72;
        ctx.beginPath();
        ctx.moveTo(farX, VP.y);
        ctx.lineTo(nearX, WATER);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);

    for (var g = 0; g < 8; g++) {
      var gp = ((t * 0.5 + g / 8) % 1 + 1) % 1;
      var gy = VP.y + (WATER - VP.y) * Math.pow(gp, 1.5);
      var half = 18 + 232 * Math.pow(gp, 1.35);
      ctx.strokeStyle = rgba(palette.glow, (1 - gp) * 0.055);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(VP.x - half, gy);
      ctx.lineTo(VP.x + half, gy);
      ctx.stroke();
    }

    var hz = ctx.createRadialGradient(VP.x, VP.y, 0, VP.x, VP.y, 170);
    hz.addColorStop(0, rgba(palette.glow, 0.22 + low * 0.08));
    hz.addColorStop(0.45, rgba(palette.c1, 0.07));
    hz.addColorStop(1, rgba(palette.c1, 0));
    ctx.fillStyle = hz;
    ctx.beginPath();
    ctx.arc(VP.x, VP.y, 170, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    var left = ctx.createLinearGradient(0, 0, 80, 0);
    left.addColorStop(0, "rgba(0,0,0,.46)");
    left.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = left;
    ctx.fillRect(0, 0, 80, WATER);
    var right = ctx.createLinearGradient(W - 80, 0, W, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.46)");
    ctx.fillStyle = right;
    ctx.fillRect(W - 80, 0, 80, WATER);
  }

  /* 防线：判定线两侧的守备光柱与压线辉光 */
  function drawDefense(t, low) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var l = 0; l < 4; l++) {
      var cx = LANES[l];
      var col = laneColor(l);
      var f = keyFlash[l];
      var g = ctx.createLinearGradient(0, WATER - 132, 0, WATER);
      g.addColorStop(0, rgba(col, 0));
      g.addColorStop(1, rgba(col, 0.15 + f * 0.3 + low * 0.05));
      ctx.fillStyle = g;
      ctx.fillRect(cx - 36, WATER - 132, 72, 132);

      ctx.strokeStyle = rgba([235, 255, 255], 0.18 + f * 0.45 + low * 0.08);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 40, WATER - 1);
      ctx.lineTo(cx + 40, WATER - 1);
      ctx.stroke();

      var beam = ctx.createRadialGradient(cx, WATER, 0, cx, WATER, 64);
      beam.addColorStop(0, rgba(col, 0.16 + f * 0.3));
      beam.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.ellipse(cx, WATER, 64, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    var shield = ctx.createRadialGradient(W / 2, WATER, 24, W / 2, WATER, 250);
    shield.addColorStop(0, rgba(palette.glow, 0.09 + low * 0.07));
    shield.addColorStop(1, rgba(palette.glow, 0));
    ctx.fillStyle = shield;
    ctx.fillRect(0, WATER - 96, W, 120);
    ctx.restore();
  }

  /* 光弹：近大远小、带拖尾，压线时最大最亮 */
  function drawShellNotes() {
    for (var i = 0; i < notes.length; i++) {
      var n = notes[i];
      var t = n.p;
      if (t < -0.05 || t > 1.3) continue;
      var alpha = clamp(0.16 + t * 0.95, 0, 1);
      if (t > 1) alpha *= clamp(1 - (t - 1) / 0.32, 0, 1);
      if (n.fade != null) alpha *= n.fade;
      if (alpha <= 0.012) continue;

      var col = laneColor(n.lane);
      var a = projBullet(n.lane, t);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      var len = degraded ? 5 : 9;
      var stepBase = 0.016 * (0.5 + t);
      var pts = [];
      for (var k = len; k >= 0; k--) {
        var tt = t - k * stepBase;
        if (tt <= 0.02) continue;
        var b = projBullet(n.lane, tt);
        pts.push({
          x: b.x, y: b.y, rot: b.rot,
          w: 8.6 * b.s * (1 - (k / (len + 1)) * 0.72)
        });
      }
      if (pts.length > 1) {
        var tail = pts[0];
        var head = pts[pts.length - 1];
        var lg = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
        lg.addColorStop(0, rgba(col, 0));
        lg.addColorStop(0.7, rgba(col, 0.32 * alpha));
        lg.addColorStop(1, rgba([255, 255, 255], 0.5 * alpha));
        ctx.fillStyle = lg;
        ctx.beginPath();
        for (var p1 = 0; p1 < pts.length; p1++) {
          var q1 = pts[p1];
          var nx1 = Math.cos(q1.rot - Math.PI / 2) * q1.w;
          var ny1 = Math.sin(q1.rot - Math.PI / 2) * q1.w;
          if (p1 === 0) ctx.moveTo(q1.x + nx1, q1.y + ny1);
          else ctx.lineTo(q1.x + nx1, q1.y + ny1);
        }
        for (var p2 = pts.length - 1; p2 >= 0; p2--) {
          var q2 = pts[p2];
          var nx2 = Math.cos(q2.rot + Math.PI / 2) * q2.w;
          var ny2 = Math.sin(q2.rot + Math.PI / 2) * q2.w;
          ctx.lineTo(q2.x + nx2, q2.y + ny2);
        }
        ctx.closePath();
        ctx.fill();
      }

      ctx.globalAlpha = alpha * 0.38;
      ctx.drawImage(glowSprite, a.x - 44 * a.s, a.y - 44 * a.s, 88 * a.s, 88 * a.s);

      if (!degraded) {
        ctx.globalAlpha = 0.16 * alpha;
        ctx.fillStyle = "rgb(255,40,90)";
        ctx.beginPath();
        ctx.ellipse(a.x + 1.6, a.y, 26 * a.s, 11 * a.s, a.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgb(30,220,255)";
        ctx.beginPath();
        ctx.ellipse(a.x - 1.6, a.y, 26 * a.s, 11 * a.s, a.rot, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      var body = ctx.createLinearGradient(-28 * a.s, 0, 28 * a.s, 0);
      body.addColorStop(0, rgba(col, 0.10 * alpha));
      body.addColorStop(0.6, rgba(col, 0.9 * alpha));
      body.addColorStop(1, rgba([255, 255, 255], 0.88 * alpha));
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 * a.s, 11 * a.s, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba([255, 255, 255], 0.82 * alpha);
      ctx.beginPath();
      ctx.ellipse(3 * a.s, 0, 9 * a.s, 3.6 * a.s, 0, 0, Math.PI * 2);
      ctx.fill();

      if (n.accent) {
        ctx.strokeStyle = rgba([255, 255, 255], 0.6 * alpha);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 28 * a.s, 13 * a.s, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ===================== 卡点模式：无轨道光污染场 ===================== */
  function hash01(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function spectrumBands() {
    var spec = spectrumData;
    if (!spec || !spec.length) {
      var v = clamp(lowV, 0, 1);
      return { bass: v, mid: v * 0.72, high: v * 0.46 };
    }
    var n = spec.length;
    function avg(a, b) {
      var s = 0, c = 0;
      var i0 = Math.floor(n * a), i1 = Math.floor(n * b);
      for (var i = i0; i < i1 && i < n; i++) { s += spec[i]; c++; }
      return c ? (s / c) / 255 : 0;
    }
    return { bass: avg(0, 0.12), mid: avg(0.12, 0.42), high: avg(0.42, 0.85) };
  }

  function tapEnergy() {
    if (tier < 0) return 0.42;
    return [0.4, 0.56, 0.86, 1.0][tier] || 0.45;
  }

  function drawTapField(t, low) {
    var energy = clamp(tapEnergy() + sectionKick * 0.18, 0, 1.15);
    var bands = spectrumBands();
    var beat = 60 / bpm;
    var bar = Math.floor(songT / (beat * 4));
    var beatFrac = ((songT / beat) % 1 + 1) % 1;
    var pulse = Math.exp(-beatFrac * 7);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(palette.bg));
    bg.addColorStop(0.5, rgb(palette.bg2));
    bg.addColorStop(1, rgb(palette.bg));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* 大面积霓虹辉光底色 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var halo = ctx.createRadialGradient(W * 0.24, H * 0.28, 0, W * 0.24, H * 0.28, W * 0.85);
    halo.addColorStop(0, rgba(palette.c1, 0.11 + energy * 0.06));
    halo.addColorStop(1, rgba(palette.c1, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    var halo2 = ctx.createRadialGradient(W * 0.82, H * 0.7, 0, W * 0.82, H * 0.7, W * 0.9);
    halo2.addColorStop(0, rgba(palette.c2, 0.1 + energy * 0.07));
    halo2.addColorStop(1, rgba(palette.c2, 0));
    ctx.fillStyle = halo2;
    ctx.fillRect(0, 0, W, H);
    var halo3 = ctx.createRadialGradient(W * 0.55, H * 0.46, 0, W * 0.55, H * 0.46, W * 0.6);
    halo3.addColorStop(0, rgba(palette.c4, 0.07 + energy * 0.05));
    halo3.addColorStop(1, rgba(palette.c4, 0));
    ctx.fillStyle = halo3;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    /* 多层漂移光斑 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var cols = [palette.c1, palette.c4, palette.c2, palette.c3];
    var bn = degraded ? 6 : 10;
    for (var i = 0; i < bn; i++) {
      var ph = i * 2.399;
      var bx = W * 0.5 + Math.sin(t * (0.11 + i * 0.017) + ph) * (110 + i * 20);
      var by = H * 0.42 + Math.cos(t * (0.09 + i * 0.013) + ph * 1.7) * (140 + i * 14);
      var br = (160 + 80 * Math.sin(t * 0.2 + i)) * (0.82 + 0.38 * bands.bass);
      var col = cols[i % 4];
      var g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, rgba(col, (0.085 + energy * 0.1 + bands.bass * 0.08) * (0.72 + 0.28 * Math.sin(t * 0.7 + i))));
      g.addColorStop(0.45, rgba(col, 0.05 + energy * 0.05));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    ctx.restore();

    /* 色块扫过 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var s = 0; s < 2; s++) {
      var dir = s === 0 ? 1 : -1;
      var span = W + 700;
      var sx = ((t * (24 + s * 14) * dir + s * 420) % span + span) % span - 350;
      var sc = s === 0 ? palette.c2 : palette.c1;
      ctx.save();
      ctx.translate(sx, H * 0.5);
      ctx.rotate(-0.32);
      var gg = ctx.createLinearGradient(-140, 0, 140, 0);
      gg.addColorStop(0, rgba(sc, 0));
      gg.addColorStop(0.5, rgba(sc, (0.05 + energy * 0.055) * (0.7 + bands.mid * 0.6)));
      gg.addColorStop(1, rgba(sc, 0));
      ctx.fillStyle = gg;
      ctx.fillRect(-140, -H * 0.8, 280, H * 1.6);
      ctx.restore();
    }
    ctx.restore();

    /* 随机光柱脉冲 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var pn = degraded ? 3 : 6;
    for (var pi = 0; pi < pn; pi++) {
      var seed = bar * 7 + pi * 13;
      var px = 26 + hash01(seed) * (W - 52);
      var pw = 20 + hash01(seed + 1.3) * 58;
      var flick = 0.45 + 0.55 * hash01(seed + beatFrac * 2.7);
      var alpha = (0.06 + 0.16 * energy) * (0.35 + pulse * 0.95) * flick;
      var pc = cols[pi % 4];
      var pg = ctx.createLinearGradient(px - pw, 0, px + pw, 0);
      pg.addColorStop(0, rgba(pc, 0));
      pg.addColorStop(0.5, rgba(pc, alpha));
      pg.addColorStop(1, rgba(pc, 0));
      ctx.fillStyle = pg;
      ctx.fillRect(px - pw, 0, pw * 2, H);
    }
    ctx.restore();

    /* 频谱波纹 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var cx0 = W * 0.5, cy0 = H * 0.44;
    var rn = degraded ? 4 : 6;
    for (var ri = 0; ri < rn; ri++) {
      var rp = ((t * (0.2 + ri * 0.032) + ri * 0.19) % 1 + 1) % 1;
      var rr = 40 + rp * (280 + energy * 170);
      var ra = (1 - rp) * (0.07 + 0.22 * energy) * (0.42 + bands.mid * 0.85);
      ctx.strokeStyle = rgba([200, 250, 255], ra);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (var ang = 0; ang <= Math.PI * 2 + 0.01; ang += 0.12) {
        var wob = 1 + Math.sin(ang * 5 + t * 2.4 + ri) * (0.022 + bands.high * 0.055);
        var rxp = cx0 + Math.cos(ang) * rr * wob;
        var ryp = cy0 + Math.sin(ang) * rr * wob * 0.62;
        if (ang === 0) ctx.moveTo(rxp, ryp); else ctx.lineTo(rxp, ryp);
      }
      ctx.stroke();
    }
    var ln = degraded ? 3 : 5;
    for (var li = 0; li < ln; li++) {
      var ly = H * (0.24 + li * 0.115) + Math.sin(t * 0.5 + li) * 10;
      ctx.beginPath();
      for (var x = 0; x <= W; x += 8) {
        var amp = (4 + 20 * energy) * (0.4 + bands.bass * 1.05);
        var yv = ly + Math.sin(x * 0.03 + t * (1.3 + li * 0.2) + li * 1.7) * amp * (0.6 + 0.4 * Math.sin(x * 0.011 + t));
        if (x === 0) ctx.moveTo(x, yv); else ctx.lineTo(x, yv);
      }
      ctx.strokeStyle = rgba(li % 2 ? palette.c2 : palette.c1, (0.05 + 0.08 * energy) * (0.5 + bands.mid));
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();

    /* 底部地平辉光 */
    var hg = ctx.createLinearGradient(0, H - 170, 0, H);
    hg.addColorStop(0, rgba(palette.glow, 0));
    hg.addColorStop(1, rgba(palette.glow, 0.08 + energy * 0.07));
    ctx.fillStyle = hg;
    ctx.fillRect(0, H - 170, W, 170);

    /* 暗角随低频呼吸 */
    var vig = clamp(0.24 + 0.17 * bands.bass + 0.05 * Math.sin(t * 0.6), 0.18, 0.56);
    var vg = ctx.createRadialGradient(W / 2, H * 0.48, 130, W / 2, H * 0.5, 540);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0," + vig.toFixed(3) + ")");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /* ===================== 神树主题 ===================== */
  function treeBranch(x, y, ang, len, depth, seed, t, sway, energy) {
    var ex = x + Math.cos(ang) * len;
    var ey = y + Math.sin(ang) * len;
    var bend = (hash01(seed) - 0.5) * len * 0.24;
    var mx = (x + ex) / 2 - Math.sin(ang) * bend;
    var my = (y + ey) / 2 + Math.cos(ang) * bend;
    var w = Math.max(0.8, depth * 2.2);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.strokeStyle = "rgba(2,9,9,.94)";
    ctx.lineWidth = w + 2.4;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.c1, 0.14 + 0.24 * energy);
    ctx.lineWidth = Math.max(0.7, w * 0.62);
    ctx.stroke();
    if (depth <= 0 || len < 14) {
      treeTips.push({ x: ex, y: ey, s: 1 + hash01(seed + 3.1) * 2.4 });
      return;
    }
    for (var i = 0; i < 2; i++) {
      var spread = 0.34 + hash01(seed + i * 7.3) * 0.32;
      var dir = (i === 0 ? -1 : 1) * spread;
      treeBranch(ex, ey, ang + dir + sway, len * (0.68 + hash01(seed + i * 3.7) * 0.1),
        depth - 1, seed * 17 + i * 31 + 5, t, sway, energy);
    }
  }

  function drawTreeField(t, low) {
    var energy = clamp(tapEnergy() + sectionKick * 0.16, 0, 1.15);
    var bands = spectrumBands();
    var beat = 60 / bpm;
    var beatFrac = ((songT / beat) % 1 + 1) % 1;
    var pulse = Math.exp(-beatFrac * 5);

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, rgb(palette.bg));
    bg.addColorStop(0.45, rgb(palette.bg2));
    bg.addColorStop(0.8, rgb(palette.deep));
    bg.addColorStop(1, rgb(palette.bg));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* 仪式光环与树冠辉光 */
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    var cx0 = W / 2, cy0 = H * 0.42;
    for (var i = 0; i < 3; i++) {
      var rad = 120 + i * 62 + Math.sin(t * 0.4 + i) * 10;
      ctx.strokeStyle = rgba(i === 1 ? palette.c2 : palette.c1,
        (0.05 + 0.1 * energy) * (0.6 + bands.bass * 0.6) * (0.8 + pulse * 0.25));
      ctx.lineWidth = 1 + i * 0.4;
      ctx.beginPath();
      ctx.ellipse(cx0, cy0, rad, rad * 0.72, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    var canopy = ctx.createRadialGradient(cx0, H * 0.3, 0, cx0, H * 0.3, W * 0.62);
    canopy.addColorStop(0, rgba(palette.c1, 0.12 + 0.13 * energy));
    canopy.addColorStop(0.5, rgba(palette.c3, 0.04 + 0.04 * energy));
    canopy.addColorStop(1, rgba(palette.c1, 0));
    ctx.fillStyle = canopy;
    ctx.fillRect(0, 0, W, H * 0.72);
    ctx.restore();

    /* 根系 */
    ctx.save();
    ctx.lineCap = "round";
    for (var r = 0; r < 7; r++) {
      var dir = (r - 3) / 3;
      var rx = W / 2 + dir * (120 + hash01(r * 5.1) * 70);
      var ry = 836 - Math.abs(dir) * 12 + hash01(r * 7.7) * 8;
      ctx.beginPath();
      ctx.moveTo(W / 2, 806);
      ctx.quadraticCurveTo(W / 2 + dir * 60, 830, rx, ry);
      ctx.strokeStyle = "rgba(2,9,9,.9)";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = rgba(palette.c1, 0.06 + 0.08 * energy);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    /* 巨树本体 */
    treeTips.length = 0;
    var sway = Math.sin(t * 0.27) * 0.018 + Math.sin(t * 0.11) * 0.008;
    ctx.save();
    ctx.lineCap = "round";
    treeBranch(W / 2, 812, -Math.PI / 2 + 0.02, 176, 6, 101, t, sway, energy);
    ctx.globalCompositeOperation = "lighter";
    for (var k = 0; k < treeTips.length; k++) {
      var tp = treeTips[k];
      var a = (0.24 + 0.34 * energy) * (0.6 + 0.4 * Math.sin(t * 1.2 + tp.x));
      ctx.fillStyle = rgba(palette.c4, clamp(a, 0, 0.7));
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, tp.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    /* 树基辉光 */
    var base = ctx.createRadialGradient(W / 2, 800, 0, W / 2, 800, 180);
    base.addColorStop(0, rgba(palette.c1, 0.14 + 0.08 * energy));
    base.addColorStop(1, rgba(palette.c1, 0));
    ctx.fillStyle = base;
    ctx.fillRect(0, 600, W, 244);

    /* 呼吸暗角 */
    var vig = clamp(0.3 + 0.16 * bands.bass + 0.05 * Math.sin(t * 0.5), 0.2, 0.6);
    var vg = ctx.createRadialGradient(W / 2, H * 0.46, 140, W / 2, H * 0.5, 540);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0," + vig.toFixed(3) + ")");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  /* ===================== 卡点卡片 ===================== */
  function drawLeafCard(c, col, fade, r, sp) {
    var ang = hash01(c.x * 1.7 + c.y * 3.1) * Math.PI * 2 + Math.sin(tAnim * 1.2 + c.x * 0.05) * 0.1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.globalCompositeOperation = "lighter";
    ctx.drawImage(glowSprite, c.x - r * 2, c.y - r * 2, r * 4, r * 4);
    if (sp < 0.6) {
      ctx.globalAlpha = fade * (1 - sp / 0.6) * 0.9;
      ctx.drawImage(glowSprite, c.x - 30, c.y - 30, 60, 60);
      ctx.globalAlpha = fade;
    }
    if (sp < 1) {
      ctx.globalAlpha = fade * (1 - sp) * 0.85;
      ctx.strokeStyle = rgba(palette.c4, 0.85);
      ctx.lineWidth = 1.6 * (1 - sp) + 0.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * (0.3 + sp * 1.7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = fade;
    }
    ctx.globalCompositeOperation = "source-over";
    ctx.translate(c.x, c.y);
    ctx.rotate(ang);
    var g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, rgba([255, 255, 255], 0.92 * fade));
    g.addColorStop(0.45, rgba(col, 0.62 * fade));
    g.addColorStop(1, rgba(col, 0.1 * fade));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.74, -r * 0.12, 0, r);
    ctx.quadraticCurveTo(-r * 0.74, -r * 0.12, 0, -r);
    ctx.fill();
    ctx.strokeStyle = rgba([255, 248, 220], 0.8 * fade);
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.72);
    ctx.lineTo(0, r * 0.72);
    ctx.strokeStyle = rgba([255, 255, 255], 0.45 * fade);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    var frac = clamp((c.life - c.age) / c.life, 0, 1);
    ctx.beginPath();
    ctx.arc(0, 0, r + 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
    ctx.strokeStyle = rgba(col, 0.8 * fade);
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  }

  function drawTapCards() {
    if (!cards || !cards.length) return;
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i];
      if (c.age < -0.02) continue;
      var life = c.life || 1;
      var age = c.age;
      var fade = 1;
      if (age < 0.12) fade = clamp(age / 0.12, 0, 1);
      var rem = life - age;
      if (!c.missed && rem < 0.3) fade = Math.min(fade, clamp(rem / 0.3, 0, 1));
      if (c.missed) fade *= clamp(1 - (age - life) / 0.3, 0, 1);
      if (fade <= 0.012) continue;

      var lane = clamp(Math.floor(c.x / (W / 4)), 0, 3);
      var col = c.accent ? palette.c2 : laneColor(lane);
      var sp = clamp(age / 0.24, 0, 1);
      var pop = 0.08 + 0.92 * (1 - Math.pow(1 - sp, 3));
      if (sp < 1) pop *= 1 + 0.14 * Math.sin(sp * Math.PI);
      var r = (c.accent ? 33 : c.hold ? 31 : 28) * pop;
      r *= 1 + Math.sin(tAnim * 8 + i) * 0.03;

      if (tapTheme === "tree") {
        drawLeafCard(c, col, fade, r, sp);
        continue;
      }

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = fade;
      ctx.drawImage(glowSprite, c.x - r * 2.1, c.y - r * 2.1, r * 4.2, r * 4.2);

      if (sp < 0.6) {
        ctx.globalAlpha = fade * (1 - sp / 0.6) * 0.95;
        ctx.drawImage(glowSprite, c.x - 30, c.y - 30, 60, 60);
        ctx.globalAlpha = fade;
      }

      if (sp < 1) {
        ctx.globalAlpha = fade * (1 - sp) * 0.9;
        ctx.strokeStyle = rgba([235, 255, 255], 0.85);
        ctx.lineWidth = 1.8 * (1 - sp) + 0.5;
        ctx.beginPath();
        ctx.arc(c.x, c.y, r * (0.3 + sp * 1.6), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = fade;
      }

      var core = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 0.86);
      core.addColorStop(0, rgba([255, 255, 255], 0.95 * fade));
      core.addColorStop(0.45, rgba(col, 0.72 * fade));
      core.addColorStop(1, rgba(col, 0.12 * fade));
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 0.82, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = rgba([235, 255, 255], 0.78 * fade);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
      ctx.stroke();

      var frac = clamp(rem / life, 0, 1);
      ctx.strokeStyle = rgba(col, 0.9 * fade);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();

      if (c.hold) {
        ctx.strokeStyle = rgba(col, 0.55 * fade);
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, r + 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = "rgba(6,10,18,.82)";
      ctx.font = (c.accent || c.hold ? "20px" : "17px") + " ui-monospace, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.hold ? "◉" : c.accent ? "◆" : "♪", c.x, c.y + 1);
      ctx.restore();
    }
  }

  function addTapBurst(x, y, q) {
    bursts.push({ x: x, y: y, t: 0, dur: q >= 3 ? 0.55 : 0.42, big: q >= 3 });
    var n = Math.round((q >= 3 ? 18 : 11) * quality);
    var cap = maxParticles() + 60;
    for (var i = 0; i < n && particles.length < cap; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = 90 + Math.random() * 200;
      var p = {
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0.28 + Math.random() * 0.35, size: 1 + Math.random() * 1.8,
        kind: "spark", layer: "fx",
        col: tapTheme === "tree"
          ? (Math.random() < 0.6 ? palette.c1 : palette.c4)
          : (Math.random() < 0.6 ? laneColor((Math.random() * 4) | 0) : palette.warm)
      };
      p.max = p.life;
      particles.push(p);
    }
    var gold = tapTheme === "tree";
    whiteFlash = Math.max(whiteFlash, q >= 3 ? 0.8 : 0.45);
    shake = Math.max(shake, q >= 3 ? 0.45 : 0.24);
    rgbSplit = Math.max(rgbSplit, q >= 3 ? (gold ? 0.7 : 1) : (gold ? 0.5 : 0.72));
  }

  function updateBursts(dt) {
    for (var i = bursts.length - 1; i >= 0; i--) {
      bursts[i].t += dt;
      if (bursts[i].t > bursts[i].dur) bursts.splice(i, 1);
    }
  }

  function drawBursts() {
    if (!bursts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < bursts.length; i++) {
      var b = bursts[i];
      var p = clamp(b.t / b.dur, 0, 1);
      var a = (1 - p) * (1 - p);
      var rr = 20 + p * (b.big ? 116 : 76);
      ctx.strokeStyle = rgba([235, 255, 255], 0.85 * a);
      ctx.lineWidth = 3 * (1 - p) + 0.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, rr, 0, Math.PI * 2);
      ctx.stroke();
      if (b.big) {
        ctx.strokeStyle = rgba(tapTheme === "tree" ? palette.c1 : palette.c2, 0.5 * a);
        ctx.beginPath();
        ctx.arc(b.x, b.y, rr * 0.66, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* ===================== 键面 ===================== */
  var GLYPHS = ["♪", "♫", "♬", "♩"];

  function drawKeys() {
    for (var l = 0; l < 4; l++) {
      var cx = LANES[l];
      var col = laneColor(l);
      var x = cx - 44, top = WATER, w = 88, h = KEY_H;
      var f = keyFlash[l];

      var g = ctx.createLinearGradient(0, WATER, 0, WATER + KEY_H);
      g.addColorStop(0, rgba(col, 0.16 + 0.28 * f));
      g.addColorStop(0.5, rgba(col, 0.05 + 0.1 * f));
      g.addColorStop(1, rgba(col, 0.02));
      ctx.fillStyle = g;
      roundRect(x, top, w, h, 16);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.18 + 0.42 * f);
      ctx.lineWidth = 1;
      roundRect(x, top, w, h, 16);
      ctx.stroke();

      ctx.fillStyle = rgba(col, 0.38 + 0.5 * f);
      roundRect(x + 12, WATER + 1, w - 24, 2, 1);
      ctx.fill();

      var soft = ctx.createRadialGradient(cx, WATER + 34, 0, cx, WATER + 34, 36);
      soft.addColorStop(0, rgba(col, 0.10 + 0.16 * f));
      soft.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = soft;
      ctx.fillRect(x, top, w, h);

      ctx.save();
      ctx.globalAlpha = 0.3 + f * 0.5;
      ctx.fillStyle = rgba(col, 1);
      ctx.font = "13px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(GLYPHS[l], cx, WATER + 22);
      ctx.restore();

      if (f > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = f * 0.55;
        ctx.strokeStyle = rgba([235, 255, 255], 0.9);
        ctx.lineWidth = 1.4;
        var rx = 26 + (1 - f) * 42;
        ctx.beginPath();
        ctx.ellipse(cx, WATER + 1, rx, rx * 0.2, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawWaterline(t, low) {
    ctx.save();

    ctx.globalCompositeOperation = "lighter";
    var hg = ctx.createLinearGradient(0, 0, W, 0);
    hg.addColorStop(0, rgba(palette.c1, 0));
    hg.addColorStop(0.22, rgba(palette.c1, 0.55));
    hg.addColorStop(0.5, rgba(palette.c3, 0.95));
    hg.addColorStop(0.78, rgba(palette.c2, 0.6));
    hg.addColorStop(1, rgba(palette.c2, 0));
    ctx.fillStyle = hg;
    ctx.globalAlpha = 0.10 + low * 0.05;
    ctx.fillRect(4, WATER - 16, W - 8, 32);
    ctx.globalAlpha = 0.26 + low * 0.08;
    ctx.fillRect(8, WATER - 5, W - 16, 10);
    ctx.globalAlpha = 0.95;
    ctx.fillRect(10, WATER - 1.2, W - 20, 2.6);

    ctx.beginPath();
    for (var x = 0; x <= W; x += 4) {
      var y = WATER + Math.sin(x * 0.045 + t * 2.8) * 1.6;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba([240, 255, 255], 0.75);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    var topGlow = ctx.createLinearGradient(0, WATER - 52, 0, WATER);
    topGlow.addColorStop(0, rgba(palette.glow, 0));
    topGlow.addColorStop(1, rgba(palette.glow, 0.07 + low * 0.04));
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, WATER - 52, W, 52);
  }

  /* ===================== 水花与涟漪 ===================== */
  function addSplash(x, lane, big) {
    splashes.push({ x: x, lane: lane, big: big, t: 0, dur: big ? 1.0 : 0.75 });
    waveLag = Math.max(waveLag, big ? 0.085 : 0.055);
    camPulse = Math.max(camPulse, big ? 1.0 : 0.58);
    flash = Math.max(flash, big ? 0.22 : 0.09);
    addSplashParticles(x, lane, big);
  }

  function updateSplashes(dt) {
    for (var i = splashes.length - 1; i >= 0; i--) {
      splashes[i].t += dt;
      if (splashes[i].t > splashes[i].dur) splashes.splice(i, 1);
    }
  }

  function drawSplashes() {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (var i = 0; i < splashes.length; i++) {
      var s = splashes[i];
      var p = clamp(s.t / s.dur, 0, 1);
      var a = (1 - p) * (1 - p);
      var col = laneColor(s.lane);
      var sc = s.big ? 1.2 : 0.82;
      ctx.strokeStyle = rgba([235, 255, 255], 0.7 * a);
      ctx.lineWidth = 1.4;
      for (var k = 0; k < 5; k++) {
        var ang = -Math.PI / 2 + (k - 2) * 0.36;
        var len = (18 + p * 46) * sc;
        ctx.beginPath();
        ctx.moveTo(s.x + Math.cos(ang) * 5, WATER - 1);
        ctx.quadraticCurveTo(
          s.x + Math.cos(ang) * len * 0.55, WATER - len * 0.9,
          s.x + Math.cos(ang) * len, WATER - len * 0.65
        );
        ctx.stroke();
      }
      for (var q = 0; q < 3; q++) {
        var rp = clamp(p - q * 0.12, 0, 1);
        if (rp <= 0) continue;
        var rx = (14 + rp * 92) * sc;
        var ry = rx * 0.24;
        ctx.strokeStyle = rgba(q === 0 ? [235, 255, 255] : col, (0.55 - q * 0.14) * (1 - rp));
        ctx.lineWidth = 1.4 - q * 0.3;
        ctx.beginPath();
        ctx.ellipse(s.x, WATER + 1, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      var g = ctx.createRadialGradient(s.x, WATER, 0, s.x, WATER, 38 * sc);
      g.addColorStop(0, rgba([255, 255, 255], 0.55 * a));
      g.addColorStop(0.4, rgba(col, 0.35 * a));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, WATER, 40 * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ===================== 主渲染 ===================== */
  var EMPTY = [];

  function frame(dt, opts) {
    if (!ctx) return;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    tAnim += dt;

    if (opts) {
      songT = opts.songT || 0;
      playing = !!opts.playing;
      paused = !!opts.paused;
      bpm = opts.bpm || bpm;
      notes = opts.notes || EMPTY;
      tapMode = opts.mode === "tap";
      tapTheme = opts.theme === "tree" ? "tree" : "neon";
      cards = opts.cards || null;
      spectrumData = opts.spectrum || null;
      tier = typeof opts.tier === "number" ? opts.tier : -1;
      showKeys = !!opts.showKeys;
      if (typeof opts.section === "number" && opts.section !== section) {
        section = opts.section;
        if (section >= 0) {
          var tints = tapTheme === "tree" ? TREE_TINTS : TAP_TINTS;
          tintCol = tapMode ? (tints[clamp(tier, 0, 3)] || tints[0])
            : (SECTION_TINTS[section % SECTION_TINTS.length] || SECTION_TINTS[0]);
          sectionKick = 1;
        }
      }
    }

    fpsAcc += dt;
    fpsN++;
    if (fpsN >= 45) {
      var avgDt = fpsAcc / fpsN;
      fpsAcc = 0;
      fpsN = 0;
      var wasDegraded = degraded;
      if (avgDt > 0.0228) degraded = true;
      else if (avgDt < 0.0182) degraded = false;
      quality = degraded ? 0.6 : 1;
      if (wasDegraded !== degraded) document.body.classList.toggle("perf-low", degraded);
    }

    var beat = 60 / bpm;
    var frac = ((songT / beat) % 1 + 1) % 1;
    var targetLow = playing && !paused ? Math.exp(-frac * frac * 34) : 0.16;
    lowV += (targetLow - lowV) * (playing ? 0.4 : 0.05);

    for (var k = 0; k < 4; k++) {
      keyFlash[k] *= Math.exp(-dt * 9);
      if (keyFlash[k] < 0.005) keyFlash[k] = 0;
    }
    camPulse *= Math.exp(-dt * 7.5);
    flash *= Math.exp(-dt * 9);
    whiteFlash *= Math.exp(-dt * 26);
    rgbSplit *= Math.exp(-dt * 8);
    if (rgbSplit < 0.004) rgbSplit = 0;
    sectionKick *= Math.exp(-dt * 2.6);
    shake *= Math.exp(-dt * 6);
    waveLag *= Math.exp(-dt * 10);
    if (waveLag < 0.0008) waveLag = 0;

    var calmKeys = ["bg", "bg2", "deep", "water", "c1", "c2", "c3", "c4", "warm", "glow"];
    for (var i = 0; i < calmKeys.length; i++) {
      var kk = calmKeys[i];
      if (Array.isArray(palette[kk])) palette[kk] = mixc(palette[kk], target[kk], 0.07);
    }

    var rate = (tapMode ? (tapTheme === "tree" ? 26 : 17) : (palette.style === "rain" ? 30 : palette.style === "plankton" ? 14 : 22)) * (0.55 + lowV * 0.8);
    spawnAcc += rate * dt * quality;
    var guard = 0;
    while (spawnAcc >= 1 && guard++ < 8) { spawnAmbient(); spawnAcc -= 1; }
    if (spawnAcc > 4) spawnAcc = 4;

    var sdt = dt * (waveLag > 0.025 ? 0.24 : 1);
    updateParticles(sdt);
    updateSplashes(sdt);
    updateBursts(sdt);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = rgb(palette.bg);
    ctx.fillRect(0, 0, cssW, cssH);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);
    var nearPulse = 0;
    if (skin === "shell" && playing && !paused) {
      for (var ni = 0; ni < notes.length; ni++) {
        var np = notes[ni].p;
        if (np > 0.6) nearPulse = Math.max(nearPulse, clamp((np - 0.6) / 0.4, 0, 1));
      }
    }
    var breath = nearPulse * (0.004 + 0.0035 * Math.sin(tAnim * 17));
    var camScale = 1 + camPulse * 0.02 + lowV * 0.006 + breath;
    var sx = shake > 0.01 ? (Math.random() - 0.5) * shake * 9 : 0;
    var sy = shake > 0.01 ? (Math.random() - 0.5) * shake * 9 : 0;
    ctx.translate(W / 2 + sx, H / 2 + sy);
    ctx.scale(camScale, camScale);
    ctx.translate(-W / 2, -H / 2 - camPulse * 1.6);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    var tW = tAnim - waveLag;
    var renderLow = playing && !paused ? lowV : 0.3 + 0.12 * Math.sin(tAnim * 1.2);
    drawBackground(tW, renderLow);
    if (tapMode) {
      if (tapTheme === "tree") drawTreeField(tW, renderLow);
      else drawTapField(tW, renderLow);
    } else {
      drawParallax(tW, renderLow);
      if (skin === "shell") drawTunnel(tW, renderLow);
      else drawRiver(tW, renderLow);
    }
    drawParticles("ambient");
    if (tapMode) drawTapCards();
    else if (skin === "shell") drawShellNotes();
    else drawNotes();
    if (!tapMode) drawWaterline(tW, renderLow);
    if (!tapMode && skin === "shell") drawDefense(tW, renderLow);
    if (showKeys && !tapMode) drawKeys();
    drawSplashes();
    drawBursts();
    drawParticles("fx");

    var bf = ctx.createLinearGradient(0, 760, 0, H);
    bf.addColorStop(0, "rgba(0,0,0,0)");
    bf.addColorStop(1, "rgba(0,0,0,.55)");
    ctx.fillStyle = bf;
    ctx.fillRect(0, 760, W, H - 760);
    ctx.restore();

    if (rgbSplit > 0.008) {
      if (!degraded) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        var off = 18 * rgbSplit * dpr;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = 0.2 * rgbSplit;
        ctx.drawImage(canvas, -off, 0);
        ctx.drawImage(canvas, off, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var rw = ctx.createLinearGradient(0, 0, 150, 0);
      rw.addColorStop(0, "rgba(255,30,80," + (0.24 * rgbSplit).toFixed(3) + ")");
      rw.addColorStop(1, "rgba(255,30,80,0)");
      ctx.fillStyle = rw;
      ctx.fillRect(0, 0, 150, cssH);
      var cwn = ctx.createLinearGradient(cssW - 150, 0, cssW, 0);
      cwn.addColorStop(0, "rgba(30,220,255,0)");
      cwn.addColorStop(1, "rgba(30,220,255," + (0.24 * rgbSplit).toFixed(3) + ")");
      ctx.fillStyle = cwn;
      ctx.fillRect(cssW - 130, 0, 130, cssH);
    }

    if (sectionKick > 0.012) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = rgba(tintCol, 0.15 * sectionKick);
      ctx.fillRect(0, 0, cssW, cssH);
      ctx.globalCompositeOperation = "source-over";
    }

    if (whiteFlash > 0.012) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "rgba(255,255,255," + (0.42 * whiteFlash).toFixed(3) + ")";
      ctx.fillRect(0, 0, cssW, cssH);
    }

    if (flash > 0.004) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = rgba(palette.warm, flash * 0.12);
      ctx.fillRect(0, 0, cssW, cssH);
    }
  }

  /* ===================== 对外接口 ===================== */
  window.Renderer = {
    init: function (cv, wp, ui) {
      canvas = cv;
      ctx = cv.getContext("2d", { alpha: false });
      wrap = wp;
      uiEl = ui || null;
      makeGlow();
      resize();
      window.addEventListener("resize", resize, { passive: true });
    },
    resize: resize,
    toDesign: function (cx, cy) {
      var r = canvas.getBoundingClientRect();
      return { x: (cx - r.left - ox) / scale, y: (cy - r.top - oy) / scale };
    },
    preset: function (key) { if (PRESETS[key]) target = clonep(PRESETS[key]); },
    skin: function (key) { skin = key === "shell" ? "shell" : "river"; },
    getSkin: function () { return skin; },
    snap: function (key) {
      if (!PRESETS[key]) return;
      target = clonep(PRESETS[key]);
      palette = clonep(PRESETS[key]);
    },
    frame: frame,
    hit: function (lane, q) {
      addSplash(LANES[lane], lane, q >= 3);
      keyFlash[lane] = 1;
      whiteFlash = Math.max(whiteFlash, q >= 3 ? 1 : q === 2 ? 0.62 : 0.4);
    },
    press: function (lane) { keyFlash[lane] = 1; },
    tapHit: addTapBurst,
    reset: function () {
      particles.length = 0;
      splashes.length = 0;
      bursts.length = 0;
      keyFlash = [0, 0, 0, 0];
      flash = 0; camPulse = 0; shake = 0; waveLag = 0;
      whiteFlash = 0; sectionKick = 0; section = -1;
      rgbSplit = 0; tier = -1; spectrumData = null;
      tapTheme = "neon"; treeTips.length = 0;
      notes = EMPTY;
      cards = null;
      tapMode = false;
    },
    level: function () { return target.key; }
  };
})();
