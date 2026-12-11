import { traceRays } from './physics.js';
import { viewBounds, outgoingEnd, pointWithin } from './geometry.js';
const C = { incident: '#daf5a0', reflected: '#75e5cf', virtual: '#c2aff6', text: '#c1cdd0' };

export class RayDiagram {
  constructor(svg, onChange) {
    this.svg = svg; this.onChange = onChange; this.drag = null;
    svg.addEventListener('pointerdown', event => {
      const target = event.target.closest('[data-drag]');
      if (!target) return;
      this.drag = target.dataset.drag;
      svg.setPointerCapture(event.pointerId); event.preventDefault();
    });
    svg.addEventListener('pointermove', event => {
      if (!this.drag || !this.bounds) return;
      const rect = svg.getBoundingClientRect();
      const x = this.bounds.minX + (event.clientX - rect.left) / rect.width * (this.bounds.maxX - this.bounds.minX);
      const y = this.bounds.maxY - (event.clientY - rect.top) / rect.height * (this.bounds.maxY - this.bounds.minY);
      if (this.drag === 'tilt') this.onChange({ tilt: Math.round(Math.atan2(-x, y) * 180 / Math.PI) });
      else this.onChange({ [this.drag === 'object' ? 'distance' : 'screen']: Math.round(-x * 2) / 2 });
    });
    const end = () => { this.drag = null; };
    svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
    this.resize = new ResizeObserver(() => { if (this.state && !svg.hasAttribute('hidden')) this.update(this.state, this.result); });
    this.resize.observe(svg);
  }

