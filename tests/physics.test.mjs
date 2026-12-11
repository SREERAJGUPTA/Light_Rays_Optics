import test from 'node:test';
import assert from 'node:assert/strict';
import { solveMirror, traceRays, screenProjection, reflectVector, reflectPoint,
  reflectionAngles, radians, normalizeState } from '../js/physics.js';

const near = (actual, expected, tolerance = 1e-8) => assert.ok(Math.abs(actual - expected) < tolerance, `${actual} should equal ${expected}`);
const state = (mirror, distance, extra = {}) => ({ mirror, distance, focalLength: 10, height: 4, ...extra });

for (const [name, mirror, distance, v, m] of [
  ['concave: beyond C', 'concave', 30, -15, -0.5],
  ['concave: at C', 'concave', 20, -20, -1],
  ['concave: inside F', 'concave', 5, 10, 2],
  ['convex', 'convex', 30, 7.5, 0.25],
  ['plane', 'plane', 12, 12, 1],
]) test(`PDF independent oracle: ${name}`, () => {
  const result = solveMirror(state(mirror, distance));
  near(result.v, v); near(result.m, m);
});

test('Object at concave focus: afocal, without NaN or a fake finite image', () => {
  const result = solveMirror(state('concave', 10));
  assert.equal(result.classification, 'afocal');
  assert.equal(result.v, -Infinity); assert.equal(result.m, null);
  const rays = traceRays(state('concave', 10)).rays;
  for (const ray of rays) near(ray.direction.y, -0.4);
  assert.equal(screenProjection(state('concave', 10)).available, false);
});

test('Real-image rays intersect at the independent analytical conjugate', () => {
  for (const [distance, expectedV, expectedY] of [[30, -15, -2], [20, -20, -4], [15, -30, -8]]) {
    const rays = traceRays(state('concave', distance)).rays;
    for (const ray of rays) {
      const y = ray.hit.y + (expectedV - ray.hit.x) * ray.direction.y / ray.direction.x;
      near(y, expectedY);
    }
  }
});

test('Virtual images lie on backward extensions, never on outgoing rays', () => {
  for (const [mirror, distance, expectedX, expectedY] of [['convex', 30, 7.5, 1], ['concave', 5, 10, 8]]) {
    for (const ray of traceRays(state(mirror, distance)).rays) {
      const t = (expectedX - ray.hit.x) / ray.direction.x;
      assert.ok(t < 0); near(ray.hit.y + t * ray.direction.y, expectedY);
    }
    assert.equal(screenProjection(state(mirror, distance)).available, false);
  }
});

test('Finite aperture clips principal rays and retains bounded marginal rays', () => {
  const traced = traceRays(state('concave', 5, { aperture: 4, height: 4 }));
  assert.equal(traced.clipped, 2);
  for (const ray of traced.rays) assert.ok(Math.abs(ray.hit.y) <= 2);
});

test('Screen conjugates and geometric blur match independent ray intersections', () => {
  for (const [distance, screen] of [[30, 15], [20, 20], [15, 30]]) {
    const input = state('concave', distance, { screen, height: 2 });
    assert.equal(screenProjection(input).focused, true);
  }
  const input = state('concave', 30, { screen: 12, aperture: 10 });
  const projection = screenProjection(input);
  near(projection.blur, 2);
  const edge = traceRays(input).rays.filter(ray => ray.marginal);
  const intercepts = edge.map(ray => ray.hit.y + (-12 - ray.hit.x) * ray.direction.y / ray.direction.x);
  near(Math.max(...intercepts) - Math.min(...intercepts), 2);
  assert.equal(screenProjection({ ...input, showScreen: false }).available, false);
});

test('Vector reflection preserves length and reverses normal component', () => {
  for (const angle of [-20, 0, 20]) {
    const normal = { x: Math.cos(radians(angle)), y: Math.sin(radians(angle)) };
    const direction = { x: 3, y: -4 };
    const reflected = reflectVector(direction, normal);
    near(Math.hypot(reflected.x, reflected.y), 5);
    near(reflected.x * normal.x + reflected.y * normal.y, -(direction.x * normal.x + direction.y * normal.y));
    const angles = reflectionAngles(direction, normal); near(angles.incidence, angles.reflection);
  }
  assert.throws(() => reflectVector({ x: 1, y: 0 }, { x: 0, y: 0 }), RangeError);
});

test('Normal incidence and twice-the-mirror-angle rotation', () => {
  near(reflectionAngles({ x: 1, y: 0 }, { x: 1, y: 0 }).incidence, 0);
  const d = { x: 1, y: -0.2 };
  const a = reflectVector(d, { x: 1, y: 0 });
  const b = reflectVector(d, { x: Math.cos(radians(15)), y: Math.sin(radians(15)) });
  near((Math.atan2(b.y, b.x) - Math.atan2(a.y, a.x)) * 180 / Math.PI, 30);
});

test('Tilted plane images reflect both endpoints exactly', () => {
  const input = state('plane', 12, { tilt: 15 });
  const result = solveMirror(input), expected = reflectPoint({ x: -12, y: 4 }, result.normal);
  near(result.imageTop.x, expected.x); near(result.imageTop.y, expected.y);
  near(Math.hypot(result.imageTop.x - result.imageBase.x, result.imageTop.y - result.imageBase.y), 4);
  for (const ray of traceRays(input, result).rays) {
    const dx = expected.x - ray.hit.x, dy = expected.y - ray.hit.y;
    near(dx * ray.direction.y - dy * ray.direction.x, 0);
    assert.ok(dx * ray.direction.x + dy * ray.direction.y < 0);
  }
});

test('Focal singularity is continuous on each side and classifications change', () => {
  assert.equal(solveMirror(state('concave', 10.001)).classification, 'real');
  assert.equal(solveMirror(state('concave', 9.999)).classification, 'virtual');
  for (const mirror of ['concave', 'convex', 'plane']) for (let distance = 2; distance <= 80; distance += 0.5) {
    const result = solveMirror(state(mirror, distance));
    assert.ok(!Number.isNaN(result.v));
    for (const ray of traceRays(state(mirror, distance), result).rays) {
      assert.ok(Number.isFinite(ray.direction.x) && Number.isFinite(ray.direction.y));
    }
  }
});

test('Invalid persisted or shared state cannot inject unknown modes or nonfinite values', () => {
  const normalized = normalizeState({ distance: Infinity, focalLength: -10, mirror: '<script>', tilt: 100, view: 'invalid', showRays: 'yes' });
  assert.equal(normalized.distance, 30); assert.equal(normalized.focalLength, 5);
  assert.equal(normalized.mirror, 'concave'); assert.equal(normalized.tilt, 20);
  assert.equal(normalized.showRays, true);
});

test('The complete object remains in front of a pivoted plane at domain limits', () => {
  const result = solveMirror({ mirror: 'plane', distance: 2, height: 6, tilt: 20 });
  assert.ok(-2 * result.normal.x + 6 * result.normal.y < 0);
  near(result.incidence, result.reflection);
});
