/**
 * Independent, renderer-free optical model. All lengths are centimetres.
 * Pole: (0, 0). Incident light travels towards +x. Real objects have u < 0.
 * Curved mirrors use the paraxial approximation, NOT an exact spherical tracer.
 */
export const EPSILON = 1e-9;
export const LIMITS = Object.freeze({
  distance: [2, 80], focalLength: [5, 20], height: [1, 6],
  screen: [2, 80], aperture: [4, 12], tilt: [-20, 20],
});
export const DEFAULT_STATE = Object.freeze({
  mirror: 'concave', distance: 30, focalLength: 10, height: 4,
  screen: 23, aperture: 12, tilt: 0, grade: 'foundation',
  view: '3d', mode: 'explore', showRays: true,
  showExtensions: true, showScreen: true, animate: true, hideAnswers: false,
});

export function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }
export function radians(degrees) { return degrees * Math.PI / 180; }
export function degrees(radiansValue) { return radiansValue * 180 / Math.PI; }
export function normalizeState(input = {}) {
  const state = { ...DEFAULT_STATE };
  for (const [key, range] of Object.entries(LIMITS)) {
    if (typeof input[key] === 'number' && Number.isFinite(input[key])) {
      state[key] = clamp(input[key], ...range);
    }
  }
  for (const [key, choices] of Object.entries({
    mirror: ['concave', 'convex', 'plane'], grade: ['foundation', 'advanced'],
    view: ['3d', '2d'], mode: ['explore', 'explain', 'investigate', 'teacher'],
  })) if (choices.includes(input[key])) state[key] = input[key];
  for (const key of ['showRays', 'showExtensions', 'showScreen', 'animate', 'hideAnswers']) {
    if (typeof input[key] === 'boolean') state[key] = input[key];
  }
  if (state.mirror === 'plane') {
    // A tall object very near a tilted plane must remain on its reflecting side.
    const maximumTilt = Math.floor(degrees(Math.atan(state.distance / state.height)) - .1);
    state.tilt = Math.min(state.tilt, maximumTilt);
  }
  return state;
}

export function reflectVector(direction, normal) {
  const length = Math.hypot(normal.x, normal.y);
  if (!length) throw new RangeError('A reflection normal must have nonzero length.');
  const nx = normal.x / length, ny = normal.y / length;
  const dot = direction.x * nx + direction.y * ny;
  return { x: direction.x - 2 * dot * nx, y: direction.y - 2 * dot * ny };
}

export function reflectPoint(point, normal) {
  return reflectVector(point, normal); // Mirror plane passes through the origin.
}

export function reflectionAngles(direction, normal) {
  const reflected = reflectVector(direction, normal);
  const cosine = Math.abs((direction.x * normal.x + direction.y * normal.y)
    / (Math.hypot(direction.x, direction.y) * Math.hypot(normal.x, normal.y)));
  const incidence = degrees(Math.acos(clamp(cosine, -1, 1)));
  const reflectedCosine = Math.abs((reflected.x * normal.x + reflected.y * normal.y)
    / (Math.hypot(reflected.x, reflected.y) * Math.hypot(normal.x, normal.y)));
  return { incidence, reflection: degrees(Math.acos(clamp(reflectedCosine, -1, 1))), reflected };
}

export function solveMirror(input) {
  const state = normalizeState(input);
  const { mirror, distance, focalLength, height, tilt } = state;
  if (mirror === 'plane') {
    const normal = { x: Math.cos(radians(tilt)), y: Math.sin(radians(tilt)) };
    const imageBase = reflectPoint({ x: -distance, y: 0 }, normal);
    const imageTop = reflectPoint({ x: -distance, y: height }, normal);
    const angles = reflectionAngles({ x: distance, y: -height }, normal);
    const u = -distance * normal.x;
    return {
      u, f: Infinity, radius: Infinity, v: -u, m: 1,
      imageHeight: height, imageBase, imageTop, normal,
      classification: 'virtual', orientation: 'upright', size: 'same size',
      zone: 'Behind the mirror', ...angles, reflectedRotation: 2 * tilt,
    };
  }
  const u = -distance;
  const f = mirror === 'concave' ? -focalLength : focalLength;
  const inverseV = 1 / f - 1 / u;
  if (Math.abs(inverseV) < EPSILON) {
    return {
      u, f, radius: 2 * f, v: -Infinity, m: null, imageHeight: null,
      imageBase: null, imageTop: null, classification: 'afocal',
      orientation: 'no finite image', size: 'at infinity', zone: 'At the focus',
    };
  }
  const v = 1 / inverseV, m = -v / u;
  let zone = 'Behind the mirror';
  if (mirror === 'concave') {
    zone = distance > 2 * focalLength + EPSILON ? 'Between F and C'
      : Math.abs(distance - 2 * focalLength) < EPSILON ? 'At the centre of curvature'
        : distance > focalLength ? 'Beyond C' : 'Behind the mirror';
  }
  return {
    u, f, radius: 2 * f, v, m, imageHeight: m * height,
    imageBase: { x: v, y: 0 }, imageTop: { x: v, y: m * height },
    classification: v < 0 ? 'real' : 'virtual',
    orientation: m < 0 ? 'inverted' : 'upright',
    size: Math.abs(Math.abs(m) - 1) < EPSILON ? 'same size' : Math.abs(m) > 1 ? 'enlarged' : 'diminished',
    zone,
  };
}