  update(state, result) {
    this.state = state; this.result = result;
    const width = Math.max(300, this.svg.clientWidth), height = Math.max(280, this.svg.clientHeight);
    const b = this.bounds = viewBounds(state, result, width / height);
    const X = x => (x - b.minX) / (b.maxX - b.minX) * width;
    const Y = y => (b.maxY - y) / (b.maxY - b.minY) * height;
    const pixelHeight = pixels => pixels * (b.maxY - b.minY) / height;
    const line = (a, z, color, extra = '') => `<line x1="${X(a.x)}" y1="${Y(a.y)}" x2="${X(z.x)}" y2="${Y(z.y)}" stroke="${color}" ${extra}/>`;
    const text = (x, y, content, color = C.text, extra = '') => `<text x="${X(x)}" y="${Y(y)}" fill="${color}" font-size="12" font-family="Segoe UI, sans-serif" ${extra}>${content}</text>`;
    const arrow = (base, top, color, drag, virtual = false) => {
      const a = { x: X(base.x), y: Y(base.y) }, z = { x: X(top.x), y: Y(top.y) };
      const angle = Math.atan2(z.y - a.y, z.x - a.x), size = 8;
      const head = [0.48, -0.48].map(offset => `${z.x - size * Math.cos(angle + offset)},${z.y - size * Math.sin(angle + offset)}`);
      return `<g ${drag ? `data-drag="${drag}" class="draggable"` : ''}>${drag ? `<line x1="${a.x}" y1="${a.y}" x2="${z.x}" y2="${z.y}" stroke="transparent" stroke-width="28"/>` : ''}<line x1="${a.x}" y1="${a.y}" x2="${z.x}" y2="${z.y}" stroke="${color}" stroke-width="3.5" ${virtual ? 'stroke-dasharray="5 3"' : ''}/><path d="M${head[0]} L${z.x},${z.y} L${head[1]}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/></g>`;
    };
    const traced = traceRays(state, result);
    let markup = `<title id="diagram-title">${state.mirror} mirror: precision ray diagram</title><desc id="diagram-description">${state.hideAnswers ? 'Calculated image hidden for prediction.' : 'Solid lines are actual incident and reflected light. Dashed purple lines are virtual backward extensions.'} All dragging is also available through labeled controls.</desc><defs><pattern id="diagram-grid" width="${X(b.minX + 5)}" height="${Y(b.maxY - 5)}" patternUnits="userSpaceOnUse"><path d="M ${X(b.minX + 5)} 0 H 0 V ${Y(b.maxY - 5)}" fill="none" stroke="#28383c" stroke-width=".6"/></pattern><clipPath id="diagram-clip"><rect width="${width}" height="${height}"/></clipPath></defs><rect width="${width}" height="${height}" fill="url(#diagram-grid)"/><g clip-path="url(#diagram-clip)">`;
    markup += line({ x: b.minX, y: 0 }, { x: b.maxX, y: 0 }, '#71858a', 'stroke-width="1" stroke-dasharray="6 5"');
    const tickStep = width < 500 ? 20 : 10;
    for (let x = Math.ceil(b.minX / tickStep) * tickStep; x < b.maxX; x += tickStep) {
      markup += `<path d="M${X(x)} ${Y(0) - 4}v8" stroke="#7e9699"/>`;
      markup += `<text x="${X(x)}" y="${Y(0) + 23}" fill="#a3b5bb" font-size="11" text-anchor="middle">${state.grade === 'advanced' ? x : Math.abs(x)}</text>`;
    }
    markup += `<text x="${width - 18}" y="${Y(0) - 10}" fill="#91a9ab" font-size="11" text-anchor="end">cm</text>`;
    if (state.mirror !== 'plane') {
      for (const [x, label] of [[result.f, 'F'], [result.radius, 'C']]) {
        markup += `<circle cx="${X(x)}" cy="${Y(0)}" r="3" fill="#aac3b9"/>${text(x, pixelHeight(14), label, '#b9cdbd', 'text-anchor="middle" font-weight="600"')}`;
      }
    }
    if (state.showRays) for (const ray of traced.rays) {
      const opacity = ray.marginal ? .24 : .9;
      const end = outgoingEnd(ray, state, b);
      markup += line(ray.source, ray.hit, C.incident, `stroke-width="${ray.marginal ? 1 : 1.6}" opacity="${opacity}"`);
      markup += line(ray.hit, end, C.reflected, `stroke-width="${ray.marginal ? 1 : 1.6}" opacity="${opacity}"`);
      if (result.classification === 'virtual' && state.showExtensions && !state.hideAnswers) {
        markup += line(ray.hit, result.imageTop, C.virtual, `stroke-width="1.3" stroke-dasharray="5 5" opacity="${opacity * .85}"`);
      }
      if (!ray.marginal && state.animate) {
        const path = `M${X(ray.source.x)},${Y(ray.source.y)} L${X(ray.hit.x)},${Y(ray.hit.y)} L${X(end.x)},${Y(end.y)}`;
        markup += `<circle r="2.6" fill="#f3ffdf"><animateMotion dur="3s" repeatCount="indefinite" path="${path}"/></circle>`;
      }
    }
    if (state.showScreen) {
      const x = X(-state.screen), y = Y(7), screenHeight = Y(-7) - y;
      markup += `<g data-drag="screen" class="draggable"><rect x="${x - 12}" y="${y}" width="24" height="${screenHeight}" fill="transparent"/><rect x="${x - 4}" y="${y}" width="8" height="${screenHeight}" rx="3" fill="#b5cedc" fill-opacity=".17" stroke="#91aabb" stroke-width="1.3"/>${text(-state.screen, -7 - pixelHeight(22), 'Screen', '#b8ccd8', 'text-anchor="middle"')}</g>`;
    }
    const half = state.aperture / 2;
    if (state.mirror === 'plane') {
      const tangent = { x: -result.normal.y, y: result.normal.x };
      markup += line({ x: -result.normal.x * 9, y: -result.normal.y * 9 }, { x: result.normal.x * 9, y: result.normal.y * 9 }, '#c2b198', 'stroke-width="1" stroke-dasharray="4 4"');
      markup += line({ x: -tangent.x * half, y: -tangent.y * half }, { x: tangent.x * half, y: tangent.y * half }, C.reflected, 'stroke-width="5"');
      markup += `<circle class="rotation-handle" data-drag="tilt" cx="${X(tangent.x * half)}" cy="${Y(tangent.y * half)}" r="8" fill="#233b32" stroke="${C.incident}" stroke-width="2"/>`;
    } else {
      const sag = state.mirror === 'concave' ? -.75 : .75;
      markup += `<path d="M${X(sag)},${Y(half)} Q${X(-sag)},${Y(0)} ${X(sag)},${Y(-half)}" fill="none" stroke="#4f7875" stroke-width="8"/><path d="M${X(sag)},${Y(half)} Q${X(-sag)},${Y(0)} ${X(sag)},${Y(-half)}" fill="none" stroke="${C.reflected}" stroke-width="2"/>`;
    }
    markup += text(0, half + pixelHeight(20), 'Mirror', '#a5c9c5', 'text-anchor="middle"');
    markup += arrow({ x: -state.distance, y: 0 }, { x: -state.distance, y: state.height }, C.incident, 'object');
    markup += text(-state.distance, state.height + pixelHeight(18), 'Object', C.incident, 'text-anchor="middle" font-weight="600"');
    if (!state.hideAnswers && pointWithin(result.imageTop, b, 1) && pointWithin(result.imageBase, b, 1)) {
      const color = result.classification === 'virtual' ? C.virtual : C.reflected;
      markup += arrow(result.imageBase, result.imageTop, color, null, result.classification === 'virtual');
      markup += text(result.imageTop.x, result.imageTop.y + pixelHeight(result.m < 0 ? -24 : 24), result.classification === 'virtual' ? 'Virtual image' : width < 500 ? 'Image' : 'Image position', color, 'text-anchor="middle"');
    } else if (!state.hideAnswers) {
      markup += `<text x="${width / 2}" y="${height - 64}" text-anchor="middle" fill="${C.virtual}" font-size="12">${result.classification === 'afocal' ? 'Parallel reflected rays · image at infinity' : 'Calculated image lies beyond this view'}</text>`;
    }
    markup += '</g>';
    this.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    this.svg.innerHTML = markup;
  }

  fit() { if (this.state) this.update(this.state, this.result); }
  dispose() { this.resize.disconnect(); }
}
