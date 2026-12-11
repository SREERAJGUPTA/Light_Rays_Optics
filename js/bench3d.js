import * as THREE from 'three';
import { OrbitControls } from 'three/addons/OrbitControls.js';
import { traceRays, radians } from './physics.js';
import { viewBounds, outgoingEnd, pointWithin } from './geometry.js';
import { paintScreen } from './screen.js';

const COLORS = { object: 0xdaf5a0, reflected: 0x75e5cf, virtual: 0xc2aff6, metal: 0x596e77 };
const vector = point => new THREE.Vector3(point.x, point.y, 0);

function disposeGroup(group) {
  group.traverse(object => {
    object.geometry?.dispose();
    if (object.material) for (const material of [object.material].flat()) {
      material.map?.dispose(); material.dispose();
    }
  });
  group.clear();
}

function label(content, color = '#b6c7c8', scale = 1) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.font = '500 38px Segoe UI, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#10191eaa'; ctx.beginPath(); ctx.roundRect(256 - ctx.measureText(content).width / 2 - 18, 14, ctx.measureText(content).width + 36, 67, 12); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(content, 256, 48);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(16 * scale, 3 * scale, 1); sprite.renderOrder = 10;
  return sprite;
}

function cylinderBetween(a, b, radius, material) {
  const difference = b.clone().sub(a), length = difference.length();
  if (length < 1e-8) return new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), difference.normalize());
  return mesh;
}

function dashedLine(a, b, color, opacity = .7) {
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]),
    new THREE.LineDashedMaterial({ color, transparent: true, opacity, dashSize: .55, gapSize: .4, depthWrite: false }));
  line.computeLineDistances(); return line;
}

function arrow(base, top, color, opacity = 1, virtual = false) {
  const group = new THREE.Group(), a = vector(base), b = vector(top);
  const difference = b.clone().sub(a), length = difference.length();
  if (length < .001) return group;
  const direction = difference.clone().normalize(), headLength = Math.min(.9, length * .35);
  const material = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: .35, roughness: .35, transparent: opacity < 1, opacity });
  if (virtual) group.add(dashedLine(a, b.clone().addScaledVector(direction, -headLength), color, opacity));
  else group.add(cylinderBetween(a, b.clone().addScaledVector(direction, -headLength), .1, material));
  const head = new THREE.Mesh(new THREE.ConeGeometry(headLength * .32, headLength, 16), material.clone());
  head.position.copy(b).addScaledVector(direction, -headLength / 2);
  head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction); group.add(head);
  return group;
}

