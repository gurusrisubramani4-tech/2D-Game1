import { state } from "./state.js";
import { CONFIG } from "./config.js";

const BOUNDS = {
  minX: 690,
  maxX: 880,
  minY: 130,
  maxY: 390
};

export function updateCollector(deltaTime) {
  if (state.paused || state.ended) {
    return;
  }

  const levelConfig = CONFIG.levels[state.level - 1];

  if (!levelConfig) {
    return;
  }

  const speed = levelConfig.collectorSpeed;

  state.collectorX +=
    Math.sin(state.elapsed * speed) * deltaTime * 15;

  state.collectorY =
    245 + Math.sin(state.elapsed * speed * 0.7) * 95;

  state.collectorX = Math.max(
    BOUNDS.minX,
    Math.min(BOUNDS.maxX, state.collectorX)
  );

  state.collectorY = Math.max(
    BOUNDS.minY,
    Math.min(BOUNDS.maxY, state.collectorY)
  );
}

export function getCollectorPosition() {
  return {
    x: state.collectorX,
    y: state.collectorY
  };
}

export function isCollectorIlluminated(beam) {
  if (!beam || typeof beam.distance !== "number") {
    return false;
  }

  return beam.distance < 28;
}

export function updateCollectorHit(beam) {
  state.beamHit = isCollectorIlluminated(beam);
  return state.beamHit;
}

export function resetCollector() {
  state.collectorX = 760;
  state.collectorY = 220;
  state.beamHit = false;
}