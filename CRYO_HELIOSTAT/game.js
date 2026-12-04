/* =========================================================
   CRYO HELIOSTAT v5.0
   COMPLETE UPDATED GAME ENGINE
   LEVEL 1 + LEVEL 2 + VISUAL EFFECTS
   Vanilla JavaScript + HTML5 Canvas
========================================================= */

(() => {
  "use strict";

  const CONFIG = {
    version: "5.0.0",
    loadingDuration: 1200,
    particleCount: 90,
    level1Duration: 120,
    level2Duration: 180,
    initialEnergy: 65
  };

  const DOM = {
    canvas: document.getElementById("game-canvas"),
    loading: document.getElementById("loading-screen"),
    progress: document.getElementById("loading-progress"),
    percent: document.getElementById("loading-percent"),
    title: document.getElementById("title-screen"),
    subscreen: document.getElementById("subscreen")
  };

  if (!DOM.canvas) {
    console.error("CRYO HELIOSTAT: game-canvas not found.");
    return;
  }

  const ctx = DOM.canvas.getContext("2d");

  const STORAGE_KEY = "cryo-heliostat-progress-v2";

  const state = {
    screen: "loading",
    running: true,
    paused: false,
    lastTime: 0,
    elapsed: 0,
    width: 1,
    height: 1,
    dpr: 1,
    currentLevel: 1,
    gameResult: "",
    energy: 65,
    daySeconds: 0,
    angle: -42,
    progress: loadProgress(),
    particles: [],
    effects: [],
    level1: null,
    level2: null
  };

  /* =========================================================
     VISUAL EFFECTS ENGINE
  ========================================================= */

  const VFX = {
    time: 0,
    particles: [],
    shake: 0,
    shakeX: 0,
    shakeY: 0,
    flash: 0,
    empPulse: 0,
    lastBeamHit: false,
    audio: null
  };

  function addVFX(x, y, color, count = 12, speed = 90) {
    for (let i = 0; i < count; i++) {
      const angle = random(0, Math.PI * 2);
      const velocity = random(speed * .3, speed);

      VFX.particles.push({
        x,
        y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: random(.35, 1),
        maxLife: 1,
        size: random(1.5, 4),
        color
      });
    }

    if (VFX.particles.length > 450) {
      VFX.particles.splice(0, VFX.particles.length - 450);
    }
  }

  function updateVFX(delta) {
    VFX.time += delta;

    VFX.shake = Math.max(0, VFX.shake - delta * 24);
    VFX.flash = Math.max(0, VFX.flash - delta * 2.5);
    VFX.empPulse = Math.max(0, VFX.empPulse - delta);

    VFX.shakeX = random(-VFX.shake, VFX.shake);
    VFX.shakeY = random(-VFX.shake, VFX.shake);

    for (const p of VFX.particles) {
      p.x += p.vx * delta;
      p.y += p.vy * delta;
      p.vy += 20 * delta;
      p.life -= delta;
    }

    VFX.particles = VFX.particles.filter(p => p.life > 0);

    // Ambient snowfall
    if (Math.random() < delta * 28) {
      VFX.particles.push({
        x: random(0, getW()),
        y: -5,
        vx: random(-12, 12),
        vy: random(12, 35),
        life: random(3, 7),
        maxLife: 7,
        size: random(1, 3),
        color: "#c9f4ff"
      });
    }
  }

  function drawVFXParticles() {
    ctx.save();

    for (const p of VFX.particles) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 9;
      ctx.shadowColor = p.color;

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawSunRays() {
    const x = getW() * .12;
    const y = getH() * .17;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(VFX.time * .08);

    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);

      const pulse = 30 + Math.sin(VFX.time * 2 + i) * 5;

      const gradient = ctx.createLinearGradient(0, 0, 0, -pulse - 45);
      gradient.addColorStop(0, "rgba(255,220,140,.22)");
      gradient.addColorStop(1, "rgba(255,220,140,0)");

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(-3, -20);
      ctx.lineTo(3, -20);
      ctx.lineTo(7, -pulse - 45);
      ctx.lineTo(-7, -pulse - 45);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawAmbientLighting() {
    const w = getW();
    const h = getH();

    const glow = ctx.createRadialGradient(
      w * .5, h * .45, 20,
      w * .5, h * .45, Math.max(w, h) * .75
    );

    glow.addColorStop(0, "rgba(60,160,210,.04)");
    glow.addColorStop(1, "rgba(0,0,0,.38)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  }

  function drawFrostOverlay() {
    const w = getW();
    const h = getH();

    ctx.save();

    const frost = ctx.createLinearGradient(0, h - 35, 0, h);
    frost.addColorStop(0, "rgba(150,225,255,0)");
    frost.addColorStop(1, "rgba(150,225,255,.16)");

    ctx.fillStyle = frost;
    ctx.fillRect(0, h - 35, w, 35);

    ctx.strokeStyle = "rgba(170,235,255,.2)";
    ctx.lineWidth = 1;

    for (let i = 0; i < 12; i++) {
      const x = (i * 83 + VFX.time * 3) % w;
      const y = h - 5 - Math.sin(i * 2 + VFX.time) * 8;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 7, y - 12);
      ctx.lineTo(x + 12, y - 4);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBeamGlow(path, color = "#ffe49a") {
    if (!path || path.length < 2) return;

    ctx.save();

    ctx.beginPath();
    ctx.moveTo(path[0].x, path[0].y);

    for (let i = 1; i < path.length; i++) {
      ctx.lineTo(path[i].x, path[i].y);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 9;
    ctx.globalAlpha = .12;
    ctx.shadowBlur = 24;
    ctx.shadowColor = color;
    ctx.stroke();

    ctx.globalAlpha = .35;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.restore();
  }

  function drawCollectorPulse(collector, active) {
    if (!active) return;

    const pulse = 1 + Math.sin(VFX.time * 5) * .12;

    ctx.save();
    ctx.strokeStyle = "#7affd3";
    ctx.lineWidth = 2;
    ctx.globalAlpha = .6;
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#65f2c3";

    ctx.beginPath();
    ctx.arc(
      collector.x,
      collector.y,
      collector.radius * pulse + 8,
      0,
      Math.PI * 2
    );
    ctx.stroke();

    ctx.restore();
  }

  function drawEMPShockwave() {
    if (state.currentLevel !== 2 || !state.level2) return;

    const emp = state.level2.emp;

    if (!emp.active && !emp.warning) return;

    const cx = getW() * .5;
    const cy = getH() * .5;

    const progress = emp.active
      ? 1 - emp.lockRemaining / emp.lockDuration
      : .25;

    const radius = 30 + progress * Math.max(getW(), getH()) * .6;

    ctx.save();

    ctx.strokeStyle = emp.active
      ? "rgba(70,160,255,.75)"
      : "rgba(255,210,100,.55)";

    ctx.lineWidth = 3;
    ctx.shadowBlur = 18;
    ctx.shadowColor = "#55aaff";

    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawIceCrack(x, y) {
    ctx.save();

    ctx.strokeStyle = "rgba(170,235,255,.85)";
    ctx.lineWidth = 1.5;
    ctx.shadowBlur = 8;
    ctx.shadowColor = "#8deaff";

    ctx.beginPath();
    ctx.moveTo(x - 18, y);
    ctx.lineTo(x - 5, y + 7);
    ctx.lineTo(x + 2, y - 5);
    ctx.lineTo(x + 11, y + 9);
    ctx.lineTo(x + 20, y - 2);
    ctx.stroke();

    ctx.restore();
  }

  /* =========================================================
     STORAGE
  ========================================================= */

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
      );

      return {
        level1Complete: saved.level1Complete === true,
        level2Complete: saved.level2Complete === true
      };
    } catch {
      return {
        level1Complete: false,
        level2Complete: false
      };
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(state.progress)
      );
    } catch {}
  }

  /* =========================================================
     HELPERS
  ========================================================= */

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function random(min, max) {
    return Math.random() * (max - min) + min;
  }

  function getW() {
    return state.width;
  }

  function getH() {
    return state.height;
  }

  function distanceToSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const length = dx * dx + dy * dy;

    if (!length) return Math.hypot(px - ax, py - ay);

    const t = clamp(
      ((px - ax) * dx + (py - ay) * dy) / length,
      0,
      1
    );

    return Math.hypot(
      px - (ax + t * dx),
      py - (ay + t * dy)
    );
  }

  function angleDifference(a, b) {
    return Math.atan2(
      Math.sin(a - b),
      Math.cos(a - b)
    );
  }

  /* =========================================================
     INITIALIZATION
  ========================================================= */

  function initialize() {
    resizeCanvas();
    createParticles();
    createInterface();
    bindInput();

    window.addEventListener("resize", resizeCanvas);

    startLoading();
    requestAnimationFrame(gameLoop);
  }

  function resizeCanvas() {
    const rect = DOM.canvas.getBoundingClientRect();

    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(1, rect.width);
    state.height = Math.max(1, rect.height);

    DOM.canvas.width = Math.round(state.width * state.dpr);
    DOM.canvas.height = Math.round(state.height * state.dpr);

    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    if (state.screen === "game") {
      if (state.currentLevel === 1) initializeLevel1();
      else initializeLevel2();
    }
  }

  function createParticles() {
    state.particles = Array.from(
      { length: CONFIG.particleCount },
      () => ({
        x: random(0, getW()),
        y: random(0, getH()),
        radius: random(.5, 2),
        speed: random(5, 20),
        alpha: random(.1, .5)
      })
    );
  }

  /* =========================================================
     LOADING
  ========================================================= */

  function startLoading() {
    let value = 0;

    const timer = setInterval(() => {
      value += 10;

      if (DOM.progress) DOM.progress.style.width = value + "%";
      if (DOM.percent) DOM.percent.textContent = value + "%";

      if (value >= 100) {
        clearInterval(timer);

        if (DOM.loading) DOM.loading.style.display = "none";
        if (DOM.title) DOM.title.style.display = "";

        state.screen = "menu";
      }
    }, CONFIG.loadingDuration / 10);
  }

  /* =========================================================
     GAME INTERFACE
  ========================================================= */

  function createInterface() {
    const parent = DOM.canvas.parentElement;
    if (!parent) return;

    if (getComputedStyle(parent).position === "static") {
      parent.style.position = "relative";
    }

    if (document.getElementById("cryo-game-ui")) return;

    const style = document.createElement("style");

    style.textContent = `
      .cryo-game-ui {
        position:absolute; inset:0; z-index:10;
        display:none; flex-direction:column;
        justify-content:space-between; padding:10px;
        pointer-events:none; color:#d9f5ff;
        font-family:monospace;
      }

      .cryo-game-ui button {
        pointer-events:auto; cursor:pointer;
        background:#092638; color:#8ff8ff;
        border:1px solid #398ba7; padding:9px 12px;
        font:10px monospace;
        transition:background .2s, box-shadow .2s, transform .2s;
      }

      .cryo-game-ui button:hover {
        background:#15516a;
        box-shadow:0 0 12px rgba(85,220,255,.5);
        transform:translateY(-1px);
      }

      .cryo-game-ui button:disabled {
        opacity:.35; cursor:not-allowed;
        border-color:#ff6478; color:#ff6478;
      }

      .cryo-hud {
        display:grid; grid-template-columns:repeat(3,1fr); gap:6px;
      }

      .cryo-hud > div {
        background:rgba(3,18,31,.92);
        padding:8px; border:1px solid #24546c; font-size:9px;
      }

      .cryo-hud strong {
        display:block; font-size:14px; margin-top:5px;
      }

      .cryo-bar {
        height:5px; background:#173849; margin-top:5px;
      }

      .cryo-bar i {
        display:block; height:100%; width:65%;
        background:#55f0ed; transition:width .2s;
      }

      .cryo-controls, .l2-controls {
        display:flex; flex-wrap:wrap;
        justify-content:center; gap:5px; pointer-events:auto;
      }

      .cryo-panel {
        margin-top:7px; padding:8px;
        background:rgba(3,18,31,.94);
        border:1px solid #24546c; font-size:9px;
        pointer-events:auto;
      }

      .l2-energy {
        display:grid; grid-template-columns:1fr 1fr; gap:8px;
      }

      .l2-energy > div { padding:7px; background:#102f43; }
      .l2-energy strong { display:block; font-size:14px; margin:5px 0; }

      .l2-status {
        display:flex; justify-content:space-between;
        flex-wrap:wrap; gap:8px; padding:8px 0; color:#7ddfff;
      }

      .l2-controls { margin-top:7px; }
      .l2-controls button.selected {
        background:#17647b; border-color:#a1f7ff;
        box-shadow:0 0 12px rgba(85,220,255,.4);
      }

      .cryo-warning {
        padding:7px; text-align:center;
        color:#ffd078; font-size:10px;
      }

      .cryo-result {
        position:absolute; inset:0; z-index:30;
        display:none; align-items:center; justify-content:center;
        background:rgba(2,12,23,.94); padding:20px;
        pointer-events:auto; text-align:center;
      }

      .cryo-result-card {
        max-width:380px; width:100%; padding:25px;
        background:#0b2638; border:1px solid #55d2ef;
        color:#d9f5ff; box-shadow:0 0 30px rgba(70,210,255,.15);
      }

      .cryo-result-card h2 { color:#8ff8ff; }
      .cryo-result-card button { margin:5px; }

      @media(max-width:600px) {
        .cryo-game-ui { padding:5px; }
        .cryo-hud > div { padding:5px; }
        .cryo-hud strong { font-size:11px; }
        .cryo-game-ui button { padding:7px 8px; }
      }
    `;

    document.head.appendChild(style);

    const ui = document.createElement("div");
    ui.className = "cryo-game-ui";
    ui.id = "cryo-game-ui";

    ui.innerHTML = `
      <div>
        <div class="cryo-hud">
          <div>
            ENERGY
            <strong id="energy-value">65%</strong>
            <div class="cryo-bar"><i id="energy-fill"></i></div>
          </div>

          <div>
            VAULT CLOCK
            <strong id="game-clock">00:00</strong>
            <div class="cryo-bar"><i id="day-progress"></i></div>
          </div>

          <div>
            MIRROR ANGLE
            <strong id="mirror-angle">-42°</strong>
            <span id="alignment-status">NOT ALIGNED</span>
          </div>
        </div>

        <div id="level2-panel" class="cryo-panel" style="display:none">
          <div class="l2-energy">
            <div>
              UPPER COLLECTOR
              <strong id="l2-energy-0">100%</strong>
              <div class="cryo-bar"><i id="l2-fill-0"></i></div>
            </div>
            <div>
              LOWER COLLECTOR
              <strong id="l2-energy-1">100%</strong>
              <div class="cryo-bar"><i id="l2-fill-1"></i></div>
            </div>
          </div>

          <div class="l2-status">
            <span id="l2-emp-status">EMP STANDBY</span>
            <span id="l2-fracture-status">FRACTURES STABLE</span>
          </div>

          <div class="l2-controls">
            <button data-l2-switch="0">UPPER VALVE</button>
            <button data-l2-switch="1">LOWER VALVE</button>
            <button data-l2-switch="2">CENTRAL VALVE</button>
          </div>

          <div class="l2-controls">
            <button data-l2-mirror="0">MIRROR 1</button>
            <button data-l2-mirror="1">MIRROR 2</button>
            <button data-l2-mirror="2">MIRROR 3</button>
            <button data-l2-mirror="3">MIRROR 4</button>
            <button data-l2-rotate="-5">ROTATE -</button>
            <button data-l2-rotate="5">ROTATE +</button>
          </div>

          <div id="l2-message" class="cryo-warning">DUAL VAULT ONLINE</div>
        </div>

        <div id="tutorial-panel" class="cryo-panel">
          <strong id="tutorial-title">TRAINING VAULT</strong>
          <p id="tutorial-message">Rotate your mirror to redirect sunlight.</p>
          <small id="tutorial-hint">USE A / D TO ROTATE</small>
        </div>

        <div id="fracture-warning" class="cryo-warning" style="display:none">
          FROST FRACTURE WARNING
        </div>

        <div id="level-feedback" class="cryo-warning">SYSTEM READY</div>
      </div>

      <div class="cryo-controls">
        <button data-action="left">ROTATE LEFT</button>
        <button data-action="right">ROTATE RIGHT</button>
        <button data-action="valve">FROST VALVE</button>
        <button data-action="pause">PAUSE</button>
        <button data-action="exit">EXIT</button>
      </div>
    `;

    const result = document.createElement("div");
    result.className = "cryo-result";
    result.id = "game-result";

    result.innerHTML = `
      <div class="cryo-result-card">
        <h2 id="result-heading">MISSION COMPLETE</h2>
        <p id="result-description"></p>
        <button id="result-retry">RETRY</button>
        <button id="result-next">NEXT LEVEL</button>
      </div>
    `;

    parent.appendChild(ui);
    parent.appendChild(result);

    ui.querySelector('[data-action="left"]').onclick = () => rotateMirror(-5);
    ui.querySelector('[data-action="right"]').onclick = () => rotateMirror(5);
    ui.querySelector('[data-action="valve"]').onclick = toggleLevel1Valve;
    ui.querySelector('[data-action="pause"]').onclick = togglePause;
    ui.querySelector('[data-action="exit"]').onclick = exitGame;

    ui.querySelectorAll("[data-l2-switch]").forEach(button => {
      button.onclick = () => useLevel2Switch(Number(button.dataset.l2Switch));
    });

    ui.querySelectorAll("[data-l2-mirror]").forEach(button => {
      button.onclick = () => selectLevel2Mirror(Number(button.dataset.l2Mirror));
    });

    ui.querySelectorAll("[data-l2-rotate]").forEach(button => {
      button.onclick = () => rotateLevel2Mirror(Number(button.dataset.l2Rotate));
    });

    document.getElementById("result-retry").onclick =
      () => startLevel(state.currentLevel);

    document.getElementById("result-next").onclick =
      () => startLevel(2);
  }

  /* =========================================================
     LEVEL 1 INITIALIZATION
  ========================================================= */

  function initializeLevel1() {
    const w = getW();
    const h = getH();

    state.level1 = {
      mirror: { x: w * .42, y: h * .70, angle: -42, direction: 1 },
      collector: { x: w * .78, y: h * .70, direction: 1, radius: 23 },
      energy: CONFIG.initialEnergy,
      beamHit: false,
      fractures: [
        { x: w * .28, offset: 0 },
        { x: w * .57, offset: 4 },
        { x: w * .78, offset: 8 }
      ],
      fractureCycle: 12,
      warning: 3,
      active: 3,
      elapsed: 0,
      alignmentTime: 0
    };

    state.energy = CONFIG.initialEnergy;
    state.angle = -42;
    state.daySeconds = 0;

    showFeedback("LEVEL 1 TRAINING VAULT READY");
  }

  /* =========================================================
     LEVEL 2 INITIALIZATION
  ========================================================= */

  function initializeLevel2() {
    const w = getW();
    const h = getH();

    state.level2 = {
      elapsed: 0,
      dayDuration: CONFIG.level2Duration,
      energy: [100, 100],

      collectors: [
        { x: w * .82, y: h * .39, direction: -1, radius: 18 },
        { x: w * .82, y: h * .75, direction: -1, radius: 18 }
      ],

      mirrors: [
        { x: w * .27, y: h * .39, angle: 20, lane: 0, speed: 35 },
        { x: w * .55, y: h * .39, angle: 0, lane: 0, speed: -25 },
        { x: w * .27, y: h * .75, angle: 20, lane: 1, speed: 35 },
        { x: w * .55, y: h * .75, angle: 0, lane: 1, speed: -25 }
      ],

      switches: [
        { name: "UPPER VALVE", direction: 1 },
        { name: "LOWER VALVE", direction: 1 },
        { name: "CENTRAL VALVE", direction: 1 }
      ],

      selectedMirror: 0,
      lastUsedSwitch: 0,

      emp: {
        timer: 19,
        warning: false,
        active: false,
        warningRemaining: 0,
        lockRemaining: 0,
        lockedSwitch: -1,
        interval: 22,
        warningDuration: 3,
        lockDuration: 6
      },

      fractures: [
        { x: w * .40, lane: 0, offset: 0 },
        { x: w * .68, lane: 0, offset: 3 },
        { x: w * .40, lane: 1, offset: 2 },
        { x: w * .68, lane: 1, offset: 5 }
      ],

      fractureCycle: 10,
      fractureWarning: 3,
      fractureActive: 2,
      beamHits: [false, false],
      beamPaths: [[], []]
    };

    state.energy = 100;
    state.daySeconds = 0;
    state.angle = 20;

    showFeedback("DUAL TARGET VAULT ONLINE");
    updateLevel2HUD();
  }

  /* =========================================================
     START LEVEL
  ========================================================= */

  function startLevel(level = 1) {
    state.currentLevel = level;
    state.screen = "game";
    state.gameResult = "";
    state.paused = false;
    state.elapsed = 0;
    state.daySeconds = 0;

    VFX.particles = [];
    VFX.shake = 0;
    VFX.flash = 0;

    const ui = document.getElementById("cryo-game-ui");
    const result = document.getElementById("game-result");
    const panel = document.getElementById("level2-panel");
    const tutorial = document.getElementById("tutorial-panel");

    if (ui) ui.style.display = "flex";
    if (result) result.style.display = "none";
    if (panel) panel.style.display = level === 2 ? "block" : "none";
    if (tutorial) tutorial.style.display = level === 1 ? "block" : "none";

    if (DOM.title) DOM.title.style.display = "none";
    if (DOM.subscreen) DOM.subscreen.style.display = "none";

    if (level === 1) initializeLevel1();
    else initializeLevel2();

    updateHUD();
  }

  /* =========================================================
     LEVEL 1 CONTROLS
  ========================================================= */

  function rotateMirror(degrees) {
    if (state.screen !== "game" || state.gameResult || state.paused) return;

    if (state.currentLevel === 1) {
      const l1 = state.level1;

      l1.mirror.angle = clamp(l1.mirror.angle + degrees, -70, 70);
      state.angle = l1.mirror.angle;

      addVFX(l1.mirror.x, l1.mirror.y, "#9beeff", 5, 35);
    } else {
      rotateLevel2Mirror(degrees);
    }

    playTone(550, .05);
    updateHUD();
  }

  function toggleLevel1Valve() {
    if (state.currentLevel !== 1 || state.gameResult || state.paused) return;

    state.level1.mirror.direction *= -1;

    addVFX(
      state.level1.mirror.x,
      state.level1.mirror.y,
      "#75eaff",
      20,
      100
    );

    VFX.shake = 3;

    showFeedback("FROST VALVE ACTIVATED");
    playTone(620, .1);
  }

  /* =========================================================
     LEVEL 1 REFLECTION
  ========================================================= */

  function calculateLevel1Beam() {
    const l1 = state.level1;

    const sun = { x: getW() * .12, y: getH() * .17 };
    const mirror = l1.mirror;
    const collector = l1.collector;

    const incoming = Math.atan2(
      mirror.y - sun.y,
      mirror.x - sun.x
    );

    const reflected = 2 * mirror.angle * Math.PI / 180 - incoming;

    const end = {
      x: mirror.x + Math.cos(reflected) * getW() * 1.5,
      y: mirror.y + Math.sin(reflected) * getW() * 1.5
    };

    l1.beamHit = distanceToSegment(
      collector.x,
      collector.y,
      mirror.x,
      mirror.y,
      end.x,
      end.y
    ) < collector.radius;

    l1.beamEnd = end;
  }

  /* =========================================================
     LEVEL 1 UPDATE
  ========================================================= */

  function updateLevel1(delta) {
    const l1 = state.level1;

    l1.elapsed += delta;
    state.daySeconds += delta;

    const w = getW();

    l1.mirror.x += l1.mirror.direction * 35 * delta;

    if (l1.mirror.x < w * .12 || l1.mirror.x > w * .65) {
      l1.mirror.x = clamp(l1.mirror.x, w * .12, w * .65);
      l1.mirror.direction *= -1;
    }

    const speed = 25 + state.daySeconds * .25;

    l1.collector.x += l1.collector.direction * speed * delta;

    if (l1.collector.x > w * .88) {
      l1.collector.x = w * .88;
      l1.collector.direction = -1;
    }

    if (l1.collector.x < w * .62) {
      l1.collector.x = w * .62;
      l1.collector.direction = 1;
    }

    calculateLevel1Beam();

    l1.energy = clamp(
      l1.energy + (l1.beamHit ? 1.2 : -.65) * delta,
      0,
      100
    );

    state.energy = l1.energy;

    const warning = l1.fractures.some(
      z => getLevel1Fracture(z) === "warning"
    );

    const collision = l1.fractures.some(z =>
      getLevel1Fracture(z) === "active" &&
      Math.abs(z.x - l1.mirror.x) < 22
    );

    if (collision) {
      addVFX(l1.mirror.x, l1.mirror.y, "#ff6577", 40, 180);
      VFX.shake = 12;
      VFX.flash = 1;
      finishGame("lose", "FROST FRACTURE COLLISION");
      return;
    }

    const warningElement = document.getElementById("fracture-warning");

    if (warningElement) {
      warningElement.style.display = warning ? "block" : "none";
    }

    updateHUD();

    if (l1.energy <= 0) {
      finishGame("lose", "ENERGY DEPLETED");
      return;
    }

    if (state.daySeconds >= CONFIG.level1Duration) {
      finishGame("win", "LEVEL 1 — TRAINING VAULT STABILIZED");
    }
  }

  function getLevel1Fracture(zone) {
    const cycle =
      (state.daySeconds + zone.offset) % state.level1.fractureCycle;

    if (cycle < state.level1.warning) return "warning";

    if (cycle < state.level1.warning + state.level1.active) {
      return "active";
    }

    return "safe";
  }

  /* =========================================================
     LEVEL 2 SWITCH SYSTEM
  ========================================================= */

  function useLevel2Switch(id) {
    const l2 = state.level2;

    if (!l2 || state.gameResult || state.paused) return;

    if (l2.emp.active && l2.emp.lockedSwitch === id) {
      showLevel2Message("EMP LOCK — SWITCH UNAVAILABLE");
      playTone(160, .1);
      return;
    }

    l2.lastUsedSwitch = id;
    l2.switches[id].direction *= -1;

    if (id === 0) {
      l2.mirrors[0].speed *= -1;
      l2.mirrors[1].speed *= -1;
    }

    if (id === 1) {
      l2.mirrors[2].speed *= -1;
      l2.mirrors[3].speed *= -1;
    }

    if (id === 2) {
      l2.mirrors.forEach(m => m.speed *= -1);
    }

    addVFX(getW() * .5, getH() * .5, "#70eaff", 24, 100);
    VFX.shake = 3;

    showLevel2Message(l2.switches[id].name + " — TRACK REVERSED");

    playTone(650, .1);
    updateLevel2HUD();
  }

  function selectLevel2Mirror(id) {
    const l2 = state.level2;

    if (!l2 || state.gameResult || state.paused) return;

    l2.selectedMirror = id;
    updateLevel2HUD();
    showLevel2Message(`MIRROR ${id + 1} SELECTED`);
  }

  function rotateLevel2Mirror(degrees) {
    const l2 = state.level2;

    if (!l2 || state.gameResult || state.paused) return;

    const mirror = l2.mirrors[l2.selectedMirror];

    mirror.angle = clamp(mirror.angle + degrees, -65, 65);
    state.angle = mirror.angle;

    addVFX(mirror.x, mirror.y, "#a7f3ff", 5, 35);

    showLevel2Message(
      `MIRROR ${l2.selectedMirror + 1}: ${Math.round(mirror.angle)}°`
    );

    updateLevel2HUD();
  }

  /* =========================================================
     LEVEL 2 EMP PULSE
  ========================================================= */

  function updateEMP(delta) {
    const emp = state.level2.emp;

    if (emp.active) {
      emp.lockRemaining -= delta;

      if (emp.lockRemaining <= 0) {
        emp.active = false;
        emp.lockedSwitch = -1;
        emp.timer = emp.interval;

        showLevel2Message("EMP RELEASED — ALL SWITCHES ONLINE");
        playTone(720, .12);
      }

      return;
    }

    if (emp.warning) {
      emp.warningRemaining -= delta;

      if (emp.warningRemaining <= 0) {
        emp.warning = false;
        emp.active = true;
        emp.lockRemaining = emp.lockDuration;
        emp.lockedSwitch = state.level2.lastUsedSwitch;

        VFX.shake = 9;
        VFX.flash = .8;
        VFX.empPulse = 1;

        addVFX(getW() / 2, getH() / 2, "#64aaff", 60, 190);

        showLevel2Message(
          "EMP ACTIVE — " +
          state.level2.switches[emp.lockedSwitch].name +
          " LOCKED"
        );

        playTone(140, .3);
      }

      return;
    }

    emp.timer -= delta;

    if (emp.timer <= emp.warningDuration) {
      emp.warning = true;
      emp.warningRemaining = emp.warningDuration;

      showLevel2Message("EMP WARNING — INCOMING ELECTRICAL PULSE");
      playTone(440, .15);
    }
  }

  /* =========================================================
     LEVEL 2 FROST FRACTURES
  ========================================================= */

  function getLevel2Fracture(zone) {
    const l2 = state.level2;

    const cycle = (l2.elapsed + zone.offset) % l2.fractureCycle;

    if (cycle < l2.fractureWarning) return "warning";

    if (cycle < l2.fractureWarning + l2.fractureActive) {
      return "active";
    }

    return "safe";
  }

  function checkLevel2Fractures() {
    const l2 = state.level2;

    for (const mirror of l2.mirrors) {
      for (const zone of l2.fractures) {
        if (zone.lane !== mirror.lane) continue;

        if (
          getLevel2Fracture(zone) === "active" &&
          Math.abs(mirror.x - zone.x) < 20
        ) {
          addVFX(mirror.x, mirror.y, "#ff6478", 35, 160);
          VFX.shake = 12;
          VFX.flash = 1;

          finishGame(
            "lose",
            "DANGEROUS FROST FRACTURE — MECHANISM DESTROYED"
          );

          return true;
        }
      }
    }

    return false;
  }

  /* =========================================================
     LEVEL 2 MIRROR MOVEMENT
  ========================================================= */

  function updateLevel2Mirrors(delta) {
    const l2 = state.level2;
    const w = getW();

    for (const mirror of l2.mirrors) {
      const oldX = mirror.x;

      mirror.x += mirror.speed * delta;

      const minX = w * .12;
      const maxX = w * .66;

      if (mirror.x <= minX) {
        mirror.x = minX;
        mirror.speed = Math.abs(mirror.speed);
      }

      if (mirror.x >= maxX) {
        mirror.x = maxX;
        mirror.speed = -Math.abs(mirror.speed);
      }

      const distance = mirror.x - oldX;
      const steps = Math.max(1, Math.ceil(Math.abs(distance) / 3));

      for (let i = 1; i <= steps; i++) {
        const x = oldX + distance * i / steps;

        const hit = l2.fractures.some(zone =>
          zone.lane === mirror.lane &&
          getLevel2Fracture(zone) === "active" &&
          Math.abs(zone.x - x) < 20
        );

        if (hit) {
          addVFX(mirror.x, mirror.y, "#ff6478", 35, 160);
          VFX.shake = 12;
          finishGame("lose", "MIRROR COLLIDED WITH AN ACTIVE FROST FRACTURE");
          return;
        }
      }
    }
  }

  /* =========================================================
     LEVEL 2 COLLECTOR MOVEMENT
  ========================================================= */

  function updateLevel2Collectors(delta) {
    const l2 = state.level2;
    const w = getW();

    l2.collectors.forEach(collector => {
      const difficulty = clamp(l2.elapsed / l2.dayDuration, 0, 1);
      const speed = 72 + difficulty * 35;

      collector.x += collector.direction * speed * delta;

      if (collector.x >= w * .91) {
        collector.x = w * .91;
        collector.direction = -1;
      }

      if (collector.x <= w * .72) {
        collector.x = w * .72;
        collector.direction = 1;
      }
    });
  }

  /* =========================================================
     LEVEL 2 SPLIT SUNLIGHT
  ========================================================= */

  function calculateLevel2Beams() {
    const l2 = state.level2;
    const w = getW();
    const h = getH();

    const sun = { x: w * .07, y: h * .17 };

    l2.collectors.forEach((collector, lane) => {
      const mirrors = l2.mirrors.filter(m => m.lane === lane);

      const first = mirrors[0];
      const second = mirrors[1];

      const incoming = Math.atan2(
        first.y - sun.y,
        first.x - sun.x
      );

      const firstReflection =
        2 * first.angle * Math.PI / 180 - incoming;

      const firstEnd = {
        x: first.x + Math.cos(firstReflection) * 100,
        y: first.y + Math.sin(firstReflection) * 100
      };

      const secondIncoming = Math.atan2(
        second.y - firstEnd.y,
        second.x - firstEnd.x
      );

      const secondReflection =
        2 * second.angle * Math.PI / 180 - secondIncoming;

      const beamLength = Math.max(w, h) * 1.5;

      const end = {
        x: second.x + Math.cos(secondReflection) * beamLength,
        y: second.y + Math.sin(secondReflection) * beamLength
      };

      const targetAngle = Math.atan2(
        collector.y - second.y,
        collector.x - second.x
      );

      const beamError = Math.abs(
        angleDifference(secondReflection, targetAngle)
      );

      const beamDistance = distanceToSegment(
        collector.x,
        collector.y,
        second.x,
        second.y,
        end.x,
        end.y
      );

      l2.beamHits[lane] =
        beamError < .15 &&
        beamDistance < collector.radius + 3;

      l2.beamPaths[lane] = [sun, first, second, end];
    });
  }

  /* =========================================================
     LEVEL 2 UPDATE
  ========================================================= */

  function updateLevel2(delta) {
    const l2 = state.level2;

    if (!l2 || state.gameResult || state.paused) return;

    l2.elapsed += delta;
    state.daySeconds += delta;

    updateEMP(delta);
    updateLevel2Mirrors(delta);

    if (state.gameResult) return;

    updateLevel2Collectors(delta);
    calculateLevel2Beams();

    if (checkLevel2Fractures()) return;

    l2.beamHits.forEach((hit, index) => {
      l2.energy[index] = clamp(
        l2.energy[index] + (hit ? 2.8 : -1.1) * delta,
        0,
        100
      );
    });

    if (l2.energy.some(value => value <= 0)) {
      finishGame("lose", "COLLECTOR ENERGY DEPLETED — DUAL VAULT FAILURE");
      return;
    }

    if (state.daySeconds >= l2.dayDuration) {
      finishGame("win", "12-HOUR DAY COMPLETE — BOTH VAULTS STABILIZED");
      return;
    }

    updateLevel2HUD();
  }

  /* =========================================================
     LEVEL 2 HUD
  ========================================================= */

  function updateLevel2HUD() {
    const l2 = state.level2;
    if (!l2) return;

    l2.energy.forEach((energy, index) => {
      const value = document.getElementById(`l2-energy-${index}`);
      const fill = document.getElementById(`l2-fill-${index}`);

      if (value) value.textContent = Math.round(energy) + "%";

      if (fill) {
        fill.style.width = energy + "%";
        fill.style.background = energy < 25 ? "#ff6577" : "#55f0ed";
      }
    });

    const empStatus = document.getElementById("l2-emp-status");

    if (empStatus) {
      if (l2.emp.active) {
        empStatus.textContent =
          `EMP LOCK: ${l2.switches[l2.emp.lockedSwitch].name} ${Math.ceil(l2.emp.lockRemaining)}s`;
        empStatus.style.color = "#65aaff";
      } else if (l2.emp.warning) {
        empStatus.textContent = `EMP WARNING: ${Math.ceil(l2.emp.warningRemaining)}s`;
        empStatus.style.color = "#ffd078";
      } else {
        empStatus.textContent = `EMP NEXT PULSE: ${Math.ceil(l2.emp.timer)}s`;
        empStatus.style.color = "#82eaff";
      }
    }

    const fractureStatus = document.getElementById("l2-fracture-status");

    if (fractureStatus) {
      const active = l2.fractures.some(z => getLevel2Fracture(z) === "active");
      const warning = l2.fractures.some(z => getLevel2Fracture(z) === "warning");

      fractureStatus.textContent = active
        ? "FRACTURE ACTIVE"
        : warning
          ? "FRACTURE WARNING"
          : "FRACTURES STABLE";
    }

    document.querySelectorAll("[data-l2-switch]").forEach(button => {
      const id = Number(button.dataset.l2Switch);
      const locked = l2.emp.active && l2.emp.lockedSwitch === id;

      button.disabled = locked;
      button.textContent = locked
        ? l2.switches[id].name + " LOCKED"
        : l2.switches[id].name;
    });

    document.querySelectorAll("[data-l2-mirror]").forEach(button => {
      button.classList.toggle(
        "selected",
        Number(button.dataset.l2Mirror) === l2.selectedMirror
      );
    });
  }

  function showLevel2Message(message) {
    const element = document.getElementById("l2-message");
    if (element) element.textContent = message;
  }

  /* =========================================================
     HUD
  ========================================================= */

  function updateHUD() {
    const energyValue = document.getElementById("energy-value");
    const energyFill = document.getElementById("energy-fill");
    const clock = document.getElementById("game-clock");
    const progress = document.getElementById("day-progress");
    const alignment = document.getElementById("alignment-status");
    const angle = document.getElementById("mirror-angle");

    const duration = state.currentLevel === 2
      ? CONFIG.level2Duration
      : CONFIG.level1Duration;

    const energy = state.currentLevel === 2
      ? state.level2?.energy[0] ?? 100
      : state.level1?.energy ?? 65;

    const hit = state.currentLevel === 2
      ? state.level2?.beamHits.every(Boolean) ?? false
      : state.level1?.beamHit ?? false;

    if (energyValue) energyValue.textContent = Math.round(energy) + "%";
    if (energyFill) energyFill.style.width = energy + "%";

    if (progress) {
      progress.style.width =
        clamp(state.daySeconds / duration * 100, 0, 100) + "%";
    }

    if (clock) {
      const totalMinutes = clamp(state.daySeconds / duration, 0, 1) * 720;

      clock.textContent =
        String(Math.floor(totalMinutes / 60)).padStart(2, "0") +
        ":" +
        String(Math.floor(totalMinutes % 60)).padStart(2, "0");
    }

    if (alignment) {
      alignment.textContent = hit ? "ALIGNED" : "NOT ALIGNED";
      alignment.className = hit ? "stable" : "warning";
    }

    if (angle) angle.textContent = Math.round(state.angle) + "°";
  }

  function showFeedback(message) {
    const element = document.getElementById("level-feedback");
    if (element) element.textContent = message;
  }

  /* =========================================================
     GAME RESULT
  ========================================================= */

  function finishGame(result, message) {
    if (state.gameResult) return;

    state.gameResult = result;

    if (result === "win") {
      if (state.currentLevel === 1) state.progress.level1Complete = true;
      else state.progress.level2Complete = true;

      saveProgress();

      addVFX(getW() / 2, getH() / 2, "#72ffd0", 65, 180);
      VFX.flash = .5;
      playTone(880, .3);
    } else {
      VFX.shake = 10;
      VFX.flash = 1;
      playTone(120, .5);
    }

    const overlay = document.getElementById("game-result");
    if (!overlay) return;

    overlay.style.display = "flex";

    const heading = document.getElementById("result-heading");
    const description = document.getElementById("result-description");
    const next = document.getElementById("result-next");

    if (heading) {
      heading.textContent =
        result === "win" ? "MISSION COMPLETE" : "MISSION FAILED";
    }

    if (description) description.textContent = message;

    if (next) {
      next.style.display =
        result === "win" && state.currentLevel === 1
          ? "inline-block"
          : "none";
    }
  }

  /* =========================================================
     PAUSE AND EXIT
  ========================================================= */

  function togglePause() {
    if (state.screen !== "game" || state.gameResult) return;

    state.paused = !state.paused;

    showFeedback(state.paused ? "GAME PAUSED" : "GAME RESUMED");
  }

  function exitGame() {
    state.screen = "menu";
    state.paused = false;

    const ui = document.getElementById("cryo-game-ui");
    const result = document.getElementById("game-result");

    if (ui) ui.style.display = "none";
    if (result) result.style.display = "none";
    if (DOM.title) DOM.title.style.display = "";
  }

  /* =========================================================
     KEYBOARD CONTROLS
  ========================================================= */

  function bindInput() {
    window.addEventListener("keydown", event => {
      if (
        state.screen !== "game" ||
        state.gameResult ||
        state.paused
      ) return;

      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) return;

      const key = event.key.toLowerCase();

      if (key === "a" || key === "arrowleft") rotateMirror(-3);
      if (key === "d" || key === "arrowright") rotateMirror(3);

      if (key === "v") {
        if (state.currentLevel === 1) toggleLevel1Valve();
        else useLevel2Switch(0);
      }

      if (state.currentLevel === 2) {
        if (key === "1") selectLevel2Mirror(0);
        if (key === "2") selectLevel2Mirror(1);
        if (key === "3") selectLevel2Mirror(2);
        if (key === "4") selectLevel2Mirror(3);

        if (key === "q") useLevel2Switch(0);
        if (key === "w") useLevel2Switch(1);
        if (key === "e") useLevel2Switch(2);
      }

      if (key === " " || key === "escape") {
        event.preventDefault();
        togglePause();
      }
    });

    document.addEventListener("click", event => {
      const target = event.target.closest(
        '[data-level="1"], [data-level="2"], ' +
        '#play-level-1, #start-level-1, ' +
        '#play-level-2, #start-level-2'
      );

      if (!target) return;

      event.preventDefault();

      const level =
        Number(target.dataset.level) ||
        (target.id.includes("level-2") ? 2 : 1);

      startLevel(level);
    });
  }

  /* =========================================================
     BACKGROUND DRAWING
  ========================================================= */

  function drawBackground() {
    const w = getW();
    const h = getH();

    const gradient = ctx.createLinearGradient(0, 0, 0, h);

    gradient.addColorStop(0, "#061827");
    gradient.addColorStop(.6, "#0b293b");
    gradient.addColorStop(1, "#06121e");

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(115,190,220,.08)";
    ctx.lineWidth = 1;

    for (let x = 0; x < w; x += 45) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    for (let y = 0; y < h; y += 45) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    drawAmbientLighting();
  }

  /* =========================================================
     SUN DRAWING
  ========================================================= */

  function drawSun() {
    const x = getW() * .12;
    const y = getH() * .17;

    const glow = ctx.createRadialGradient(x, y, 2, x, y, 45);

    glow.addColorStop(0, "#fff0b0");
    glow.addColorStop(1, "rgba(255,190,60,0)");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffe6a0";
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  /* =========================================================
     MIRROR DRAWING
  ========================================================= */

  function drawMirrorObject(mirror, selected = false, label = "") {
    ctx.save();

    ctx.translate(mirror.x, mirror.y);
    ctx.rotate(mirror.angle * Math.PI / 180);

    ctx.shadowBlur = selected ? 20 : 10;
    ctx.shadowColor = "#6eeaff";

    const gradient = ctx.createLinearGradient(-24, 0, 24, 0);

    gradient.addColorStop(0, "#4b91ad");
    gradient.addColorStop(.5, "#efffff");
    gradient.addColorStop(1, "#43849d");

    ctx.fillStyle = gradient;
    ctx.fillRect(-23, -5, 46, 10);

    ctx.strokeStyle = "#d9f5ff";
    ctx.lineWidth = 1;
    ctx.strokeRect(-23, -5, 46, 10);

    ctx.restore();

    if (label) {
      ctx.fillStyle = "#d9f5ff";
      ctx.font = "9px monospace";
      ctx.fillText(label, mirror.x - 10, mirror.y - 16);
    }
  }

  /* =========================================================
     TRACK DRAWING
  ========================================================= */

  function drawTrack(y, minX, maxX) {
    ctx.strokeStyle = "#5b91a7";
    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(160,225,245,.5)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(minX, y - 7);
    ctx.lineTo(maxX, y - 7);
    ctx.stroke();
  }

  /* =========================================================
     COLLECTOR DRAWING
  ========================================================= */

  function drawCollector(collector, aligned, label) {
    ctx.save();

    ctx.translate(collector.x, collector.y);

    ctx.shadowBlur = aligned ? 25 : 8;
    ctx.shadowColor = aligned ? "#65f2c3" : "#55d2ef";

    ctx.fillStyle = aligned ? "#65f2c3" : "#5b9db4";

    ctx.beginPath();
    ctx.arc(0, 0, collector.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#d9f5ff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#092333";
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    drawCollectorPulse(collector, aligned);

    ctx.fillStyle = "#d9f5ff";
    ctx.font = "9px monospace";
    ctx.fillText(label, collector.x - 30, collector.y + 35);
  }

  /* =========================================================
     FRACTURE DRAWING
  ========================================================= */

  function drawFracture(x, y, width, active, warning) {
    ctx.save();

    const pulse = 1 + Math.sin(VFX.time * 8) * .12;

    ctx.fillStyle = active
      ? "rgba(255,55,75,.5)"
      : "rgba(255,190,75,.3)";

    ctx.fillRect(x - width / 2, y, width, 24);

    ctx.strokeStyle = active ? "#ff5368" : "#ffd078";
    ctx.lineWidth = 2 * pulse;

    ctx.beginPath();
    ctx.moveTo(x - width / 2, y + 2);
    ctx.lineTo(x - 5, y + 20);
    ctx.lineTo(x + 3, y + 3);
    ctx.lineTo(x + width / 2, y + 20);
    ctx.stroke();

    drawIceCrack(x, y + 12);

    ctx.restore();
  }

  /* =========================================================
     LEVEL 1 DRAWING
  ========================================================= */

  function drawLevel1World() {
    const l1 = state.level1;

    drawBackground();
    drawSunRays();
    drawSun();

    drawTrack(l1.mirror.y + 24, getW() * .12, getW() * .88);

    if (l1.beamEnd) {
      const path = [
        { x: l1.mirror.x, y: l1.mirror.y },
        l1.beamEnd
      ];

      drawBeamGlow(path, l1.beamHit ? "#65f2c3" : "#ffd778");

      ctx.save();

      ctx.beginPath();
      ctx.moveTo(l1.mirror.x, l1.mirror.y);
      ctx.lineTo(l1.beamEnd.x, l1.beamEnd.y);

      ctx.strokeStyle = l1.beamHit ? "#65f2c3" : "#ffd778";
      ctx.lineWidth = 3;
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.stroke();

      ctx.restore();
    }

    l1.fractures.forEach(zone => {
      const status = getLevel1Fracture(zone);

      if (status !== "safe") {
        drawFracture(
          zone.x,
          l1.mirror.y + 5,
          45,
          status === "active",
          status === "warning"
        );
      }
    });

    drawMirrorObject(l1.mirror, true, "M1");
    drawCollector(l1.collector, l1.beamHit, "COLLECTOR");

    drawFrostOverlay();
  }

  /* =========================================================
     LEVEL 2 DRAWING
  ========================================================= */

  function drawLevel2World() {
    const l2 = state.level2;
    const w = getW();
    const h = getH();

    drawBackground();
    drawSunRays();
    drawSun();

    [0, 1].forEach(lane => {
      const y = h * (lane === 0 ? .39 : .75);

      ctx.fillStyle = "rgba(65,170,210,.07)";
      ctx.fillRect(0, y - 32, w, 65);

      ctx.fillStyle = "#8bd8ee";
      ctx.font = "10px monospace";

      ctx.fillText(
        lane === 0 ? "UPPER VAULT LANE" : "LOWER VAULT LANE",
        12,
        y - 39
      );

      drawTrack(y + 24, w * .12, w * .93);
    });

    l2.beamPaths.forEach((path, lane) => {
      if (!path.length) return;

      drawBeamGlow(path, l2.beamHits[lane] ? "#65f2c3" : "#ffd778");

      ctx.save();

      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);

      path.forEach(point => ctx.lineTo(point.x, point.y));

      ctx.strokeStyle = l2.beamHits[lane] ? "#65f2c3" : "#ffd778";
      ctx.lineWidth = l2.beamHits[lane] ? 4 : 2;
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.strokeStyle;

      ctx.stroke();
      ctx.restore();
    });

    l2.mirrors.forEach((mirror, index) => {
      drawMirrorObject(mirror, l2.selectedMirror === index, "M" + (index + 1));
    });

    l2.collectors.forEach((collector, index) => {
      drawCollector(collector, l2.beamHits[index], "COLLECTOR " + (index + 1));
    });

    l2.fractures.forEach(zone => {
      const status = getLevel2Fracture(zone);
      if (status === "safe") return;

      const y = h * (zone.lane === 0 ? .39 : .75);

      drawFracture(
        zone.x,
        y + 5,
        38,
        status === "active",
        status === "warning"
      );
    });

    if (l2.emp.warning || l2.emp.active) {
      ctx.save();

      ctx.fillStyle = "rgba(30,100,255,.08)";
      ctx.fillRect(0, 0, w, h);

      // Stable lightning positions, animated with time
      for (let i = 0; i < 8; i++) {
        const x = (i * 137 + VFX.time * 45) % w;
        const y = (i * 79 + VFX.time * 28) % h;

        ctx.strokeStyle = "rgba(70,160,255,.8)";
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 12, y + 15);
        ctx.lineTo(x - 5, y + 28);
        ctx.lineTo(x + 15, y + 42);
        ctx.stroke();
      }

      ctx.restore();

      ctx.fillStyle = "rgba(4,25,55,.95)";
      ctx.fillRect(w * .25, 10, w * .5, 30);

      ctx.fillStyle = "#73caff";
      ctx.font = "bold 12px monospace";
      ctx.textAlign = "center";

      ctx.fillText(
        l2.emp.active
          ? "EMP ACTIVE — " + Math.ceil(l2.emp.lockRemaining) + "s"
          : "EMP INCOMING — " + Math.ceil(l2.emp.warningRemaining) + "s",
        w / 2,
        30
      );

      ctx.textAlign = "left";
    }

    drawEMPShockwave();
    drawFrostOverlay();
  }

  /* =========================================================
     SNOW PARTICLES
  ========================================================= */

  function updateParticles(delta) {
    state.particles.forEach(p => {
      p.y -= p.speed * delta;
      p.x += Math.sin(state.elapsed + p.y * .01) * delta * 5;

      if (p.y < -5) {
        p.y = getH() + 5;
        p.x = random(0, getW());
      }
    });
  }

  function drawParticles() {
    state.particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180,235,255,${p.alpha})`;
      ctx.fill();
    });
  }

  /* =========================================================
     MAIN GAME LOOP
  ========================================================= */

  function gameLoop(timestamp) {
    if (!state.running) return;

    const delta = state.lastTime
      ? Math.min((timestamp - state.lastTime) / 1000, .05)
      : 0;

    state.lastTime = timestamp;
    state.elapsed += delta;

    updateParticles(delta);
    updateVFX(delta);

    if (
      state.screen === "game" &&
      !state.gameResult &&
      !state.paused
    ) {
      if (state.currentLevel === 1) updateLevel1(delta);
      else updateLevel2(delta);
    }

    ctx.clearRect(0, 0, getW(), getH());

    ctx.save();

    // Screen shake
    if (VFX.shake > 0) {
      ctx.translate(VFX.shakeX, VFX.shakeY);
    }

    if (state.screen === "game") {
      if (state.currentLevel === 1 && state.level1) {
        drawLevel1World();
      }

      if (state.currentLevel === 2 && state.level2) {
        drawLevel2World();
      }

      drawParticles();
      drawVFXParticles();

      if (state.paused) {
        ctx.fillStyle = "rgba(2,12,23,.75)";
        ctx.fillRect(0, 0, getW(), getH());

        ctx.fillStyle = "#d9f5ff";
        ctx.font = "bold 26px monospace";
        ctx.textAlign = "center";

        ctx.fillText("PAUSED", getW() / 2, getH() / 2);
        ctx.textAlign = "left";
      }
    } else {
      drawBackground();
      drawParticles();
      drawVFXParticles();
    }

    // Screen flash for major events
    if (VFX.flash > 0) {
      ctx.fillStyle = `rgba(150,220,255,${VFX.flash * .22})`;
      ctx.fillRect(0, 0, getW(), getH());
    }

    ctx.restore();

    requestAnimationFrame(gameLoop);
  }

  /* =========================================================
     AUDIO — SHARED BROWSER AUDIO CONTEXT
  ========================================================= */

  function playTone(frequency, duration) {
    try {
      const AudioClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioClass) return;

      if (!VFX.audio) {
        VFX.audio = new AudioClass();
      }

      const audio = VFX.audio;

      if (audio.state === "suspended") {
        audio.resume();
      }

      const oscillator = audio.createOscillator();
      const gain = audio.createGain();

      oscillator.frequency.value = frequency;
      oscillator.type = "sine";

      gain.gain.setValueAtTime(.045, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(
        .001,
        audio.currentTime + duration
      );

      oscillator.connect(gain);
      gain.connect(audio.destination);

      oscillator.start();
      oscillator.stop(audio.currentTime + duration);
    } catch {}
  }

  /* =========================================================
     START APPLICATION
  ========================================================= */

  initialize();

})();