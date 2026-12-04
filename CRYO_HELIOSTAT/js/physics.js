
export function normalizeVector(vector) {
  const length = Math.hypot(vector.x, vector.y) || 1;

  return {
    x: vector.x / length,
    y: vector.y / length
  };
}

export function segmentDistance(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;

  const lengthSquared = dx * dx + dy * dy || 1;

  const t = Math.max(
    0,
    Math.min(
      1,
      ((px - x1) * dx + (py - y1) * dy) / lengthSquared
    )
  );

  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;

  return Math.hypot(px - closestX, py - closestY);
}

export function calculateBeam(angle, track, collector) {
  const mirror = {
    x: track === 0 ? 420 : 520,
    y: track === 0 ? 300 : 355
  };

  const sun = {
    x: 95,
    y: 175
  };

  const incomingAngle = Math.atan2(
    mirror.y - sun.y,
    mirror.x - sun.x
  );

  const mirrorAngle = angle * Math.PI / 180;

  const reflectedAngle =
    2 * mirrorAngle - incomingAngle;

  const directionX = Math.cos(reflectedAngle);
  const directionY = Math.sin(reflectedAngle);

  const end = {
    x: mirror.x + directionX * 1000,
    y: mirror.y + directionY * 1000
  };

  const distance = segmentDistance(
    collector.x,
    collector.y,
    mirror.x,
    mirror.y,
    end.x,
    end.y
  );

  return {
    start: sun,
    mirror,
    end,
    distance,
    hit: distance < 28
  };
}
