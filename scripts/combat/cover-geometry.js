const epsilon = 0.000001;

function edgeTouchesCircle(ax, ay, bx, by, circle) {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (!lengthSquared) return false;
  const fraction = Math.max(0, Math.min(1, ((circle.x - ax) * dx + (circle.y - ay) * dy) / lengthSquared));
  return Math.hypot(circle.x - ax - fraction * dx, circle.y - ay - fraction * dy) <= circle.radius + epsilon;
}

// Clip the segment against the footprint and require positive length, including along a shared side.
function edgeTouchesRectangle(ax, ay, bx, by, bounds) {
  let first = 0;
  let last = 1;
  for (const [origin, delta, low, high] of [[ax, bx - ax, bounds.left, bounds.right], [ay, by - ay, bounds.top, bounds.bottom]]) {
    if (!delta) {
      if (origin < low || origin > high) return false;
      continue;
    }
    const near = (low - origin) / delta;
    const far = (high - origin) / delta;
    first = Math.max(first, Math.min(near, far));
    last = Math.min(last, Math.max(near, far));
    if (last <= first) return false;
  }
  return (last - first) * Math.hypot(bx - ax, by - ay) > epsilon;
}

export function footprintTouchesRegion(token, position, footprint, region) {
  if (!footprint || !region.polygonTree) return token.testInsideRegion?.(region, position) ?? false;
  const level = position?.level ?? token.level;
  if (region.includedInLevel && !region.includedInLevel(level)) return false;
  const elevation = position?.elevation ?? token.elevation ?? 0;
  const { bottom = -Infinity, top = Infinity, topInclusive = true } = region.elevation ?? {};
  if (elevation < bottom || elevation > top || (elevation === top && !topInclusive)) return false;

  const { base, bounds } = footprint;
  const box = bounds ?? { left: base.x - base.radius, right: base.x + base.radius, top: base.y - base.radius, bottom: base.y + base.radius };
  const regionBounds = region.bounds;
  if (regionBounds && (box.right < regionBounds.left - epsilon || box.left > regionBounds.right + epsilon ||
      box.bottom < regionBounds.top - epsilon || box.top > regionBounds.bottom + epsilon)) return false;

  const center = bounds ? { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 } : base;
  if (region.polygonTree.testPoint(center)) return true;
  for (const { points } of region.polygons) {
    for (let end = 0, start = points.length - 2; end < points.length; start = end, end += 2) {
      const ax = points[start], ay = points[start + 1], bx = points[end], by = points[end + 1];
      if (bounds ? edgeTouchesRectangle(ax, ay, bx, by, bounds) : edgeTouchesCircle(ax, ay, bx, by, base)) return true;
    }
  }
  return false;
}

export function regionInLineOfFire(region, from, to) {
  const move = CONST.REGION_MOVEMENT_SEGMENTS.MOVE;
  return region.segmentizeMovementPath([from, to], [{ x: 0, y: 0 }]).some(segment =>
    segment.type === move && (Math.hypot(segment.to.x - segment.from.x, segment.to.y - segment.from.y) > epsilon ||
      Math.abs(segment.to.elevation - segment.from.elevation) > epsilon));
}
