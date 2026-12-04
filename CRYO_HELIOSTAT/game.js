
/* =========================================================
   CRYO HELIOSTAT v2.0
   Advanced 2D Physics + Collision System
   Vanilla JavaScript + HTML5 Canvas
========================================================= */

(() => {
  "use strict";

  const CONFIG = {
    particleCount: 86,
    loadingDuration: 1450,
    dayDuration: 120,
    energyGain: 25,
    energyLoss: 13,
    version: "2.0.0",
    keys: {
      confirm: ["Enter", " "],
      back: ["Escape", "Backspace"]
    }
  };

  const DOM = {
    canvas: document.getElementById("game-canvas"),
    loading: document.getElementById("loading-screen"),
    progress: document.getElementById("loading-progress"),
    percent: document.getElementById("loading-percent"),
    message: document.getElementById("loading-message"),
    title: document.getElementById("title-screen"),
    subscreen: document.getElementById("subscreen"),
    subscreenTitle: document.getElementById("subscreen-title"),
    subscreenContent: document.getElementById("subscreen-content")
  };

  if (!DOM.canvas) return;

  const ctx = DOM.canvas.getContext("2d", { alpha: false });
  const storageKey = "cryo-heliostat-progress-v1";

  const state = {
    screen: "loading",
    running: false,
    lastTime: 0,
    elapsed: 0,
    width: 0,
    height: 0,
    dpr: 1,
    particles: [],
    settings: {
      sound: true,
      reducedMotion: false
    },
    progress: loadProgress(),
    currentLevel: 1,
    audioContext: null,

    angle: -42,
    energy: 48,
    daySeconds: 0,
    gameResult: "",

    pointer: { x: 0, y: 0 },
    keys: new Set(),

    mirror: { x: 0, y: 0 },
    sun: { x: 0, y: 0 },
    collector: { x: 0, y: 0, radius: 25 },

    beamHit: false,
    beamEnd: { x: 0, y: 0 },

    gameCanvas: null,
    gameCtx: null,

    // Advanced physics
    physics: {
      mirrorSpeed: 65,
      trackMin: 0,
      trackMax: 0,
      direction: 1,
      valveOpen: true,

      rotationMin: -70,
      rotationMax: 70,

      fractureZones: [],
      particles: [],

      warningDuration: 2,
      activeDuration: 3,
      cycleDuration: 9,

      failed: false,
      failureReason: "",

      collisionRadius: 18
    }
  };

  /* =========================================================
     STORAGE
  ========================================================= */

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(storageKey) || "{}"
      );

      return {
        level1Complete: saved.level1Complete === true,
        level2Complete: saved.level2Complete === true
      };
    } catch (_) {
      return {
        level1Complete: false,
        level2Complete: false
      };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify(state.progress)
      );
    } catch (_) {}
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function gameWidth() {
    return state.gameCanvas
      ? state.gameCanvas.clientWidth
      : state.width;
  }

  function gameHeight() {
    return state.gameCanvas
      ? state.gameCanvas.clientHeight
      : state.height;
  }

  /* =========================================================
     INITIALIZATION
  ========================================================= */

  function initialize() {
    resizeCanvas();
    createAmbientParticles();
    bindInput();
    startLoadingSequence();

    window.addEventListener("resize", resizeCanvas, {
      passive: true
    });

    state.running = true;
    requestAnimationFrame(gameLoop);
  }

  function resizeCanvas() {
    const rect = DOM.canvas.getBoundingClientRect();

    state.dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);

    DOM.canvas.width = Math.round(
      state.width * state.dpr
    );

    DOM.canvas.height = Math.round(
      state.height * state.dpr
    );

    ctx.setTransform(
      state.dpr, 0, 0,
      state.dpr, 0, 0
    );

    drawBackground();

    if (!state.particles.length) {
      createAmbientParticles();
    }

    resizeGameCanvas();
  }

  function createAmbientParticles() {
    state.particles = Array.from(
      { length: CONFIG.particleCount },
      () => ({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        radius: Math.random() * 1.7 + .35,
        speed: Math.random() * 12 + 4,
        drift: (Math.random() - .5) * 8,
        alpha: Math.random() * .42 + .1
      })
    );
  }

  /* =========================================================
     GAME LOOP
  ========================================================= */

  function gameLoop(timestamp) {
    if (!state.running) return;

    const delta = state.lastTime
      ? Math.min((timestamp - state.lastTime) / 1000, .05)
      : 0;

    state.lastTime = timestamp;
    state.elapsed += delta;

    update(delta);
    render();

    requestAnimationFrame(gameLoop);
  }

  /* =========================================================
     PHYSICS INITIALIZATION
  ========================================================= */

  function initializePhysics() {
    const w = gameWidth();
    const h = gameHeight();
    const physics = state.physics;

    physics.trackMin = w * .12;
    physics.trackMax = w * .88;

    physics.direction = 1;
    physics.valveOpen = true;

    physics.failed = false;
    physics.failureReason = "";

    physics.particles = [];

    state.mirror.x = w * .43;
    state.mirror.y = h * .72;

    physics.fractureZones = [
      { x: w * .28, width: 55, id: 1 },
      { x: w * .58, width: 65, id: 2 },
      { x: w * .78, width: 50, id: 3 }
    ];
  }

  /* =========================================================
     FROST VALVE SYSTEM
  ========================================================= */

  function toggleFrostValve() {
    if (state.gameResult || state.physics.failed) return;

    const physics = state.physics;

    physics.direction *= -1;
    physics.valveOpen = true;

    createIceParticles(
      state.mirror.x,
      state.mirror.y,
      16
    );

    playTone(620, .08);
  }

  /* =========================================================
     TRACK-BASED MIRROR MOVEMENT
  ========================================================= */

  function updateMirrorTrack(delta) {
    const physics = state.physics;

    if (!physics.valveOpen || physics.failed) return;

    const oldX = state.mirror.x;

    const movement =
      physics.mirrorSpeed *
      physics.direction *
      delta;

    const nextX = clamp(
      oldX + movement,
      physics.trackMin,
      physics.trackMax
    );

    // Continuous substep collision checks.
    const distance = nextX - oldX;

    const steps = Math.max(
      1,
      Math.ceil(Math.abs(distance) / 3)
    );

    for (let i = 1; i <= steps; i++) {
      const testX =
        oldX + distance * (i / steps);

      if (checkMirrorFractureCollision(testX)) {
        triggerPhysicsFailure(
          "MIRROR ENTERED A BRITTLE FROST FRACTURE"
        );
        return;
      }
    }

    state.mirror.x = nextX;

    if (
      state.mirror.x <= physics.trackMin ||
      state.mirror.x >= physics.trackMax
    ) {
      physics.direction *= -1;
    }
  }

  /* =========================================================
     COLLISION DETECTION
  ========================================================= */

  function rectanglesOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function checkMirrorFractureCollision(x) {
    const physics = state.physics;
    const h = gameHeight();

    const mirror = {
      x: x - 18,
      y: state.mirror.y - 12,
      width: 36,
      height: 24
    };

    return physics.fractureZones.some(zone => {
      if (!isFractureActive(zone.id)) return false;

      const hazard = {
        x: zone.x,
        y: h * .72 - 20,
        width: zone.width,
        height: 40
      };

      return rectanglesOverlap(mirror, hazard);
    });
  }

  function isFractureActive(id) {
    const physics = state.physics;

    const cycle =
      (state.elapsed + id * 2.1) %
      physics.cycleDuration;

    return (
      cycle >= physics.warningDuration &&
      cycle <
        physics.warningDuration +
        physics.activeDuration
    );
  }

  function isFractureWarning(id) {
    const physics = state.physics;

    const cycle =
      (state.elapsed + id * 2.1) %
      physics.cycleDuration;

    return cycle < physics.warningDuration;
  }

  /* =========================================================
     MIRROR ROTATION
  ========================================================= */

  function rotateBy(degrees) {
    if (state.gameResult || state.physics.failed) return;

    state.angle = clamp(
      state.angle + degrees,
      state.physics.rotationMin,
      state.physics.rotationMax
    );
  }

  /* =========================================================
     FAILURE SYSTEM
  ========================================================= */

  function triggerPhysicsFailure(reason) {
    if (state.physics.failed) return;

    state.physics.failed = true;
    state.physics.failureReason = reason;
    state.gameResult = "lost";

    state.keys.clear();

    createIceParticles(
      state.mirror.x,
      state.mirror.y,
      45
    );

    const feedback =
      document.getElementById("level-feedback");

    if (feedback) {
      feedback.textContent =
        "FRACTURE FAILURE — " + reason;

      feedback.classList.add("warning");
    }

    const status =
      document.getElementById("beam-status");

    if (status) {
      status.textContent = "FRACTURE FAILURE";
      status.className = "warning";
    }

    playTone(120, .4);

    addResultButton(
      "↻ RESTART SECTOR",
      "reset"
    );
  }

  function addResultButton(label, action) {
    const controls =
      document.querySelector(".game-controls");

    if (!controls) return;

    if (controls.parentElement.querySelector(
      ".physics-result-button"
    )) return;

    const button = document.createElement("button");

    button.className =
      "menu-button primary physics-result-button";

    button.dataset.game = action;
    button.textContent = label;

    controls.after(button);
  }

  /* =========================================================
     ICE PARTICLE SYSTEM
  ========================================================= */

  function createIceParticles(x, y, count) {
    for (let i = 0; i < count; i++) {
      state.physics.particles.push({
        x,
        y,

        vx: (Math.random() - .5) * 180,
        vy: (Math.random() - .5) * 180,

        life: 1,
        size: Math.random() * 4 + 2
      });
    }
  }

  function updateIceParticles(delta) {
    const particles = state.physics.particles;

    particles.forEach(p => {
      p.x += p.vx * delta;
      p.y += p.vy * delta;

      p.vy += 90 * delta;
      p.life -= delta;
    });

    state.physics.particles =
      particles.filter(p => p.life > 0);
  }

  /* =========================================================
     BOUNDARY COLLISION
  ========================================================= */

  function enforceGameBoundaries() {
    const physics = state.physics;

    state.mirror.x = clamp(
      state.mirror.x,
      physics.trackMin,
      physics.trackMax
    );

    state.mirror.y = clamp(
      state.mirror.y,
      15,
      gameHeight() - 45
    );

    state.collector.x = clamp(
      state.collector.x,
      gameWidth() * .08,
      gameWidth() * .92
    );
  }

  /* =========================================================
     MAIN UPDATE
  ========================================================= */

  function update(delta) {
    if (!state.settings.reducedMotion) {
      state.particles.forEach(p => {
        p.y -= p.speed * delta;
        p.x += p.drift * delta;

        if (p.y < -5) {
          p.y = state.height + 5;
          p.x = Math.random() * state.width;
        }

        if (p.x < -5) p.x = state.width + 5;
        if (p.x > state.width + 5) p.x = -5;
      });
    }

    updateIceParticles(delta);

    if (state.screen !== "game" || state.gameResult) return;

    if (
      state.keys.has("ArrowLeft") ||
      state.keys.has("a") ||
      state.keys.has("A")
    ) {
      rotateBy(-75 * delta);
    }

    if (
      state.keys.has("ArrowRight") ||
      state.keys.has("d") ||
      state.keys.has("D")
    ) {
      rotateBy(75 * delta);
    }

    updateMirrorTrack(delta);

    if (state.physics.failed) return;

    enforceGameBoundaries();

    state.daySeconds = Math.min(
      CONFIG.dayDuration,
      state.daySeconds + delta
    );

    const dayProgress =
      state.daySeconds / CONFIG.dayDuration;

    const w = gameWidth();
    const h = gameHeight();

    const sunAngle =
      Math.PI + dayProgress * Math.PI;

    state.sun.x =
      w * (.5 + Math.cos(sunAngle) * .43);

    state.sun.y =
      h * (.16 + Math.sin(dayProgress * Math.PI) * .05);

    const travel =
      .5 +
      Math.sin(
        dayProgress * Math.PI * 2 - Math.PI / 2
      ) * .34;

    state.collector.x = w * travel;

    state.collector.y =
      h * (state.currentLevel === 1 ? .72 : .67);

    state.collector.radius =
      state.currentLevel === 1 ? 27 : 21;

    const hit = calculateReflection();

    state.beamHit = hit;

    state.energy = clamp(
      state.energy +
      (hit ? CONFIG.energyGain : -CONFIG.energyLoss) * delta,
      0,
      100
    );

    updateGameHud();

    if (state.energy >= 100) {
      finishLevel(true);
    } else if (
      state.energy <= 0 ||
      state.daySeconds >= CONFIG.dayDuration
    ) {
      finishLevel(false);
    }
  }

  /* =========================================================
     REFLECTION PHYSICS
  ========================================================= */

  function calculateReflection() {
    const dx = state.mirror.x - state.sun.x;
    const dy = state.mirror.y - state.sun.y;

    const length = Math.hypot(dx, dy) || 1;

    const incident = {
      x: dx / length,
      y: dy / length
    };

    const normalAngle =
      state.angle * Math.PI / 180 + Math.PI / 2;

    const normal = {
      x: Math.cos(normalAngle),
      y: Math.sin(normalAngle)
    };

    const dot =
      incident.x * normal.x +
      incident.y * normal.y;

    const reflected = {
      x: incident.x - 2 * dot * normal.x,
      y: incident.y - 2 * dot * normal.y
    };

    const tx = state.collector.x - state.mirror.x;
    const ty = state.collector.y - state.mirror.y;

    const projection =
      tx * reflected.x + ty * reflected.y;

    const closestX =
      state.mirror.x +
      reflected.x * Math.max(0, projection);

    const closestY =
      state.mirror.y +
      reflected.y * Math.max(0, projection);

    const distance = Math.hypot(
      state.collector.x - closestX,
      state.collector.y - closestY
    );

    const forward = projection > 0;

    const radius =
      state.collector.radius +
      (state.currentLevel === 2 ? 5 : 9);

    const intersects =
      forward && distance <= radius;

    const maxRay =
      Math.hypot(gameWidth(), gameHeight()) * 1.2;

    const rayLength = forward
      ? Math.min(projection, maxRay)
      : maxRay;

    state.beamEnd = {
      x: state.mirror.x + reflected.x * rayLength,
      y: state.mirror.y + reflected.y * rayLength
    };

    return intersects;
  }

  /* =========================================================
     RENDER MAIN SCREEN
  ========================================================= */

  function render() {
    drawBackground();

    ctx.save();

    state.particles.forEach(p => {
      ctx.beginPath();

      ctx.fillStyle =
        `rgba(150,225,245,${p.alpha})`;

      ctx.arc(
        p.x,
        p.y,
        p.radius,
        0,
        Math.PI * 2
      );

      ctx.fill();
    });

    const glow = ctx.createRadialGradient(
      state.width * .76,
      state.height * .48,
      0,
      state.width * .76,
      state.height * .48,
      Math.max(state.width, state.height) * .58
    );

    glow.addColorStop(0, "rgba(49,153,190,.12)");
    glow.addColorStop(1, "rgba(4,14,24,0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, state.width, state.height);

    ctx.restore();

    if (state.screen === "game") {
      renderGameCanvas();
    }
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(
      0, 0,
      state.width, state.height
    );

    gradient.addColorStop(0, "#071522");
    gradient.addColorStop(.55, "#0b2436");
    gradient.addColorStop(1, "#06111e");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, state.width, state.height);

    ctx.save();

    ctx.strokeStyle = "rgba(113,190,218,.055)";
    ctx.lineWidth = 1;

    for (let x = 0; x <= state.width; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.height);
      ctx.stroke();
    }

    for (let y = 0; y <= state.height; y += 52) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  /* =========================================================
     PHYSICS RENDERING
  ========================================================= */

  function renderPhysicsLayer(c, w, h) {
    const physics = state.physics;

    c.save();

    // Mirror track
    c.strokeStyle = "#4c9eb9";
    c.lineWidth = 5;

    c.beginPath();
    c.moveTo(physics.trackMin, state.mirror.y);
    c.lineTo(physics.trackMax, state.mirror.y);
    c.stroke();

    c.strokeStyle = "rgba(130,220,245,.25)";
    c.lineWidth = 1;

    c.beginPath();
    c.moveTo(physics.trackMin, state.mirror.y - 10);
    c.lineTo(physics.trackMax, state.mirror.y - 10);
    c.stroke();

    // Frost valve
    const valveX = w * .5;
    const valveY = state.mirror.y - 48;

    c.fillStyle =
      physics.direction > 0 ? "#39c9db" : "#e7a34e";

    c.beginPath();
    c.arc(valveX, valveY, 14, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = "#071725";
    c.font = "bold 11px monospace";
    c.textAlign = "center";

    c.fillText(
      physics.direction > 0 ? "→" : "←",
      valveX,
      valveY + 4
    );

    c.fillStyle = "#a8e8f5";
    c.fillText("FROST VALVE", valveX, valveY - 22);

    // Fracture zones
    physics.fractureZones.forEach(zone => {
      const active = isFractureActive(zone.id);
      const warning = isFractureWarning(zone.id);

      const y = h * .72 - 20;

      c.save();

      c.fillStyle = active
        ? "rgba(255,55,65,.42)"
        : warning
          ? "rgba(255,185,65,.32)"
          : "rgba(90,180,220,.15)";

      c.fillRect(zone.x, y, zone.width, 40);

      c.strokeStyle = active
        ? "#ff4e59"
        : warning
          ? "#ffc66d"
          : "#5da6c5";

      c.lineWidth = 2;

      c.strokeRect(zone.x, y, zone.width, 40);

      // Animated ice cracks
      if (active || warning) {
        c.beginPath();

        c.moveTo(zone.x + 5, y + 5);
        c.lineTo(zone.x + zone.width * .4, y + 20);
        c.lineTo(zone.x + zone.width * .6, y + 10);
        c.lineTo(zone.x + zone.width - 5, y + 35);

        c.strokeStyle =
          active ? "#ff9ba1" : "#ffe1a5";

        c.stroke();
      }

      c.fillStyle = active
        ? "#ff8d94"
        : "#d7f6ff";

      c.font = "9px monospace";
      c.textAlign = "center";

      c.fillText(
        active
          ? "DANGER"
          : warning
            ? "WARNING"
            : "FROST",
        zone.x + zone.width / 2,
        y - 5
      );

      c.restore();
    });

    // Ice particles
    physics.particles.forEach(p => {
      c.globalAlpha = Math.max(0, p.life);
      c.fillStyle = "#a8f2ff";

      c.beginPath();
      c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      c.fill();
    });

    c.globalAlpha = 1;
    c.restore();
  }

  /* =========================================================
     GAME CANVAS RENDERING
  ========================================================= */

  function renderGameCanvas() {
    if (!state.gameCtx || !state.gameCanvas) return;

    const c = state.gameCtx;
    const w = gameWidth();
    const h = gameHeight();

    c.clearRect(0, 0, w, h);

    const bg = c.createLinearGradient(0, 0, 0, h);

    bg.addColorStop(0, "rgba(6,24,38,.96)");
    bg.addColorStop(1, "rgba(4,14,25,.98)");

    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);

    // Vault grid
    c.strokeStyle = "rgba(105,190,220,.09)";
    c.lineWidth = 1;

    for (let x = 0; x < w; x += 34) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, h);
      c.stroke();
    }

    for (let y = 0; y < h; y += 34) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }

    // Floor
    c.strokeStyle = "rgba(104,190,220,.22)";

    c.beginPath();
    c.moveTo(0, h * .84);
    c.lineTo(w, h * .84);
    c.stroke();

    // Incoming sunlight
    c.save();

    c.shadowColor = "#ffd978";
    c.shadowBlur = 17;
    c.strokeStyle = "rgba(255,218,132,.86)";
    c.lineWidth = 3;

    c.beginPath();
    c.moveTo(state.sun.x, state.sun.y);
    c.lineTo(state.mirror.x, state.mirror.y);
    c.stroke();

    c.restore();

    // Sun
    c.save();

    c.shadowColor = "#ffdc83";
    c.shadowBlur = 25;

    const sunGrad = c.createRadialGradient(
      state.sun.x,
      state.sun.y,
      2,
      state.sun.x,
      state.sun.y,
      22
    );

    sunGrad.addColorStop(0, "#fff8d6");
    sunGrad.addColorStop(.35, "#ffd36d");
    sunGrad.addColorStop(1, "rgba(255,174,67,0)");

    c.fillStyle = sunGrad;
    c.beginPath();
    c.arc(state.sun.x, state.sun.y, 23, 0, Math.PI * 2);
    c.fill();

    c.restore();

    // Reflected beam
    c.save();

    c.lineCap = "round";

    c.shadowColor = state.beamHit
      ? "#b8fff1"
      : "#ffd36d";

    c.shadowBlur = state.beamHit ? 25 : 12;

    c.strokeStyle = state.beamHit
      ? "rgba(155,255,225,.95)"
      : "rgba(255,211,109,.75)";

    c.lineWidth = state.beamHit ? 5 : 3;

    c.beginPath();
    c.moveTo(state.mirror.x, state.mirror.y);
    c.lineTo(state.beamEnd.x, state.beamEnd.y);
    c.stroke();

    c.restore();

    // Collector rail
    c.strokeStyle = "rgba(100,210,232,.3)";
    c.lineWidth = 5;

    c.beginPath();
    c.moveTo(w * .08, state.collector.y + 34);
    c.lineTo(w * .92, state.collector.y + 34);
    c.stroke();

    // Collector
    c.save();

    c.shadowColor = state.beamHit
      ? "#9effe2"
      : "#49b6d4";

    c.shadowBlur = state.beamHit ? 30 : 9;

    c.fillStyle = state.beamHit
      ? "#baffeb"
      : "#367f9b";

    c.beginPath();
    c.arc(
      state.collector.x,
      state.collector.y,
      state.collector.radius,
      0,
      Math.PI * 2
    );
    c.fill();

    c.fillStyle = state.beamHit
      ? "#ffffff"
      : "#9bd9e8";

    c.beginPath();
    c.arc(
      state.collector.x,
      state.collector.y,
      state.collector.radius * .53,
      0,
      Math.PI * 2
    );
    c.fill();

    c.restore();

    // Mirror mount
    c.save();

    c.translate(state.mirror.x, state.mirror.y);

    c.fillStyle = "#294b60";

    c.beginPath();
    c.arc(0, 0, 13, 0, Math.PI * 2);
    c.fill();

    c.rotate(state.angle * Math.PI / 180);

    c.shadowColor = "#8deaff";
    c.shadowBlur = 16;

    const mirrorGrad = c.createLinearGradient(
      -37, -5, 37, 5
    );

    mirrorGrad.addColorStop(0, "#6aa6bd");
    mirrorGrad.addColorStop(.5, "#e7fbff");
    mirrorGrad.addColorStop(1, "#6aa6bd");

    c.fillStyle = mirrorGrad;
    c.fillRect(-38, -5, 76, 10);

    c.strokeStyle = "#e7fbff";
    c.lineWidth = 1;
    c.strokeRect(-38, -5, 76, 10);

    c.restore();

    c.font = "11px monospace";
    c.fillStyle = "rgba(181,224,238,.8)";

    c.fillText("SOLAR INPUT", 12, 20);

    c.fillText(
      "HELIOMIRROR",
      Math.max(12, state.mirror.x - 100),
      state.mirror.y + 35
    );

    c.fillText(
      "MOBILE COLLECTOR",
      Math.max(12, state.collector.x - 65),
      state.collector.y - 36
    );

    c.fillText(
      "TRACK / FROST-VALVE ARRAY",
      12,
      h - 12
    );

    // Physics layer
    renderPhysicsLayer(c, w, h);
  }

  /* =========================================================
     CANVAS RESIZE
  ========================================================= */

  function resizeGameCanvas() {
    if (!state.gameCanvas) return;

    const rect =
      state.gameCanvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    state.gameCanvas.width =
      Math.round(rect.width * dpr);

    state.gameCanvas.height =
      Math.round(rect.height * dpr);

    state.gameCtx =
      state.gameCanvas.getContext("2d");

    state.gameCtx.setTransform(
      dpr, 0, 0,
      dpr, 0, 0
    );
  }

  /* =========================================================
     LOADING SCREEN
  ========================================================= */

  function startLoadingSequence() {
    const messages = [
      "INITIALIZING VAULT SYSTEMS",
      "CALIBRATING HELIOSTAT ARRAY",
      "SYNCHRONIZING CRYO CORE",
      "LOADING PHYSICS ENGINE",
      "SYSTEMS READY"
    ];

    const start = performance.now();

    function tick(now) {
      const progress = Math.min(
        (now - start) / CONFIG.loadingDuration,
        1
      );

      const value = Math.round(
        (1 - Math.pow(1 - progress, 3)) * 100
      );

      DOM.progress.style.width = `${value}%`;
      DOM.percent.textContent =
        `${String(value).padStart(2, "0")}%`;

      DOM.message.textContent =
        messages[
          Math.min(
            messages.length - 1,
            Math.floor(progress * messages.length)
          )
        ];

      if (progress < 1) {
        requestAnimationFrame(tick);
      } else {
        window.setTimeout(() => {
          DOM.loading.classList.add("is-done");
          showScreen("title");
        }, 240);
      }
    }

    requestAnimationFrame(tick);
  }

  /* =========================================================
     SCREEN MANAGEMENT
  ========================================================= */

  function showScreen(name) {
    state.screen = name;

    DOM.title.classList.toggle(
      "is-hidden",
      name !== "title"
    );

    DOM.subscreen.classList.toggle(
      "is-hidden",
      name !== "subscreen" && name !== "game"
    );

    document.body.dataset.screen = name;
  }

  function setSubscreen(
    title,
    content,
    backLabel = "RETURN TO MAIN MENU"
  ) {
    DOM.subscreenTitle.textContent = title;
    DOM.subscreenContent.innerHTML = content;

    const back = document.querySelector(
      ".back-button span:last-child"
    );

    if (back) back.textContent = backLabel;

    showScreen("subscreen");
  }

  /* =========================================================
     INSTRUCTIONS
  ========================================================= */

  function openInstructions() {
    setSubscreen("HOW TO PLAY", `
      <p class="subscreen-copy">
        Guide reflected sunlight into the moving collector.
        Avoid dangerous frost fractures.
      </p>

      <ol class="manual-list">
        <li>Use A / D or arrow keys to rotate the mirror.</li>
        <li>Click the mirror to rotate by 15 degrees.</li>
        <li>Click the FROST VALVE to reverse mirror direction.</li>
        <li>Mirror movement is restricted to its track.</li>
        <li>Yellow fracture zones indicate an upcoming hazard.</li>
        <li>Red fracture zones are dangerous. Avoid them!</li>
        <li>Keep sunlight on the moving collector.</li>
        <li>Reach 100% energy before the day ends.</li>
      </ol>

      <p class="subscreen-copy">
        FIELD TIP: Watch fracture warnings and operate
        the frost valve before the dangerous zones activate.
      </p>
    `);
  }

  /* =========================================================
     LEVEL SELECTION
  ========================================================= */

  function openLevels() {
    const secondUnlocked =
      state.progress.level1Complete;

    setSubscreen("LEVEL SELECTION", `
      <p class="subscreen-copy">
        SELECT A VAULT SECTOR.
        COMPLETE EACH ARRAY TO ACCESS THE NEXT DEPTH.
      </p>

      <div class="level-grid level-grid-two">

        <button class="level-tile available" data-level="1">
          <span>SECTOR 01 · ${
            state.progress.level1Complete
              ? "CLEARED"
              : "AVAILABLE"
          }</span>

          <strong>FIRST LIGHT</strong>

          <small>INTRODUCTORY ARRAY</small>

          <b>▶ ENTER LEVEL</b>
        </button>

        <button
          class="level-tile ${
            secondUnlocked ? "available" : "locked"
          }"
          data-level="2"
          ${secondUnlocked ? "" : "disabled"}
        >
          <span>SECTOR 02 · ${
            secondUnlocked
              ? "UNLOCKED"
              : "LOCKED"
          }</span>

          <strong>FROST LINE</strong>

          <small>ADVANCED ARRAY</small>

          <b>${
            secondUnlocked
              ? "▶ ENTER LEVEL"
              : "▣ LOCKED"
          }</b>
        </button>

      </div>
    `);
  }

  /* =========================================================
     SETTINGS
  ========================================================= */

  function openSettings() {
    setSubscreen("SYSTEM SETTINGS", `
      <div class="setting-row">
        <span>INTERFACE SOUND</span>

        <button
          class="setting-toggle ${
            state.settings.sound ? "is-on" : ""
          }"
          data-setting="sound"
        >
          ${state.settings.sound ? "ON" : "OFF"}
        </button>
      </div>

      <div class="setting-row">
        <span>AMBIENT PARTICLES</span>

        <button
          class="setting-toggle ${
            !state.settings.reducedMotion ? "is-on" : ""
          }"
          data-setting="motion"
        >
          ${state.settings.reducedMotion ? "OFF" : "ON"}
        </button>
      </div>

      <div class="setting-row">
        <span>DISPLAY MODE</span>

        <button
          class="setting-toggle"
          data-setting="fullscreen"
        >
          ${
            document.fullscreenElement
              ? "EXIT FULLSCREEN"
              : "FULLSCREEN"
          }
        </button>
      </div>

      <p class="subscreen-copy settings-note">
        GAME VERSION ${CONFIG.version}
      </p>
    `);
  }

  /* =========================================================
     START LEVEL
  ========================================================= */

  function startLevel(level) {
    if (
      level === 2 &&
      !state.progress.level1Complete
    ) return;

    state.currentLevel = level;

    state.angle = level === 1 ? -42 : -30;
    state.energy = 48;
    state.daySeconds = 0;
    state.gameResult = "";

    state.beamHit = false;
    state.keys.clear();

    initializePhysics();

    setSubscreen(
      `SECTOR 0${level} // ${
        level === 1 ? "FIRST LIGHT" : "FROST LINE"
      }`,
      `
      <div class="game-hud">

        <div class="game-hud-cell">
          <span>VAULT TEMP</span>
          <strong>−196.4°C</strong>
        </div>

        <div class="game-hud-cell">
          <span>BEAM STATUS</span>
          <strong id="beam-status" class="warning">
            SEARCHING
          </strong>
        </div>

        <div class="game-hud-cell">
          <span>VAULT TIME</span>
          <strong id="day-clock">00:00</strong>
        </div>

      </div>

      <div class="game-hud energy-hud">
        <div class="energy-label">
          <span>COLLECTOR ENERGY</span>
          <strong id="energy-value">48%</strong>
        </div>

        <div class="energy-track">
          <span id="energy-fill" style="width:48%"></span>
        </div>
      </div>

      <div
        class="puzzle-stage canvas-stage"
        id="puzzle-stage"
        style="position:relative;overflow:hidden;min-height:300px"
      >
        <canvas
          id="gameplay-canvas"
          style="position:absolute;inset:0;width:100%;height:100%;cursor:crosshair"
          aria-label="Interactive sunlight reflection puzzle"
        ></canvas>

        <span class="stage-label source-label">
          SOLAR INPUT
        </span>

        <span class="stage-label target-label">
          TRACK-DRIVEN COLLECTOR
        </span>
      </div>

      <div class="alignment-panel">

        <div>
          <span class="readout-key">MIRROR ANGLE</span>
          <strong id="angle-value">−42°</strong>
        </div>

        <div class="alignment-target">
          <span class="readout-key">CONTROL</span>
          <strong>15° / CLICK</strong>
        </div>

        <div>
          <span class="readout-key">DAY CYCLE</span>
          <strong>12 HOURS</strong>
        </div>

      </div>

      <p class="subscreen-copy game-instruction">
        Aim the reflected ray at the moving collector.
        Use A / D to rotate.
        Click the FROST VALVE to reverse track direction.
        Avoid red fracture zones.
      </p>

      <div class="game-controls">

        <button class="menu-button" data-game="left">
          ↶ &nbsp; ROTATE −15°
        </button>

        <button class="menu-button primary" data-game="right">
          ↻ &nbsp; ROTATE +15°
        </button>

        <button class="menu-button" data-game="valve">
          ⇄ &nbsp; FROST VALVE
        </button>

        <button class="menu-button" data-game="reset">
          RESTART DAY
        </button>

      </div>

      <div id="level-feedback" class="level-feedback">
        KEEP THE COLLECTOR ILLUMINATED TO BUILD ENERGY
      </div>
      `,
      "BACK TO LEVEL SELECT"
    );

    showScreen("game");

    state.gameCanvas =
      document.getElementById("gameplay-canvas");

    state.gameCtx =
      state.gameCanvas.getContext("2d");

    requestAnimationFrame(() => {
      resizeGameCanvas();
      initializePhysics();
    });

    playTone(440, .08);
  }

  /* =========================================================
     HUD
  ========================================================= */

  function updateGameHud() {
    const energy =
      document.getElementById("energy-value");

    const fill =
      document.getElementById("energy-fill");

    const angle =
      document.getElementById("angle-value");

    const clock =
      document.getElementById("day-clock");

    const status =
      document.getElementById("beam-status");

    if (energy) {
      energy.textContent =
        `${Math.round(state.energy)}%`;
    }

    if (fill) {
      fill.style.width = `${state.energy}%`;
    }

    if (angle) {
      angle.textContent =
        `${Math.round(state.angle)}°`;
    }

    if (clock) {
      const hour = Math.min(
        12,
        Math.floor(
          state.daySeconds / CONFIG.dayDuration * 12
        )
      );

      clock.textContent =
        `${String(hour).padStart(2, "0")}:00`;
    }

    if (status) {
      status.textContent = state.beamHit
        ? "COLLECTING"
        : "MISALIGNED";

      status.className =
        state.beamHit ? "stable" : "warning";
    }
  }

  /* =========================================================
     LEVEL COMPLETION
  ========================================================= */

  function finishLevel(won) {
    if (state.gameResult) return;

    state.gameResult = won ? "won" : "lost";
    state.keys.clear();

    const feedback =
      document.getElementById("level-feedback");

    const status =
      document.getElementById("beam-status");

    if (won) {
      if (state.currentLevel === 1) {
        state.progress.level1Complete = true;
      } else {
        state.progress.level2Complete = true;
      }

      saveProgress();

      if (feedback) {
        feedback.textContent =
          "SECTOR STABLE — COLLECTOR FULLY CHARGED";

        feedback.classList.add("success");
      }

      if (status) {
        status.textContent = "STABLE";
        status.className = "stable";
      }

      playTone(880, .25);

    } else {
      if (feedback) {
        feedback.textContent =
          state.energy <= 0
            ? "COLLECTOR OFFLINE — ENERGY DEPLETED"
            : "DAY CYCLE COMPLETE — RESTART THE ARRAY";
      }

      playTone(150, .3);
    }

    addResultButton(
      won
        ? state.currentLevel === 1
          ? "PROCEED TO SECTOR 02 →"
          : "RETURN TO LEVEL SELECT"
        : "↻ RESTART DAY",
      won
        ? state.currentLevel === 1
          ? "next"
          : "levels"
        : "reset"
    );
  }

  /* =========================================================
     AUDIO
  ========================================================= */

  function playTone(frequency, duration) {
    if (!state.settings.sound) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioCtx) return;

      state.audioContext =
        state.audioContext || new AudioCtx();

      if (state.audioContext.state === "suspended") {
        state.audioContext.resume();
      }

      const oscillator =
        state.audioContext.createOscillator();

      const gain =
        state.audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;

      gain.gain.setValueAtTime(
        .045,
        state.audioContext.currentTime
      );

      gain.gain.exponentialRampToValueAtTime(
        .001,
        state.audioContext.currentTime + duration
      );

      oscillator.connect(gain);
      gain.connect(state.audioContext.destination);

      oscillator.start();

      oscillator.stop(
        state.audioContext.currentTime + duration
      );

    } catch (_) {}
  }

  /* =========================================================
     FULLSCREEN
  ========================================================= */

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }

      if (
        state.screen === "subscreen" &&
        DOM.subscreenTitle.textContent === "SYSTEM SETTINGS"
      ) {
        openSettings();
      }

    } catch (_) {
      setSubscreen(
        "FULLSCREEN UNAVAILABLE",
        `<p class="subscreen-copy">
          Your browser did not allow fullscreen mode.
        </p>`
      );
    }
  }

  /* =========================================================
     INPUT CONTROLS
  ========================================================= */

  function bindInput() {
    document.addEventListener("click", event => {

      const actionButton =
        event.target.closest("[data-action]");

      if (actionButton) {
        handleAction(actionButton.dataset.action);
        return;
      }

      const levelButton =
        event.target.closest("[data-level]");

      if (levelButton && !levelButton.disabled) {
        startLevel(Number(levelButton.dataset.level));
        return;
      }

      const settingButton =
        event.target.closest("[data-setting]");

      if (settingButton) {
        handleSetting(settingButton.dataset.setting);
        return;
      }

      const gameButton =
        event.target.closest("[data-game]");

      if (gameButton) {
        handleGameAction(gameButton.dataset.game);
      }
    });

    DOM.subscreenContent.addEventListener(
      "click",
      event => {
        if (
          state.screen !== "game" ||
          !state.gameCanvas ||
          state.gameResult ||
          event.target !== state.gameCanvas
        ) return;

        const rect =
          state.gameCanvas.getBoundingClientRect();

        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;

        // Frost valve click
        const valveX = gameWidth() * .5;
        const valveY = state.mirror.y - 48;

        if (
          Math.hypot(
            x - valveX,
            y - valveY
          ) < 25
        ) {
          toggleFrostValve();
          return;
        }

        // Mirror rotation click
        if (
          Math.hypot(
            x - state.mirror.x,
            y - state.mirror.y
          ) < 85
        ) {
          rotateBy(
            x < state.mirror.x ? -15 : 15
          );

          playTone(560, .05);
        }
      }
    );

    window.addEventListener("keydown", event => {
      if (
        state.screen === "game" &&
        [
          "ArrowLeft",
          "ArrowRight",
          "a",
          "A",
          "d",
          "D"
        ].includes(event.key)
      ) {
        event.preventDefault();
        state.keys.add(event.key);
      }

      handleKeyDown(event);
    });

    window.addEventListener("keyup", event => {
      state.keys.delete(event.key);
    });

    window.addEventListener("blur", () => {
      state.keys.clear();
    });

    document.addEventListener(
      "fullscreenchange",
      () => {
        if (
          state.screen === "subscreen" &&
          DOM.subscreenTitle.textContent === "SYSTEM SETTINGS"
        ) {
          openSettings();
        }

        requestAnimationFrame(resizeGameCanvas);
      }
    );
  }

  /* =========================================================
     ACTION HANDLERS
  ========================================================= */

  function handleSetting(key) {
    if (key === "sound") {
      state.settings.sound = !state.settings.sound;
    }

    if (key === "motion") {
      state.settings.reducedMotion =
        !state.settings.reducedMotion;
    }

    if (key === "fullscreen") {
      toggleFullscreen();
      return;
    }

    if (state.settings.sound) {
      playTone(660, .07);
    }

    openSettings();
  }

  function handleGameAction(action) {
    if (action === "left") {
      rotateBy(-15);
      playTone(520, .05);
    }

    if (action === "right") {
      rotateBy(15);
      playTone(620, .05);
    }

    if (action === "valve") {
      toggleFrostValve();
    }

    if (action === "reset") {
      startLevel(state.currentLevel);
    }

    if (action === "next") {
      startLevel(2);
    }

    if (action === "levels") {
      openLevels();
    }
  }

  function handleAction(action) {
    switch (action) {
      case "play":
        startLevel(
          state.progress.level1Complete ? 2 : 1
        );
        break;

      case "levels":
        openLevels();
        break;

      case "instructions":
        openInstructions();
        break;

      case "settings":
        openSettings();
        break;

      case "back":
        if (
          state.screen === "game" ||
          (
            state.screen === "subscreen" &&
            DOM.subscreenTitle.textContent.startsWith("SECTOR")
          )
        ) {
          openLevels();
        } else {
          showScreen("title");
        }
        break;

      case "home":
        showScreen("title");
        break;
    }
  }

  function handleKeyDown(event) {
    if (state.screen === "loading") return;

    if (CONFIG.keys.back.includes(event.key)) {
      if (
        state.screen === "game" ||
        state.screen === "subscreen"
      ) {
        if (
          DOM.subscreenTitle.textContent.startsWith("SECTOR")
        ) {
          openLevels();
        } else {
          showScreen("title");
        }
      }

      return;
    }

    if (
      CONFIG.keys.confirm.includes(event.key) &&
      state.screen === "title"
    ) {
      event.preventDefault();
      handleAction("play");
    }
  }

  /* =========================================================
     START APPLICATION
  ========================================================= */

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      initialize,
      { once: true }
    );
  } else {
    initialize();
  }

})();
