/** Shared drawing helpers. Clipping never changes the underlying optical solution. */
export function viewBounds(state, result, aspect = 1.8) {
  const xs = [-state.distance, 0];
  if (state.showScreen) xs.push(-state.screen);
  if (state.mirror !== 'plane') xs.push(result.f, result.radius);
  if (result.imageBase && Math.abs(result.imageBase.x) <= 90) xs.push(result.imageBase.x, result.imageTop.x);
  let minX = Math.min(-12, ...xs) - 7, maxX = Math.max(12, ...xs) + 7;
  let spanY = Math.max(22, (maxX - minX) / Math.max(0.6, aspect));
  if (result.imageTop && Math.abs(result.imageTop.y) < 24) spanY = Math.max(spanY, Math.abs(result.imageTop.y) * 2 + 7);
  const spanX = Math.max(maxX - minX, spanY * aspect);
  const middle = (minX + maxX) / 2;
  minX = middle - spanX / 2; maxX = middle + spanX / 2;
  return { minX, maxX, minY: -spanY / 2, maxY: spanY / 2 };
}

export function outgoingEnd(ray, state, bounds) {
  const { hit, direction: d } = ray;
  const parameters = [];
  if (d.x < -1e-9) parameters.push((bounds.minX - hit.x) / d.x);
  if (d.x > 1e-9) parameters.push((bounds.maxX - hit.x) / d.x);
  if (d.y < -1e-9) parameters.push((bounds.minY - hit.y) / d.y);
  if (d.y > 1e-9) parameters.push((bounds.maxY - hit.y) / d.y);
  let time = Math.min(...parameters.filter(t => t >= 0));
  if (!Number.isFinite(time)) time = 100;
  if (state.showScreen && Math.abs(d.x) > 1e-9) {
    const screenTime = (-state.screen - hit.x) / d.x;
    const screenY = hit.y + screenTime * d.y;
    if (screenTime >= 0 && screenTime < time && Math.abs(screenY) <= 7) time = screenTime;
  }
  return { x: hit.x + time * d.x, y: hit.y + time * d.y };
}

export function pointWithin(point, bounds, margin = 0) {
  return point && point.x >= bounds.minX + margin && point.x <= bounds.maxX - margin
    && point.y >= bounds.minY + margin && point.y <= bounds.maxY - margin;
}
