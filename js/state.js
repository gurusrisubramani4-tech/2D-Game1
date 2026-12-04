
import { CONFIG } from "./config.js";

export const state = {
  screen: "menu",
  level: 1,

  angle: 35,
  track: 0,
  health: CONFIG.maxHealth,

  elapsed: 0,
  remaining: 150,

  collectorX: 760,
  collectorY: 220,

  beamHit: false,

  paused: false,
  ended: false,
  won: false,
  lost: false,

  fractureOn: false,

  empLocked: false,
  empRemaining: 0,
  empCooldown: 18,

  hazardClock: 0,

  score: 0,

  lastFrame: 0,

  sound: true,
  reducedMotion: false,

  progress: {
    level1: false,
    level2: false
  },

  message: "Align the mirror to illuminate the collector.",

  audioContext: null
};

export function resetRun(level) {
  const cfg = CONFIG.levels[level - 1];

  Object.assign(state, {
    screen: "game",
    level,

    angle: 35,
    track: 0,
    health: CONFIG.maxHealth,

    elapsed: 0,
    remaining: cfg.duration,

    collectorX: 760,
    collectorY: 220,

    beamHit: false,

    paused: false,
    ended: false,
    won: false,
    lost: false,

    fractureOn: false,

    empLocked: false,
    empRemaining: 0,
    empCooldown: 18,

    hazardClock: 0,
    score: 0,

    message: "Rotate the mirror and guide the beam to the moving collector."
  });
}
