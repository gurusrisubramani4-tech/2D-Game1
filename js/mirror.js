import { state } from "./state.js";
import { CONFIG } from "./config.js";

const TRACKS = [
  { x: 420, y: 300 },
  { x: 520, y: 355 }
];

export function getMirrorPosition() {
  return TRACKS[state.track] || TRACKS[0];
}

export function rotateMirror(direction) {
  if (state.paused || state.ended || state.empLocked) {
    return;
  }

  const nextAngle =
    state.angle + direction * CONFIG.rotationStep;

  state.angle = Math.max(
    CONFIG.minAngle,
    Math.min(CONFIG.maxAngle, nextAngle)
  );
}

export function moveMirrorTrack(direction) {
  if (state.paused || state.ended || state.empLocked) {
    return;
  }

  const nextTrack = state.track + direction;

  if (nextTrack < 0 || nextTrack >= TRACKS.length) {
    state.message = "Mirror cannot move beyond this track.";
    return;
  }

  state.track = nextTrack;
  state.message = `Mirror moved to track ${state.track + 1}.`;
}

export function setMirrorAngle(angle) {
  state.angle = Math.max(
    CONFIG.minAngle,
    Math.min(CONFIG.maxAngle, angle)
  );
}

export function getMirrorData() {
  return {
    ...getMirrorPosition(),
    angle: state.angle,
    track: state.track
  };
}