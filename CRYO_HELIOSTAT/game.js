/* =========================================================
   CRYO HELIOSTAT
   LEVEL 1 - CRYOGENIC TRAINING VAULT
   Vanilla JavaScript + HTML5 Canvas
========================================================= */

(() => {
  "use strict";

  const CONFIG = {
    version: "3.0.0",
    loadingDuration: 1450,
    dayDuration: 120,
    particleCount: 86,
    initialEnergy: 65,
    energyGain: 1.2,
    energyLoss: 0.65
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

  const ctx = DOM.canvas.getContext("2d");
  const STORAGE_KEY = "cryo-heliostat-progress-v2";

  const state = {
    screen: "loading",
    running: true,
    lastTime: 0,
    elapsed: 0,
    width: 0,
    height: 0,
    dpr: 1,

    particles: [],
    keys: new Set(),

    settings: {
      sound: true,
      reducedMotion: false
    },

    progress: loadProgress(),

    currentLevel: 1,
    gameResult: "",

    angle: -42,
    energy: CONFIG.initialEnergy,
    daySeconds: 0,

    gameCanvas: null,
    gameCtx: null,

    sun: { x: 0, y: 0 },
    mirror: { x: 0, y: 0 },
    collector: {
      x: 0,
      y: 0,
      radius: 25,
      direction: 1
    },

    beamHit: false,
    beamEnd: { x: 0, y: 0 },

    tutorial: {
      step: 0,
      complete: false,
      alignmentTime: 0,
      message: ""
    },

    physics: {
      trackMin: 0,
      trackMax: 0,
      mirrorSpeed: 35,
      direction: 1,
      valveOpen: true,

      rotationMin: -70,
      rotationMax: 70,

      fractureZones: [],
      fracturesEnabled: false,

      warningDuration: 3,
      activeDuration: 3,
      cycleDuration: 12,

      failed: false,
      failureReason: "",

      particles: []
    }
  };

  /* STORAGE */

  function loadProgress() {
    try {
      const saved = JSON.parse(
        localStorage.getItem(STORAGE_KEY) || "{}"
      );

      return {
        level1Complete: saved.level1Complete === true,
        level2Complete: saved.level2Complete === true
      };
    } catch (error) {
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
    } catch (error) {}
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

  /* INITIALIZATION */

  function initialize() {
    resizeCanvas();
    createAmbientParticles();
    addGameStyles();
    bindInput();
    startLoadingSequence();

    window.addEventListener("resize", resizeCanvas);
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

    resizeGameCanvas();
  }

  function createAmbientParticles() {
    state.particles = Array.from(
      { length: CONFIG.particleCount },
      () => ({
        x: Math.random() * state.width,
        y: Math.random() * state.height,
        radius: Math.random() * 1.7 + 0.4,
        speed: Math.random() * 12 + 4,
        drift: (Math.random() - 0.5) * 8,
        alpha: Math.random() * 0.4 + 0.1
      })
    );
  }

  /* GAME LOOP */

  function gameLoop(timestamp) {
    if (!state.running) return;

    const delta = state.lastTime
      ? Math.min((timestamp - state.lastTime) / 1000, 0.05)
      : 0;

    state.lastTime = timestamp;
    state.elapsed += delta;

    updateAmbient(delta);
    updateIceParticles(delta);

    if (state.screen === "game" && !state.gameResult) {
      updateGame(delta);
    }

    renderMainScreen();

    requestAnimationFrame(gameLoop);
  }

  function updateAmbient(delta) {
    if (state.settings.reducedMotion) return;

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

  /* PHYSICS INITIALIZATION */

  function initializePhysics() {
    const w = gameWidth();
    const h = gameHeight();
    const physics = state.physics;

    physics.trackMin = w * 0.12;
    physics.trackMax = w * 0.88;

    physics.direction = 1;
    physics.valveOpen = true;

    physics.failed = false;
    physics.failureReason = "";

    physics.fracturesEnabled = false;
    physics.particles = [];

    state.mirror.x = w * 0.42;
    state.mirror.y = h * 0.72;

    state.sun.x = w * 0.12;
    state.sun.y = h * 0.17;

    state.collector.x = w * 0.75;
    state.collector.y = h * 0.72;
    state.collector.direction = 1;

    physics.fractureZones = [
      { x: w * 0.28, width: 55, id: 1, offset: 0 },
      { x: w * 0.57, width: 65, id: 2, offset: 4 },
      { x: w * 0.78, width: 50, id: 3, offset: 8 }
    ];
  }

  /* MIRROR TRACK */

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

  function toggleFrostValve() {
    if (state.gameResult || state.physics.failed) return;

    state.physics.direction *= -1;
    state.physics.valveOpen = true;

    createIceParticles(
      state.mirror.x,
      state.mirror.y,
      16
    );

    playTone(620, 0.08);

    showFeedback(
      "FROST VALVE ACTIVATED — TRACK DIRECTION REVERSED",
      "success"
    );
  }

  /* FROST FRACTURE SYSTEM */

  function getFractureCycle(zone) {
    return (
      (state.elapsed + zone.offset) %
      state.physics.cycleDuration
    );
  }

  function isFractureWarning(zone) {
    if (!state.physics.fracturesEnabled) return false;

    const cycle = getFractureCycle(zone);

    return cycle < state.physics.warningDuration;
  }

  function isFractureActive(zone) {
    if (!state.physics.fracturesEnabled) return false;

    const cycle = getFractureCycle(zone);

    return (
      cycle >= state.physics.warningDuration &&
      cycle <
        state.physics.warningDuration +
        state.physics.activeDuration
    );
  }

  function checkMirrorFractureCollision(x) {
    const physics = state.physics;

    if (!physics.fracturesEnabled) return false;

    const mirror = {
      x: x - 18,
      y: state.mirror.y - 12,
      width: 36,
      height: 24
    };

    return physics.fractureZones.some(zone => {
      if (!isFractureActive(zone)) return false;

      const hazard = {
        x: zone.x,
        y: gameHeight() * 0.72 - 20,
        width: zone.width,
        height: 40
      };

      return rectanglesOverlap(mirror, hazard);
    });
  }

  function rectanglesOverlap(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function getActiveWarning() {
    if (!state.physics.fracturesEnabled) return null;

    return state.physics.fractureZones.find(
      zone => isFractureWarning(zone)
    ) || null;
  }

  /* MIRROR ROTATION */

  function rotateBy(degrees) {
    if (state.gameResult || state.physics.failed) return;

    const previous = state.angle;

    state.angle = clamp(
      state.angle + degrees,
      state.physics.rotationMin,
      state.physics.rotationMax
    );

    if (state.angle !== previous) {
      if (state.tutorial.step === 0) {
        advanceTutorial(1);
      }

      playTone(540, 0.05);
    }

    updateAngleDisplay();
  }

  /* TUTORIAL SYSTEM */

  const tutorialMessages = [
    {
      title: "STEP 1 — ROTATE THE MIRROR",
      message:
        "Use the ROTATE buttons or A / D keys to change the mirror angle. Try rotating it now.",
      hint: "CONTROLS: A / D OR ROTATE BUTTONS"
    },
    {
      title: "STEP 2 — SUNLIGHT REFLECTION",
      message:
        "The mirror redirects incoming sunlight. Watch the yellow beam as you adjust the mirror.",
      hint: "AIM THE REFLECTED BEAM TOWARDS THE COLLECTOR"
    },
    {
      title: "STEP 3 — ALIGN THE COLLECTOR",
      message:
        "The collector is moving along its rail. Adjust the mirror until the reflected beam touches it.",
      hint: "GREEN BEAM = SUCCESSFUL ALIGNMENT"
    },
    {
      title: "STEP 4 — MAINTAIN ILLUMINATION",
      message:
        "Keep the moving collector illuminated. The energy meter increases while the beam is connected.",
      hint: "KEEP THE BEAM CONNECTED FOR 5 SECONDS"
    },
    {
      title: "BASIC TRAINING COMPLETE",
      message:
        "Excellent! You have learned mirror alignment. Frost fracture hazards will now be activated. Watch for warnings.",
      hint: "WARNING: YELLOW MEANS A FRACTURE IS APPROACHING"
    }
  ];

  function advanceTutorial(step) {
    if (state.tutorial.complete) return;

    state.tutorial.step = clamp(
      step,
      0,
      tutorialMessages.length - 1
    );

    const item = tutorialMessages[state.tutorial.step];

    state.tutorial.message = item.message;

    updateTutorialUI();

    if (state.tutorial.step === 4) {
      state.tutorial.complete = true;
      state.physics.fracturesEnabled = true;

      showFeedback(
        "TRAINING COMPLETE — FROST FRACTURE SYSTEM ACTIVATED",
        "warning"
      );

      playTone(820, 0.25);
    }
  }

  function updateTutorial(delta) {
    if (state.tutorial.complete) return;

    if (
      state.tutorial.step === 1 &&
      state.beamHit
    ) {
      advanceTutorial(2);
    }

    if (
      state.tutorial.step === 2 &&
      state.beamHit
    ) {
      advanceTutorial(3);
    }

    if (state.tutorial.step === 3) {
      if (state.beamHit) {
        state.tutorial.alignmentTime += delta;
      } else {
        state.tutorial.alignmentTime = Math.max(
          0,
          state.tutorial.alignmentTime - delta * 0.5
        );
      }

      if (state.tutorial.alignmentTime >= 5) {
        advanceTutorial(4);
      }
    }

    updateTutorialUI();
  }

  function updateTutorialUI() {
    const title = document.getElementById("tutorial-title");
    const message = document.getElementById("tutorial-message");
    const hint = document.getElementById("tutorial-hint");
    const progress = document.getElementById("tutorial-progress");

    const item = tutorialMessages[state.tutorial.step];

    if (title) title.textContent = item.title;
    if (message) message.textContent = item.message;
    if (hint) hint.textContent = item.hint;

    if (progress) {
      progress.style.width =
        `${(state.tutorial.step / 4) * 100}%`;
    }
  }  /* =========================================================
     SUNLIGHT REFLECTION & COLLECTOR ALIGNMENT
  ========================================================= */

  function calculateReflection() {
    const mirror = state.mirror;
    const sun = state.sun;
    const collector = state.collector;

    const incomingX = mirror.x - sun.x;
    const incomingY = mirror.y - sun.y;

    const incomingAngle = Math.atan2(
      incomingY,
      incomingX
    );

    const mirrorAngle = state.angle * Math.PI / 180;

    const reflectedAngle =
      2 * mirrorAngle - incomingAngle;

    const beamLength = Math.max(
      gameWidth(),
      gameHeight()
    ) * 1.4;

    const endX =
      mirror.x + Math.cos(reflectedAngle) * beamLength;

    const endY =
      mirror.y + Math.sin(reflectedAngle) * beamLength;

    const dx = endX - mirror.x;
    const dy = endY - mirror.y;

    const denominator = dx * dx + dy * dy;

    const t = denominator === 0
      ? 0
      : clamp(
          (
            (collector.x - mirror.x) * dx +
            (collector.y - mirror.y) * dy
          ) / denominator,
          0,
          1
        );

    const closestX = mirror.x + t * dx;
    const closestY = mirror.y + t * dy;

    const distance = Math.hypot(
      collector.x - closestX,
      collector.y - closestY
    );

    state.beamHit = (
      distance < collector.radius &&
      t > 0
    );

    state.beamEnd.x = endX;
    state.beamEnd.y = endY;

    return state.beamHit;
  }

  /* =========================================================
     COLLECTOR MOVEMENT
  ========================================================= */

  function updateCollector(delta) {
    const collector = state.collector;
    const physics = state.physics;

    const difficulty = clamp(
      state.daySeconds / CONFIG.dayDuration,
      0,
      1
    );

    const speed = 20 + difficulty * 48;

    const minX = gameWidth() * 0.62;
    const maxX = gameWidth() * 0.88;

    collector.x +=
      collector.direction * speed * delta;

    if (collector.x >= maxX) {
      collector.x = maxX;
      collector.direction = -1;
    }

    if (collector.x <= minX) {
      collector.x = minX;
      collector.direction = 1;
    }
  }

  /* =========================================================
     GAME UPDATE
  ========================================================= */

  function updateGame(delta) {
    if (state.physics.failed || state.gameResult) return;

    updateMirrorTrack(delta);
    if (state.physics.failed) return;

    updateCollector(delta);

    calculateReflection();

    updateTutorial(delta);

    updateFractureParticles(delta);

    if (state.beamHit) {
      state.energy = clamp(
        state.energy + CONFIG.energyGain * delta,
        0,
        100
      );
    } else {
      state.energy = clamp(
        state.energy - CONFIG.energyLoss * delta,
        0,
        100
      );
    }

    updateDayCycle(delta);
    updateHUD();

    if (state.energy <= 0) {
      finishGame(
        "lose",
        "ENERGY DEPLETED — COLLECTOR LOST SUNLIGHT"
      );
      return;
    }

    if (state.daySeconds >= CONFIG.dayDuration) {
      finishGame(
        "win",
        "12-HOUR CYCLE COMPLETE — VAULT STABILIZED"
      );
    }
  }

  /* =========================================================
     12-HOUR DAY CYCLE
  ========================================================= */

  function updateDayCycle(delta) {
    state.daySeconds += delta;

    const progress = clamp(
      state.daySeconds / CONFIG.dayDuration,
      0,
      1
    );

    const hour = Math.floor(progress * 12);
    const minute = Math.floor(
      ((progress * 12) % 1) * 60
    );

    const clock = document.getElementById("game-clock");

    if (clock) {
      clock.textContent =
        `${String(hour).padStart(2, "0")}:` +
        `${String(minute).padStart(2, "0")}`;
    }
  }

  /* =========================================================
     FRACTURE WARNING & COLLISION
  ========================================================= */

  function updateFractures() {
    if (!state.tutorial.complete) return;

    const warning = getActiveWarning();

    const warningElement = document.getElementById(
      "fracture-warning"
    );

    if (warningElement) {
      if (warning) {
        warningElement.textContent =
          "⚠ FROST FRACTURE DETECTED — KEEP CLEAR";
        warningElement.style.display = "block";
      } else {
        warningElement.style.display = "none";
      }
    }

    if (state.physics.fracturesEnabled) {
      const mirrorInsideHazard =
        checkMirrorFractureCollision(state.mirror.x);

      if (mirrorInsideHazard) {
        triggerPhysicsFailure(
          "MIRROR COLLIDED WITH AN ACTIVE FROST FRACTURE"
        );
      }
    }
  }

  function triggerPhysicsFailure(reason) {
    if (state.physics.failed) return;

    state.physics.failed = true;
    state.physics.failureReason = reason;

    createIceParticles(
      state.mirror.x,
      state.mirror.y,
      35
    );

    playTone(150, 0.45);

    finishGame("lose", reason);
  }

  /* =========================================================
     ICE PARTICLES
  ========================================================= */

  function createIceParticles(x, y, count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 75 + 20;

      state.physics.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        size: Math.random() * 3 + 1
      });
    }
  }

  function updateIceParticles(delta) {
    const particles = state.physics.particles;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];

      p.x += p.vx * delta;
      p.y += p.vy * delta;

      p.vy += 15 * delta;
      p.life -= delta * 0.8;

      if (p.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  function updateFractureParticles(delta) {
    updateIceParticles(delta);
    updateFractures();
  }

  /* =========================================================
     HUD UPDATE
  ========================================================= */

  function updateHUD() {
    const energyValue = document.getElementById(
      "energy-value"
    );

    const energyFill = document.getElementById(
      "energy-fill"
    );

    const progressFill = document.getElementById(
      "day-progress"
    );

    const alignmentStatus = document.getElementById(
      "alignment-status"
    );

    if (energyValue) {
      energyValue.textContent =
        `${Math.round(state.energy)}%`;
    }

    if (energyFill) {
      energyFill.style.width =
        `${state.energy}%`;
    }

    if (progressFill) {
      progressFill.style.width =
        `${clamp(
          (state.daySeconds / CONFIG.dayDuration) * 100,
          0,
          100
        )}%`;
    }

    if (alignmentStatus) {
      alignmentStatus.textContent =
        state.beamHit ? "ALIGNED" : "NOT ALIGNED";

      alignmentStatus.className =
        state.beamHit ? "stable" : "warning";
    }

    updateAngleDisplay();
  }

  function updateAngleDisplay() {
    const angleValue = document.getElementById(
      "mirror-angle"
    );

    if (angleValue) {
      angleValue.textContent =
        `${Math.round(state.angle)}°`;
    }
  }

  /* =========================================================
     FEEDBACK MESSAGE
  ========================================================= */

  function showFeedback(message, type = "info") {
    const feedback = document.getElementById(
      "level-feedback"
    );

    if (!feedback) return;

    feedback.textContent = message;
    feedback.className =
      `level-feedback ${type}`;
  }

  /* =========================================================
     GAME RESULT
  ========================================================= */

  function finishGame(result, message) {
    if (state.gameResult) return;

    state.gameResult = result;

    if (result === "win") {
      state.progress.level1Complete = true;
      saveProgress();

      playTone(880, 0.3);
    } else {
      playTone(120, 0.5);
    }

    showResultScreen(result, message);
  }

  function showResultScreen(result, message) {
    const overlay = document.getElementById(
      "game-result"
    );

    if (!overlay) {
      showFeedback(message, result === "win" ? "success" : "warning");
      return;
    }

    overlay.style.display = "flex";

    const heading = overlay.querySelector(
      "#result-heading"
    );

    const description = overlay.querySelector(
      "#result-description"
    );

    const nextButton = overlay.querySelector(
      "#result-next"
    );

    if (heading) {
      heading.textContent =
        result === "win" ? "MISSION COMPLETE" : "MISSION FAILED";
    }

    if (description) {
      description.textContent = message;
    }

    if (nextButton) {
      nextButton.style.display =
        result === "win" ? "inline-flex" : "none";
    }
  }  /* =========================================================
     CANVAS RESIZE
  ========================================================= */

  function resizeGameCanvas() {
    state.gameCanvas = DOM.canvas;
    state.gameCtx = ctx;
  }

  /* =========================================================
     GAME INTERFACE
  ========================================================= */

  function addGameStyles() {
    if (document.getElementById("cryo-game-styles")) return;

    const style = document.createElement("style");
    style.id = "cryo-game-styles";

    style.textContent = `
      .cryo-game-ui {
        position:absolute;
        inset:0;
        z-index:10;
        display:none;
        flex-direction:column;
        justify-content:space-between;
        padding:12px;
        pointer-events:none;
        font-family:monospace;
        color:#d9f5ff;
      }
      .cryo-game-ui button {
        pointer-events:auto;
        cursor:pointer;
        border:1px solid rgba(85,240,237,.4);
        background:rgba(5,24,38,.92);
        color:#8ff8ff;
        padding:10px 14px;
        font:10px monospace;
        letter-spacing:1px;
      }
      .cryo-game-ui button:hover {
        background:rgba(26,91,111,.95);
      }
      .cryo-hud {
        display:grid;
        grid-template-columns:repeat(3,1fr);
        gap:7px;
      }
      .cryo-hud > div {
        padding:8px;
        background:rgba(4,20,32,.88);
        border:1px solid rgba(85,210,239,.25);
        font-size:9px;
      }
      .cryo-hud strong {
        display:block;
        margin-top:5px;
        font-size:13px;
      }
      .cryo-bar {
        height:5px;
        background:#173344;
        margin-top:6px;
      }
      .cryo-bar i {
        display:block;
        height:100%;
        width:65%;
        background:#55f0ed;
      }
      .cryo-tutorial {
        padding:10px;
        margin-top:8px;
        background:rgba(4,20,32,.9);
        border:1px solid rgba(85,210,239,.3);
        font-size:10px;
      }
      .cryo-controls {
        display:flex;
        justify-content:center;
        flex-wrap:wrap;
        gap:8px;
        pointer-events:auto;
      }
      .cryo-warning {
        color:#ffd078;
        text-align:center;
        font-size:10px;
        padding:8px;
      }
      .cryo-result {
        position:absolute;
        inset:0;
        z-index:20;
        display:none;
        align-items:center;
        justify-content:center;
        background:rgba(2,12,23,.92);
        text-align:center;
        padding:20px;
        pointer-events:auto;
      }
      .cryo-result-card {
        max-width:380px;
        width:100%;
        padding:25px;
        background:#0b2638;
        border:1px solid #55d2ef;
      }
      .cryo-result-card h2 {
        color:#8ff8ff;
        letter-spacing:2px;
      }
      .cryo-result-card button {
        margin:8px 4px 0;
      }
      @media(max-width:600px) {
        .cryo-game-ui { padding:6px; }
        .cryo-hud > div { padding:5px; font-size:8px; }
        .cryo-hud strong { font-size:10px; }
        .cryo-controls button { padding:8px; }
      }
    `;

    document.head.appendChild(style);

    createGameInterface();
  }

  function createGameInterface() {
    const parent = DOM.canvas.parentElement;
    if (!parent) return;

    if (getComputedStyle(parent).position === "static") {
      parent.style.position = "relative";
    }

    const ui = document.createElement("div");
    ui.className = "cryo-game-ui";
    ui.id = "cryo-game-ui";

    ui.innerHTML = `
      <div>
        <div class="cryo-hud">
          <div>
            ENERGY
            <strong id="energy-value">65%</strong>
            <div class="cryo-bar">
              <i id="energy-fill"></i>
            </div>
          </div>
          <div>
            VAULT CLOCK
            <strong id="game-clock">00:00</strong>
            <div class="cryo-bar">
              <i id="day-progress"></i>
            </div>
          </div>
          <div>
            MIRROR ANGLE
            <strong id="mirror-angle">-42°</strong>
            <span id="alignment-status">NOT ALIGNED</span>
          </div>
        </div>

        <div class="cryo-tutorial">
          <strong id="tutorial-title">STEP 1 — ROTATE THE MIRROR</strong>
          <p id="tutorial-message">
            Rotate the mirror to redirect sunlight.
          </p>
          <small id="tutorial-hint">
            CONTROLS: A / D OR ROTATE BUTTONS
          </small>
          <div class="cryo-bar">
            <i id="tutorial-progress"></i>
          </div>
        </div>

        <div id="fracture-warning"
          class="cryo-warning"
          style="display:none">
          FROST FRACTURE WARNING
        </div>

        <div id="level-feedback" class="cryo-warning">
          SYSTEM READY
        </div>
      </div>

      <div class="cryo-controls">
        <button data-action="rotate-left">ROTATE LEFT</button>
        <button data-action="rotate-right">ROTATE RIGHT</button>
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

    ui.querySelector('[data-action="rotate-left"]')
      .addEventListener("click", () => rotateBy(-5));

    ui.querySelector('[data-action="rotate-right"]')
      .addEventListener("click", () => rotateBy(5));

    ui.querySelector('[data-action="valve"]')
      .addEventListener("click", toggleFrostValve);

    ui.querySelector('[data-action="pause"]')
      .addEventListener("click", togglePause);

    ui.querySelector('[data-action="exit"]')
      .addEventListener("click", exitGame);

    document.getElementById("result-retry")
      .addEventListener("click", startLevel);

    document.getElementById("result-next")
      .addEventListener("click", () => {
        showFeedback(
          "NEXT LEVEL IS NOT AVAILABLE YET",
          "warning"
        );
      });
  }

  /* =========================================================
     LOADING
  ========================================================= */

  function startLoadingSequence() {
    let progress = 0;

    const timer = setInterval(() => {
      progress += 10;

      if (DOM.progress) {
        DOM.progress.style.width = `${progress}%`;
      }

      if (DOM.percent) {
        DOM.percent.textContent = `${progress}%`;
      }

      if (progress >= 100) {
        clearInterval(timer);

        if (DOM.loading) {
          DOM.loading.style.display = "none";
        }

        if (DOM.title) {
          DOM.title.style.display = "";
        }
      }
    }, CONFIG.loadingDuration / 10);
  }

  /* =========================================================
     START LEVEL
  ========================================================= */

  function startLevel() {
    state.screen = "game";
    state.gameResult = "";

    state.elapsed = 0;
    state.daySeconds = 0;

    state.energy = CONFIG.initialEnergy;
    state.angle = -42;

    state.tutorial = {
      step: 0,
      complete: false,
      alignmentTime: 0,
      message: ""
    };

    initializePhysics();
    calculateReflection();

    const ui = document.getElementById("cryo-game-ui");
    const result = document.getElementById("game-result");

    if (ui) ui.style.display = "flex";
    if (result) result.style.display = "none";

    if (DOM.title) DOM.title.style.display = "none";
    if (DOM.subscreen) DOM.subscreen.style.display = "none";

    updateTutorialUI();
    updateHUD();
  }

  /* =========================================================
     PAUSE / EXIT
  ========================================================= */

  let paused = false;

  function togglePause() {
    if (state.screen !== "game" || state.gameResult) return;

    paused = !paused;

    showFeedback(
      paused ? "GAME PAUSED" : "GAME RESUMED",
      "success"
    );
  }

  function exitGame() {
    state.screen = "menu";
    paused = false;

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
      if (state.screen !== "game" || state.gameResult) return;

      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement
      ) return;

      const key = event.key.toLowerCase();

      if (key === "a" || key === "arrowleft") {
        rotateBy(-3);
      }

      if (key === "d" || key === "arrowright") {
        rotateBy(3);
      }

      if (key === "v") {
        toggleFrostValve();
      }

      if (key === " " || key === "escape") {
        event.preventDefault();
        togglePause();
      }
    });

    document.addEventListener("click", event => {
      const target = event.target.closest(
        '[data-level="1"], #play-level-1, #start-level-1'
      );

      if (target) {
        event.preventDefault();
        startLevel();
      }
    });
  }

  /* =========================================================
     DRAWING HELPERS
  ========================================================= */

  function drawBackground() {
    const w = state.width;
    const h = state.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#061827");
    gradient.addColorStop(0.6, "#0b293b");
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

    ctx.fillStyle = "rgba(150,220,255,.08)";

    for (let i = 0; i < 8; i++) {
      const x = (i / 8) * w;
      ctx.fillRect(x, h * 0.12, 5, h * 0.5);
    }
  }

  function drawParticles() {
    state.particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(180,235,255,${p.alpha})`;
      ctx.fill();
    });

    state.physics.particles.forEach(p => {
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        p.size,
        0,
        Math.PI * 2
      );

      ctx.fillStyle = `rgba(150,235,255,${p.life})`;
      ctx.fill();
    });
  }

  function drawSun() {
    const sun = state.sun;

    const glow = ctx.createRadialGradient(
      sun.x, sun.y, 2,
      sun.x, sun.y, 45
    );

    glow.addColorStop(0, "rgba(255,235,150,.9)");
    glow.addColorStop(1, "rgba(255,190,60,0)");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ffe6a0";
    ctx.beginPath();
    ctx.arc(sun.x, sun.y, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawTrack() {
    const y = state.mirror.y + 24;

    ctx.strokeStyle = "#5b91a7";
    ctx.lineWidth = 5;

    ctx.beginPath();
    ctx.moveTo(state.physics.trackMin, y);
    ctx.lineTo(state.physics.trackMax, y);
    ctx.stroke();

    ctx.strokeStyle = "rgba(160,225,245,.4)";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(state.physics.trackMin, y - 7);
    ctx.lineTo(state.physics.trackMax, y - 7);
    ctx.stroke();
  }

  function drawMirror() {
    const mirror = state.mirror;

    ctx.save();
    ctx.translate(mirror.x, mirror.y);
    ctx.rotate(state.angle * Math.PI / 180);

    ctx.shadowBlur = 16;
    ctx.shadowColor = "#6eeaff";

    const gradient = ctx.createLinearGradient(
      -24, -5, 24, 5
    );

    gradient.addColorStop(0, "#4b91ad");
    gradient.addColorStop(0.5, "#e4fbff");
    gradient.addColorStop(1, "#43849d");

    ctx.fillStyle = gradient;
    ctx.fillRect(-24, -5, 48, 10);

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#b8f5ff";
    ctx.strokeRect(-24, -5, 48, 10);

    ctx.restore();

    ctx.fillStyle = "#78a9bd";
    ctx.beginPath();
    ctx.arc(mirror.x, mirror.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCollector() {
    const collector = state.collector;

    ctx.save();
    ctx.translate(collector.x, collector.y);

    ctx.shadowBlur = state.beamHit ? 24 : 8;
    ctx.shadowColor = state.beamHit ? "#65f2c3" : "#55d2ef";

    ctx.fillStyle = state.beamHit ? "#65f2c3" : "#5b9db4";

    ctx.beginPath();
    ctx.arc(0, 0, collector.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#d9f5ff";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#092333";
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawBeam() {
    if (!state.mirror.x) return;

    ctx.save();

    ctx.beginPath();
    ctx.moveTo(state.mirror.x, state.mirror.y);
    ctx.lineTo(state.beamEnd.x, state.beamEnd.y);

    ctx.strokeStyle = state.beamHit
      ? "rgba(101,242,195,.85)"
      : "rgba(255,215,120,.55)";

    ctx.lineWidth = state.beamHit ? 3 : 2;
    ctx.shadowBlur = 12;
    ctx.shadowColor = state.beamHit ? "#65f2c3" : "#ffd778";

    ctx.stroke();
    ctx.restore();
  }

  function drawFractures() {
    if (!state.physics.fracturesEnabled) return;

    state.physics.fractureZones.forEach(zone => {
      const warning = isFractureWarning(zone);
      const active = isFractureActive(zone);

      if (!warning && !active) return;

      const y = state.mirror.y + 4;

      ctx.save();

      ctx.fillStyle = active
        ? "rgba(255,70,75,.45)"
        : "rgba(255,190,75,.3)";

      ctx.fillRect(zone.x, y, zone.width, 22);

      ctx.strokeStyle = active ? "#ff626b" : "#ffc66e";
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.moveTo(zone.x + 4, y + 3);
      ctx.lineTo(zone.x + zone.width * 0.35, y + 18);
      ctx.lineTo(zone.x + zone.width * 0.55, y + 5);
      ctx.lineTo(zone.x + zone.width - 4, y + 19);
      ctx.stroke();

      ctx.restore();
    });
  }

  function drawWorld() {
    drawBackground();
    drawSun();
    drawBeam();
    drawTrack();
    drawFractures();
    drawMirror();
    drawCollector();
    drawParticles();
  }

  /* =========================================================
     MAIN RENDER
  ========================================================= */

  function renderMainScreen() {
    ctx.clearRect(0, 0, state.width, state.height);

    if (state.screen === "game") {
      drawWorld();

      if (paused) {
        ctx.fillStyle = "rgba(2,12,23,.7)";
        ctx.fillRect(0, 0, state.width, state.height);

        ctx.fillStyle = "#d9f5ff";
        ctx.font = "bold 24px monospace";
        ctx.textAlign = "center";

        ctx.fillText(
          "PAUSED",
          state.width / 2,
          state.height / 2
        );
      }
    } else {
      drawBackground();
      drawParticles();
    }
  }

  /* =========================================================
     AUDIO
  ========================================================= */

  function playTone(frequency, duration) {
    if (!state.settings.sound) return;

    try {
      const AudioContextClass =
        window.AudioContext ||
        window.webkitAudioContext;

      if (!AudioContextClass) return;

      const audio = new AudioContextClass();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();

      oscillator.frequency.value = frequency;
      oscillator.type = "sine";

      gain.gain.setValueAtTime(
        0.08,
        audio.currentTime
      );

      gain.gain.exponentialRampToValueAtTime(
        0.001,
        audio.currentTime + duration
      );

      oscillator.connect(gain);
      gain.connect(audio.destination);

      oscillator.start();
      oscillator.stop(audio.currentTime + duration);

      oscillator.onended = () => audio.close();
    } catch (error) {
      // Audio is optional.
    }
  }

  /* =========================================================
     START APPLICATION
  ========================================================= */

  initialize();

})();