import { state } from "./state.js";
import { CONFIG } from "./config.js";

export function updateFrost(deltaTime) {
  if (state.level !== 2 || state.paused || state.ended) {
    state.fractureOn = false;
    return;
  }

  const levelConfig = CONFIG.levels[state.level - 1];

  if (!levelConfig || !levelConfig.hazardPeriod) {
    return;
  }

  state.hazardClock += deltaTime;

  const cycle = levelConfig.hazardPeriod;

  // Frost fracture activates periodically.
  const activeDuration = 3;

  state.fractureOn =
    (state.hazardClock % cycle) < activeDuration;
}

export function isInsideFrostZone(x, y) {
  if (!state.fractureOn) {
    return false;
  }

  const zone = {
    x: 465,
    y: 420,
    width: 210,
    height: 35
  };

  return (
    x >= zone.x &&
    x <= zone.x + zone.width &&
    y >= zone.y &&
    y <= zone.y + zone.height
  );
}

export function checkFrostCollision(object) {
  if (!object) {
    return false;
  }

  return isInsideFrostZone(object.x, object.y);
}

export function getFrostZone() {
  return {
    x: 465,
    y: 420,
    width: 210,
    height: 35,
    active: state.fractureOn
  };
}

export function resetFrost() {
  state.fractureOn = false;
  state.hazardClock = 0;
}