export class OpticalBench {
  constructor(container, onChange, onFailure) {
    this.container = container; this.onChange = onChange; this.onFailure = onFailure;
    this.active = true; this.dirty = true; this.photons = []; this.drag = null;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.3;
    container.append(this.renderer.domElement);
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x10191e);
    this.scene.fog = new THREE.FogExp2(0x10191e, .003);
    this.camera = new THREE.PerspectiveCamera(36, 1, .1, 700);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true; this.controls.dampingFactor = .1;
    this.controls.minDistance = 24; this.controls.maxDistance = 250;
    this.controls.minPolarAngle = .15; this.controls.maxPolarAngle = Math.PI * .49;
    this.controls.rotateSpeed = .65; this.controls.zoomSpeed = .7;
    this.scene.add(new THREE.HemisphereLight(0xd5f6ed, 0x17262b, 2.7));
    const key = new THREE.DirectionalLight(0xe3efe6, 3); key.position.set(-35, 45, 35); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x75e5cf, 2); rim.position.set(30, 15, -30); this.scene.add(rim);
    this.fixed = new THREE.Group(); this.scene.add(this.fixed);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(230, 150), new THREE.MeshStandardMaterial({ color: 0x15232a, roughness: .88, metalness: .15 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(-15, -8.3, 0); this.fixed.add(floor);
    const grid = new THREE.GridHelper(180, 36, 0x35504d, 0x253b3e); grid.position.set(-15, -8.27, 0);
    grid.material.transparent = true; grid.material.opacity = .7; this.fixed.add(grid);
    for (const z of [-1.4, 1.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(125, .45, .35), new THREE.MeshStandardMaterial({ color: 0x657b80, metalness: .8, roughness: .3 }));
      rail.position.set(-27.5, -7.1, z); this.fixed.add(rail);
    }
    this.apparatus = new THREE.Group(); this.scene.add(this.apparatus);
    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2();
    this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.bindPointerEvents();
    this.renderer.domElement.addEventListener('webglcontextlost', event => {
      event.preventDefault(); this.setActive(false); this.onFailure('The 3D graphics context was lost. The 2D laboratory is ready to use.');
    });
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(container);
    this.resize(); this.frame = this.frame.bind(this); this.raf = requestAnimationFrame(this.frame);
  }

  resize() {
    const width = this.container.clientWidth, height = this.container.clientHeight;
    if (width < 1 || height < 1) return;
    this.renderer.setSize(width, height); this.camera.aspect = width / height; this.camera.updateProjectionMatrix();
    if (this.state) this.fit(); this.dirty = true;
  }

  stand(x, color = COLORS.metal) {
    const material = new THREE.MeshStandardMaterial({ color, roughness: .45, metalness: .65 });
    const foot = new THREE.Mesh(new THREE.BoxGeometry(2.6, .8, 4.2), material); foot.position.set(x, -7.55, 0);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.18, .24, 6.4, 12), material.clone()); post.position.set(x, -3.95, 0);
    this.apparatus.add(foot, post);
  }

  update(state, result, projection) {
    this.state = state; this.result = result;
    disposeGroup(this.apparatus); this.photons = [];
    this.bounds = viewBounds(state, result, Math.max(1.25, this.camera.aspect));
    const { minX, maxX } = this.bounds;
    this.apparatus.add(dashedLine(new THREE.Vector3(minX, 0, 0), new THREE.Vector3(maxX, 0, 0), 0x799794, .5));
    for (let x = -80; x <= 40; x += 10) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(.06, .04, 1), new THREE.MeshBasicMaterial({ color: 0x839a97 })); tick.position.set(x, -6.82, 0); this.apparatus.add(tick);
      const caption = label(`${state.grade === 'advanced' ? x : Math.abs(x)}`, '#9bb4b5', .6); caption.position.set(x, -6.7, 2.7); this.apparatus.add(caption);
    }
    this.stand(-state.distance);
    const object = arrow({ x: -state.distance, y: 0 }, { x: -state.distance, y: state.height }, COLORS.object);
    object.userData.dragKind = 'object'; this.apparatus.add(object);
    const objectHit = new THREE.Mesh(new THREE.CylinderGeometry(.85, .85, state.height + 2, 8), new THREE.MeshBasicMaterial({ visible: false }));
    objectHit.position.set(-state.distance, state.height / 2, 0); objectHit.userData.dragKind = 'object'; this.apparatus.add(objectHit);
    const objectLabel = label('Object', '#daf5a0', .9); objectLabel.position.set(-state.distance, state.height + 2.5, 0); this.apparatus.add(objectLabel);

    this.stand(0); const mirror = new THREE.Group(), radius = state.aperture / 2;
    const surface = new THREE.Mesh(new THREE.CircleGeometry(radius, 80), new THREE.MeshPhysicalMaterial({ color: 0x8db9ae, roughness: .19, metalness: .82, clearcoat: 1, side: THREE.DoubleSide }));
    surface.rotation.y = Math.PI / 2; surface.position.x = .08; mirror.add(surface);
    const backing = new THREE.Mesh(new THREE.CylinderGeometry(radius + .15, radius + .15, .38, 80), new THREE.MeshStandardMaterial({ color: 0x3f535b, metalness: .85, roughness: .25 }));
    backing.rotation.z = Math.PI / 2; backing.position.x = .34; mirror.add(backing);
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(radius + .03, .13, 10, 80), new THREE.MeshStandardMaterial({ color: 0xb2c9b8, metalness: .85, roughness: .2 }));
    rimMesh.rotation.y = Math.PI / 2; rimMesh.position.x = -.02; mirror.add(rimMesh);
    // An arc etched on the surface indicates the selected schematic curvature.
    if (state.mirror !== 'plane') {
      const points = [];
      for (let i = 0; i <= 40; i++) {
        const y = -radius + i / 40 * radius * 2;
        points.push(new THREE.Vector3(-.05, y, (state.mirror === 'concave' ? -1 : 1) * .6 * (y / radius) ** 2));
      }
      mirror.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0xd6f3e2, transparent: true, opacity: .6 })));
    } else {
      mirror.rotation.z = radians(state.tilt);
      const handle = new THREE.Mesh(new THREE.SphereGeometry(.48, 16, 12), new THREE.MeshStandardMaterial({ color: COLORS.object, emissive: COLORS.object, emissiveIntensity: .25 }));
      handle.position.set(0, radius, 0); handle.userData.dragKind = 'tilt'; mirror.add(handle);
      this.apparatus.add(dashedLine(new THREE.Vector3(-result.normal.x * 9, -result.normal.y * 9, .1), new THREE.Vector3(result.normal.x * 9, result.normal.y * 9, .1), 0xd9c2a2));
    }
    this.apparatus.add(mirror);
    const mirrorLabel = label(`${state.mirror[0].toUpperCase() + state.mirror.slice(1)} mirror`, '#c4ded5', 1); mirrorLabel.position.set(0, radius + 3, 0); this.apparatus.add(mirrorLabel);

    if (state.mirror !== 'plane') for (const [x, name] of [[result.f, 'F'], [result.radius, 'C']]) {
      const mark = new THREE.Mesh(new THREE.SphereGeometry(.15, 12, 8), new THREE.MeshBasicMaterial({ color: 0xc7dcc0 })); mark.position.set(x, 0, 0);
      const tag = label(name, '#c7dcc0', .7); tag.position.set(x, -1.5, 0); this.apparatus.add(mark, tag);
    }

    if (!state.hideAnswers && pointWithin(result.imageTop, this.bounds, 1) && pointWithin(result.imageBase, this.bounds, 1)) {
      const virtual = result.classification === 'virtual';
      this.apparatus.add(arrow(result.imageBase, result.imageTop, virtual ? COLORS.virtual : COLORS.reflected, .8, virtual));
      const imageLabel = label(virtual ? 'Virtual image' : 'Image position', virtual ? '#c2aff6' : '#75e5cf', .9);
      imageLabel.position.set(result.imageTop.x, result.imageTop.y + (result.m < 0 ? -2.2 : 2.2), 0); this.apparatus.add(imageLabel);
    }

    if (state.showScreen) {
      this.stand(-state.screen);
      const screenGroup = new THREE.Group(); screenGroup.position.x = -state.screen; screenGroup.userData.dragKind = 'screen';
      const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 384; paintScreen(canvas, state, projection);
      const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(8, 14), new THREE.MeshStandardMaterial({ map: texture, side: THREE.DoubleSide, transparent: true, opacity: .68, roughness: .9 }));
      screen.rotation.y = Math.PI / 2; screenGroup.add(screen);
      const border = new THREE.Line(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, -7, -4), new THREE.Vector3(0, 7, -4), new THREE.Vector3(0, 7, 4), new THREE.Vector3(0, -7, 4), new THREE.Vector3(0, -7, -4),
      ]), new THREE.LineBasicMaterial({ color: projection.focused ? COLORS.reflected : 0x99b0b9 })); screenGroup.add(border);
      const tag = label('Screen', '#bfcdd8', .85); tag.position.set(0, -8.7, 0); screenGroup.add(tag); this.apparatus.add(screenGroup);
    }

    if (state.showRays) for (const ray of traceRays(state, result).rays) {
      const end = outgoingEnd(ray, state, this.bounds), source = vector(ray.source), hit = vector(ray.hit), finish = vector(end);
      for (const [a, b, color] of [[source, hit, COLORS.object], [hit, finish, COLORS.reflected]]) {
        this.apparatus.add(cylinderBetween(a, b, ray.marginal ? .018 : .035, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: ray.marginal ? .2 : .88, depthWrite: false })));
        if (!ray.marginal) this.apparatus.add(cylinderBetween(a, b, .13, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .045, depthWrite: false, blending: THREE.AdditiveBlending })));
      }
      if (state.showExtensions && !state.hideAnswers && result.classification === 'virtual') {
        let end = result.imageTop;
        if (!pointWithin(end, this.bounds)) end = outgoingEnd({ hit: ray.hit, direction: { x: end.x - ray.hit.x, y: end.y - ray.hit.y } }, { showScreen: false }, this.bounds);
        this.apparatus.add(dashedLine(hit, vector(end), COLORS.virtual, ray.marginal ? .2 : .65));
      }
      if (!ray.marginal) {
        const photon = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf5ffe2 }));
        this.apparatus.add(photon); this.photons.push({ photon, source, hit, finish, first: source.distanceTo(hit), second: hit.distanceTo(finish) });
      }
    }
    if (!this.fitted) { this.fit(); this.fitted = true; }
    this.dirty = true;
  }

  fit() {
    if (!this.state) return;
    const bounds = viewBounds(this.state, this.result, Math.max(.8, this.camera.aspect));
    const horizontal = (bounds.maxX - bounds.minX) / Math.max(.8, this.camera.aspect);
    const span = Math.max(horizontal, bounds.maxY - bounds.minY, 28);
    const distance = Math.max(50, span / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))) * 1.1);
    this.controls.target.set((bounds.minX + bounds.maxX) / 2, -1.5, 0);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(-.42, .36, 1).normalize().multiplyScalar(distance));
    this.controls.update(); this.dirty = true;
  }

  bindPointerEvents() {
    const canvas = this.renderer.domElement;
    const updatePointer = event => {
      const rect = canvas.getBoundingClientRect();
      this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
    };
    const kindOf = object => {
      while (object && !object.userData.dragKind) object = object.parent;
      return object?.userData.dragKind;
    };
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      updatePointer(event);
      const picked = this.raycaster.intersectObjects(this.apparatus.children, true).find(hit => kindOf(hit.object));
      if (!picked) return;
      this.drag = kindOf(picked.object); this.controls.enabled = false;
      canvas.setPointerCapture(event.pointerId); event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    canvas.addEventListener('pointermove', event => {
      updatePointer(event);
      if (!this.drag) {
        const hit = this.raycaster.intersectObjects(this.apparatus.children, true).some(hit => kindOf(hit.object));
        canvas.style.cursor = hit ? 'ew-resize' : 'grab'; return;
      }
      const point = new THREE.Vector3();
      if (!this.raycaster.ray.intersectPlane(this.dragPlane, point)) return;
      if (this.drag === 'tilt') this.onChange({ tilt: Math.round(THREE.MathUtils.radToDeg(Math.atan2(-point.x, point.y))) });
      else this.onChange({ [this.drag === 'object' ? 'distance' : 'screen']: Math.round(-point.x * 2) / 2 });
    });
    const end = () => { this.drag = null; this.controls.enabled = true; canvas.style.cursor = 'grab'; };
    canvas.addEventListener('pointerup', end, true); canvas.addEventListener('pointercancel', end, true);
  }

  frame(time) {
    if (!this.active) return;
    const changed = this.controls.update();
    if (this.state?.animate && this.state?.showRays) {
      for (let i = 0; i < this.photons.length; i++) {
        const p = this.photons[i], distance = ((time / 3500 + i * .28) % 1) * (p.first + p.second);
        p.photon.visible = true;
        if (distance < p.first) p.photon.position.lerpVectors(p.source, p.hit, distance / p.first);
        else p.photon.position.lerpVectors(p.hit, p.finish, (distance - p.first) / Math.max(.001, p.second));
      }
    } else for (const { photon } of this.photons) photon.visible = false;
    if (this.dirty || changed || this.state?.animate) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
    this.raf = requestAnimationFrame(this.frame);
  }

  setActive(active) {
    if (this.active === active) return;
    this.active = active; cancelAnimationFrame(this.raf);
    if (active) { this.dirty = true; this.raf = requestAnimationFrame(this.frame); }
  }

  dispose() {
    this.setActive(false); this.resizeObserver.disconnect(); this.controls.dispose();
    disposeGroup(this.apparatus); disposeGroup(this.fixed); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