/** Three principal rays, with faint marginal rays to expose the finite aperture. */
export function traceRays(input, solution = solveMirror(input)) {
  const state = normalizeState(input), source = { x: -state.distance, y: state.height };
  const half = state.aperture / 2;
  if (state.mirror === 'plane') {
    const tangent = { x: -solution.normal.y, y: solution.normal.x };
    return { clipped: 0, rays: [-half * 0.8, 0, half * 0.8].map((height, index) => {
      const hit = { x: tangent.x * height, y: tangent.y * height };
      const incoming = { x: hit.x - source.x, y: hit.y - source.y };
      const direction = reflectVector(incoming, solution.normal);
      const length = Math.hypot(direction.x, direction.y);
      return { name: index === 1 ? 'Pole ray' : 'Reflected ray', source, hit,
        direction: { x: direction.x / length, y: direction.y / length }, marginal: false };
    }) };
  }
  const candidates = [
    { name: 'Parallel ray', y: state.height },
    { name: 'Pole ray', y: 0 },
  ];
  const denominator = solution.f - solution.u;
  if (Math.abs(denominator) > EPSILON) {
    candidates.push({ name: 'Focal ray', y: solution.f * state.height / denominator });
  }
  let clipped = 0;
  const rays = candidates.filter(ray => {
    if (Math.abs(ray.y) > half + EPSILON) { clipped++; return false; }
    return true;
  });
  for (const y of [-half, half]) {
    if (!rays.some(ray => Math.abs(ray.y - y) < EPSILON)) {
      rays.push({ name: 'Aperture edge', y, marginal: true });
    }
  }
  return { clipped, rays: rays.map(ray => ({
    name: ray.name, marginal: Boolean(ray.marginal), source,
    hit: { x: 0, y: ray.y },
    direction: { x: -1, y: state.height / solution.u
      + ray.y * (1 / solution.f - 1 / solution.u) },
  })) };
}

export function screenProjection(input, solution = solveMirror(input)) {
  const state = normalizeState(input);
  if (!state.showScreen) return { available: false, focused: false, status: 'Screen hidden', blur: null, centre: null };
  if (solution.classification !== 'real') return {
    available: false, focused: false, status: solution.classification === 'afocal'
      ? 'No finite focus' : 'Virtual image: cannot project', blur: null, centre: null,
  };
  const blur = state.aperture * Math.abs(1 - state.screen / Math.abs(solution.v));
  const centre = state.screen * state.height / solution.u;
  const onScreen = Math.abs(centre) + blur / 2 <= 7;
  const focused = blur <= 0.16 && onScreen;
  return { available: true, focused, blur, centre, onScreen,
    status: focused ? 'In focus' : !onScreen ? 'Spot extends past screen' : 'Move the screen to focus' };
}

export function describeExperiment(state, result = solveMirror(state)) {
  if (result.classification === 'afocal') return 'The object is at the focus. Reflected rays are parallel and no image forms at a finite distance.';
  const where = result.classification === 'real' ? 'in front of the mirror' : 'behind the mirror';
  return `The ${state.mirror} mirror forms a ${result.classification}, ${result.orientation}, ${result.size} image ${where}. ${result.classification === 'real' ? 'A screen can capture it at the image position.' : 'A screen cannot capture this virtual image.'}`;
}
