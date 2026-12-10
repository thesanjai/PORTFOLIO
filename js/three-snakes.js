/**
 * Slytherin Serpents — 3D & Animated Sinuous SVG Placements
 * Palette: #0b3d2e (deep emerald), #1a5c3a (Slytherin green), #c0c0c0 (silver),
 *          #0a0d0b (obsidian), emerald glow (#2dd4bf / #10b981).
 *
 * Placements:
 * 1. Navbar logo coil (#snake-nav-coil / .snake-nav-coil) & section dividers (.snake-divider-svg / .snake-divider)
 * 2. Hero edge slithering serpent (#hero-snake-canvas 3D spline / #hero-snake-edge SVG)
 * 3. Photo & gallery frame coils (.snake-frame-wrap around #upahaar & #hall-of-diplomas)
 * 4. Scroll progress bar serpent (#snake-scroll-bar) + subtle cursor serpent shimmer
 * 5. Footer centerpiece 3D slytherin-serpent.glb + sinuous animated tail/aura (#footer-snake-canvas)
 *
 * Respects prefers-reduced-motion: reduce (static emerald/silver crests, no continuous motion)
 * and pauses offscreen WebGL canvases via IntersectionObserver.
 */

import * as THREE from 'three';
import {
  isReducedMotion,
  isMobileOrLowPower,
  getCappedPixelRatio,
  resolveCanvasElement,
  createSafeRenderer,
  loadNormalizedGLB,
  disposeRenderer,
  observeElementVisibility,
  createSoftGlowTexture,
} from './three-common.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const SLYTHERIN = {
  deepEmerald: '#0b3d2e',
  green: '#1a5c3a',
  emeraldGlow: '#10b981',
  silver: '#c0c0c0',
  obsidian: '#0a0d0b',
};

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

/* --------------------------------------------------------------------------
   1. Navbar Coil & Section Divider Serpents
   -------------------------------------------------------------------------- */
function buildNavAndDividerSnakes(reduced) {
  // 1a. Navbar logo coil (#snake-nav-coil or .snake-nav-coil)
  const navTargets = new Set([
    ...document.querySelectorAll('#snake-nav-coil, .snake-nav-coil'),
  ]);

  navTargets.forEach((host, idx) => {
    if (host.dataset.snakeMounted === '1') return;
    host.dataset.snakeMounted = '1';

    const svg = host.tagName.toLowerCase() === 'svg'
      ? host
      : createSvgEl('svg', {
          viewBox: '0 0 44 44',
          class: 'snake-nav-svg',
          'aria-hidden': 'true',
        });

    if (svg.childElementCount === 0) {
      const gradId = `slyNavGrad-${idx}`;
      const defs = createSvgEl('defs');
      const grad = createSvgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      grad.append(
        createSvgEl('stop', { offset: '0%', 'stop-color': SLYTHERIN.silver }),
        createSvgEl('stop', { offset: '50%', 'stop-color': SLYTHERIN.emeraldGlow }),
        createSvgEl('stop', { offset: '100%', 'stop-color': SLYTHERIN.deepEmerald })
      );
      defs.appendChild(grad);
      svg.appendChild(defs);

      const coilPath = createSvgEl('path', {
        d: 'M22 4 C33 4, 40 12, 39 22 C38 33, 29 40, 19 39 C9 38, 4 30, 6 20 C8 12, 14 8, 22 9',
        fill: 'none',
        stroke: `url(#${gradId})`,
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
        'stroke-dasharray': reduced ? 'none' : '84 18',
      });
      const innerScale = createSvgEl('path', {
        d: 'M22 4 C33 4, 40 12, 39 22 C38 33, 29 40, 19 39',
        fill: 'none',
        stroke: SLYTHERIN.silver,
        'stroke-width': '0.9',
        'stroke-dasharray': '2 5',
        opacity: '0.72',
      });
      const head = createSvgEl('path', {
        d: 'M20 7 L26 9 L21 12 Z',
        fill: SLYTHERIN.silver,
        stroke: SLYTHERIN.deepEmerald,
        'stroke-width': '0.8',
      });
      const eye = createSvgEl('circle', { cx: '23', cy: '9', r: '0.9', fill: '#34d399' });

      svg.append(coilPath, innerScale, head, eye);
      if (host !== svg) host.appendChild(svg);
    }
  });

  // 1b. Section divider serpents (.snake-divider-svg or .snake-divider)
  const dividers = Array.from(document.querySelectorAll('.snake-divider-svg, .snake-divider'));
  const animatedDividers = [];

  dividers.forEach((host, idx) => {
    if (host.dataset.snakeMounted === '1') return;
    host.dataset.snakeMounted = '1';

    const svg = host.tagName.toLowerCase() === 'svg'
      ? host
      : createSvgEl('svg', {
          viewBox: '0 0 360 32',
          class: 'snake-divider-svg-inner',
          preserveAspectRatio: 'xMidYMid meet',
          'aria-hidden': 'true',
        });

    if (svg.childElementCount === 0) {
      const gradId = `slyDivGrad-${idx}`;
      const defs = createSvgEl('defs');
      const grad = createSvgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
      grad.append(
        createSvgEl('stop', { offset: '0%', 'stop-color': SLYTHERIN.deepEmerald, 'stop-opacity': '0.15' }),
        createSvgEl('stop', { offset: '25%', 'stop-color': SLYTHERIN.green }),
        createSvgEl('stop', { offset: '50%', 'stop-color': SLYTHERIN.silver }),
        createSvgEl('stop', { offset: '75%', 'stop-color': SLYTHERIN.emeraldGlow }),
        createSvgEl('stop', { offset: '100%', 'stop-color': SLYTHERIN.deepEmerald, 'stop-opacity': '0.15' })
      );
      defs.appendChild(grad);
      svg.appendChild(defs);

      const waveBody = createSvgEl('path', {
        d: 'M12 16 Q42 5, 72 16 T132 16 T192 16 T252 16 T312 16 Q332 22, 344 16',
        fill: 'none',
        stroke: `url(#${gradId})`,
        'stroke-width': '2.6',
        'stroke-linecap': 'round',
      });
      const silverThread = createSvgEl('path', {
        d: 'M24 16 Q48 25, 72 16 T132 16 T192 16 T252 16 T312 16',
        fill: 'none',
        stroke: SLYTHERIN.silver,
        'stroke-width': '1',
        'stroke-dasharray': '4 8',
        opacity: '0.68',
      });
      const centerCrest = createSvgEl('polygon', {
        points: '180,9 187,16 180,23 173,16',
        fill: SLYTHERIN.deepEmerald,
        stroke: SLYTHERIN.silver,
        'stroke-width': '1.2',
      });
      const headRight = createSvgEl('path', {
        d: 'M340 13 L351 16 L340 19 L342 16 Z',
        fill: SLYTHERIN.silver,
      });

      svg.append(waveBody, silverThread, centerCrest, headRight);
      if (host !== svg) host.appendChild(svg);
      animatedDividers.push({ silverThread, phase: idx * 0.9 });
    }
  });

  return animatedDividers;
}

/* --------------------------------------------------------------------------
   2. Hero Edge Slithering Serpent (#hero-snake-canvas / #hero-snake-edge)
   -------------------------------------------------------------------------- */
function initHeroEdgeSerpent(reduced) {
  const canvasEl = document.getElementById('hero-snake-canvas');
  const edgeEl = document.getElementById('hero-snake-edge');

  if (!canvasEl && !edgeEl) {
    return { destroy: () => {} };
  }

  // If #hero-snake-canvas exists (or #hero-snake-edge contains no canvas and we prefer WebGL when canvas ID is present)
  const canvas = canvasEl ? resolveCanvasElement(canvasEl, 'hero-snake-canvas') : null;
  const renderer = canvas ? createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.1 }) : null;

  if (renderer && canvas) {
    const scene = new THREE.Scene();
    const getSize = () => {
      const rect = canvas.getBoundingClientRect();
      return {
        width: Math.max(240, Math.round(rect.width) || window.innerWidth || 900),
        height: Math.max(64, Math.round(rect.height) || 120),
      };
    };
    const size = getSize();
    const camera = new THREE.PerspectiveCamera(34, size.width / size.height, 0.1, 40);
    camera.position.set(0, 0.4, 8.2);
    camera.lookAt(0, 0, 0);
    renderer.setSize(size.width, size.height, false);

    scene.add(new THREE.AmbientLight(0x88d4b8, 0.7));
    const keyLight = new THREE.DirectionalLight(0xd1fae5, 1.5);
    keyLight.position.set(3, 5, 6);
    scene.add(keyLight);

    const silverLight = new THREE.DirectionalLight(0xc0c0c0, 1.1);
    silverLight.position.set(-4, -2, 4);
    scene.add(silverLight);

    // Build articulated spline serpent segments + sculpted head
    const segCount = isMobileOrLowPower() ? 24 : 36;
    const bodyGroup = new THREE.Group();
    scene.add(bodyGroup);

    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x0b3d2e,
      roughness: 0.3,
      metalness: 0.55,
      emissive: 0x05241a,
      emissiveIntensity: 0.5,
    });
    const silverBellyMat = new THREE.MeshStandardMaterial({
      color: 0xc0c0c0,
      roughness: 0.25,
      metalness: 0.8,
    });

    const segments = [];
    for (let i = 0; i < segCount; i += 1) {
      const frac = i / (segCount - 1);
      const radius = 0.03 + Math.sin(Math.min(1, frac * 1.12) * Math.PI * 0.85) * 0.145;
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 12, 10),
        i % 4 === 0 ? silverBellyMat : scaleMat
      );
      seg.scale.set(1.15, 0.86, 1.0);
      bodyGroup.add(seg);
      segments.push(seg);
    }

    // Sculpted Serpent Head at index 0
    const headGroup = new THREE.Group();
    const headMesh = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.46, 8), scaleMat);
    headMesh.rotation.z = -Math.PI / 2;
    headMesh.scale.set(0.75, 1, 1.25);
    headGroup.add(headMesh);

    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    for (const ey of [-0.075, 0.075]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
      eye.position.set(0.08, 0.07, ey);
      headGroup.add(eye);
    }
    bodyGroup.add(headGroup);

    const updatePose = (timeSec) => {
      const span = Math.min(8.6, 5.2 + camera.aspect * 0.65);
      const cycle = (timeSec * 0.36) % (span * 2);
      const headX = cycle <= span ? -span / 2 + cycle : span / 2 - (cycle - span);
      const dir = cycle <= span ? 1 : -1;

      for (let i = 0; i < segCount; i += 1) {
        const lag = i * 0.22;
        const px = headX - dir * lag;
        const py = Math.sin(px * 1.45 + timeSec * 2.4) * 0.24;
        const pz = Math.cos(px * 1.1 + timeSec * 1.8) * 0.22;
        segments[i].position.set(px, py, pz);
      }

      const p0 = segments[0].position;
      const p1 = segments[1].position;
      headGroup.position.copy(p0);
      headGroup.rotation.y = dir > 0 ? 0 : Math.PI;
      headGroup.rotation.z = Math.atan2(p0.y - p1.y, Math.abs(p0.x - p1.x) + 0.001) * dir;
    };

    updatePose(1.2);
    renderer.render(scene, camera);

    if (reduced) {
      return {
        destroy: () => disposeRenderer(renderer, scene, { loseContext: true }),
      };
    }

    let disposed = false;
    let isVisible = true;
    let rafId = null;

    const onResize = () => {
      if (disposed) return;
      const s = getSize();
      camera.aspect = s.width / s.height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getCappedPixelRatio());
      renderer.setSize(s.width, s.height, false);
    };
    window.addEventListener('resize', onResize);

    const tick = (now) => {
      if (disposed || !isVisible) {
        rafId = null;
        return;
      }
      updatePose(now * 0.001);
      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    const stopVis = observeElementVisibility(canvas, (visible) => {
      isVisible = visible;
      if (visible && !disposed && rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      } else if (!visible && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    });

    rafId = window.requestAnimationFrame(tick);

    return {
      destroy: () => {
        if (disposed) return;
        disposed = true;
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        stopVis();
        window.removeEventListener('resize', onResize);
        disposeRenderer(renderer, scene, { loseContext: true });
      },
    };
  }

  // Fallback SVG edge serpent inside #hero-snake-edge if no canvas
  if (edgeEl && edgeEl.dataset.snakeMounted !== '1') {
    edgeEl.dataset.snakeMounted = '1';
    const svg = createSvgEl('svg', {
      viewBox: '0 0 1200 36',
      preserveAspectRatio: 'none',
      class: 'hero-snake-svg',
      'aria-hidden': 'true',
    });
    const path = createSvgEl('path', {
      d: 'M0 18 Q75 4, 150 18 T300 18 T450 18 T600 18 T750 18 T900 18 T1050 18 T1200 18',
      fill: 'none',
      stroke: SLYTHERIN.emeraldGlow,
      'stroke-width': '2.4',
      'stroke-dasharray': reduced ? 'none' : '16 10',
    });
    svg.appendChild(path);
    edgeEl.appendChild(svg);
  }

  return { destroy: () => {} };
}

/* --------------------------------------------------------------------------
   3. Photo & Gallery Frame Coils (.snake-frame-wrap)
   -------------------------------------------------------------------------- */
function decorateSnakeFrames(reduced) {
  const frames = document.querySelectorAll('.snake-frame-wrap');
  frames.forEach((wrap, idx) => {
    if (wrap.dataset.snakeCoiled === '1') return;
    wrap.dataset.snakeCoiled = '1';

    const svg = createSvgEl('svg', {
      viewBox: '0 0 400 300',
      preserveAspectRatio: 'none',
      class: 'snake-frame-coil-svg',
      'aria-hidden': 'true',
    });
    Object.assign(svg.style, {
      position: 'absolute',
      inset: '-6px',
      width: 'calc(100% + 12px)',
      height: 'calc(100% + 12px)',
      pointerEvents: 'none',
      zIndex: '4',
      overflow: 'visible',
    });

    const gradId = `frameSnakeGrad-${idx}-${Math.floor(Math.random() * 10000)}`;
    const defs = createSvgEl('defs');
    const grad = createSvgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    grad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': SLYTHERIN.silver }),
      createSvgEl('stop', { offset: '45%', 'stop-color': SLYTHERIN.emeraldGlow }),
      createSvgEl('stop', { offset: '100%', 'stop-color': SLYTHERIN.deepEmerald })
    );
    defs.appendChild(grad);
    svg.appendChild(defs);

    const coilTopLeft = createSvgEl('path', {
      d: 'M14 96 C2 64, 8 24, 24 12 C42 2, 88 8, 134 5 C172 3, 206 10, 232 4',
      fill: 'none',
      stroke: `url(#${gradId})`,
      'stroke-width': '3.4',
      'stroke-linecap': 'round',
      'stroke-dasharray': reduced ? 'none' : '180 28',
      class: 'snake-coil-path',
    });

    const coilBottomRight = createSvgEl('path', {
      d: 'M386 204 C398 236, 392 276, 376 288 C358 298, 312 292, 266 295 C228 297, 194 290, 168 296',
      fill: 'none',
      stroke: `url(#${gradId})`,
      'stroke-width': '3.4',
      'stroke-linecap': 'round',
      'stroke-dasharray': reduced ? 'none' : '180 28',
      class: 'snake-coil-path',
    });

    const headTop = createSvgEl('polygon', {
      points: '228,1 242,4 229,9',
      fill: SLYTHERIN.silver,
    });
    const headBottom = createSvgEl('polygon', {
      points: '172,299 158,296 171,291',
      fill: SLYTHERIN.silver,
    });

    svg.append(coilTopLeft, coilBottomRight, headTop, headBottom);

    const computedPos = window.getComputedStyle(wrap).position;
    if (computedPos === 'static') {
      wrap.style.position = 'relative';
    }
    wrap.appendChild(svg);
  });
}

/* --------------------------------------------------------------------------
   4. Scroll Progress Bar Snake (#snake-scroll-bar) + Cursor Serpent Shimmer
   -------------------------------------------------------------------------- */
function initScrollSnakeAndShimmer(reduced) {
  const scrollBar = document.getElementById('snake-scroll-bar');
  let scrollSvg = null;
  let scrollBody = null;
  let scrollHead = null;

  if (scrollBar && scrollBar.dataset.snakeMounted !== '1') {
    scrollBar.dataset.snakeMounted = '1';
    scrollSvg = createSvgEl('svg', {
      viewBox: '0 0 1000 18',
      preserveAspectRatio: 'none',
      class: 'snake-scroll-svg',
      'aria-hidden': 'true',
    });
    Object.assign(scrollSvg.style, {
      width: '100%',
      height: '100%',
      display: 'block',
      overflow: 'visible',
    });

    const grad = createSvgEl('linearGradient', { id: 'snakeScrollGrad', x1: '0%', y1: '0%', x2: '100%', y2: '0%' });
    grad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': SLYTHERIN.deepEmerald }),
      createSvgEl('stop', { offset: '60%', 'stop-color': SLYTHERIN.emeraldGlow }),
      createSvgEl('stop', { offset: '100%', 'stop-color': SLYTHERIN.silver })
    );
    const defs = createSvgEl('defs');
    defs.appendChild(grad);
    scrollSvg.appendChild(defs);

    scrollBody = createSvgEl('path', {
      d: 'M0 9 L10 9',
      fill: 'none',
      stroke: 'url(#snakeScrollGrad)',
      'stroke-width': '3.4',
      'stroke-linecap': 'round',
    });
    scrollHead = createSvgEl('polygon', {
      points: '0,5 12,9 0,13',
      fill: SLYTHERIN.silver,
      stroke: SLYTHERIN.deepEmerald,
      'stroke-width': '1',
    });
    scrollSvg.append(scrollBody, scrollHead);
    scrollBar.appendChild(scrollSvg);
  }

  const updateScrollSnake = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const pct = Math.max(0, Math.min(1, (window.scrollY || 0) / maxScroll));

    if (scrollBar) {
      scrollBar.style.setProperty('--scroll-progress', `${(pct * 100).toFixed(2)}%`);
    }

    if (scrollBody && scrollHead) {
      const tipX = Math.max(12, pct * 988);
      const steps = Math.max(4, Math.floor(tipX / 36));
      let d = 'M0 9';
      const phase = reduced ? 0 : (window.scrollY || 0) * 0.04;
      for (let i = 1; i <= steps; i += 1) {
        const x = (i / steps) * tipX;
        const y = 9 + Math.sin(i * 1.35 + phase) * 4.2;
        d += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      const headY = 9 + Math.sin(steps * 1.35 + phase) * 4.2;
      scrollBody.setAttribute('d', d);
      scrollHead.setAttribute(
        'points',
        `${(tipX - 2).toFixed(1)},${(headY - 4).toFixed(1)} ${(tipX + 11).toFixed(1)},${headY.toFixed(1)} ${(tipX - 2).toFixed(1)},${(headY + 4).toFixed(1)}`
      );
    }
  };

  updateScrollSnake();
  window.addEventListener('scroll', updateScrollSnake, { passive: true });
  window.addEventListener('resize', updateScrollSnake, { passive: true });

  // Subtle Cursor Serpent Shimmer (desktop non-touch & motion-enabled only)
  let shimmerEl = null;
  let onPointerMove = null;
  let shimmerHideTimer = null;
  const isTouch =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(hover: none), (pointer: coarse)').matches;

  if (!reduced && !isTouch) {
    shimmerEl = document.createElement('div');
    shimmerEl.id = 'snake-cursor-shimmer';
    shimmerEl.setAttribute('aria-hidden', 'true');
    Object.assign(shimmerEl.style, {
      position: 'fixed',
      left: '0px',
      top: '0px',
      width: '28px',
      height: '28px',
      borderRadius: '50%',
      pointerEvents: 'none',
      zIndex: '79',
      opacity: '0',
      background:
        'radial-gradient(circle, rgba(16,185,129,0.28) 0%, rgba(192,192,192,0.12) 48%, rgba(11,61,46,0) 75%)',
      transform: 'translate3d(-100px, -100px, 0) translate(-50%, -50%)',
      transition: 'opacity 220ms ease',
    });
    document.body.appendChild(shimmerEl);

    onPointerMove = (e) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      shimmerEl.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0) translate(-50%, -50%)`;
      shimmerEl.style.opacity = '1';
      if (shimmerHideTimer !== null) window.clearTimeout(shimmerHideTimer);
      shimmerHideTimer = window.setTimeout(() => {
        if (shimmerEl) shimmerEl.style.opacity = '0';
      }, 900);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
  }

  return () => {
    window.removeEventListener('scroll', updateScrollSnake);
    window.removeEventListener('resize', updateScrollSnake);
    if (onPointerMove) window.removeEventListener('pointermove', onPointerMove);
    if (shimmerHideTimer !== null) window.clearTimeout(shimmerHideTimer);
    if (shimmerEl && shimmerEl.parentNode) shimmerEl.parentNode.removeChild(shimmerEl);
  };
}

/* --------------------------------------------------------------------------
   5. Footer 3D Slytherin Serpent Centerpiece (#footer-snake-canvas)
   -------------------------------------------------------------------------- */
function initFooterSerpent3D(reduced) {
  const stageEl = document.getElementById('footer-snake-stage');
  const canvas = resolveCanvasElement('footer-snake-canvas', 'footer-snake-canvas');
  if (!canvas) return { destroy: () => {} };

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.15 });
  if (!renderer) return { destroy: () => {} };

  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();

  const getSize = () => {
    const rect = (stageEl || canvas).getBoundingClientRect();
    return {
      width: Math.max(220, Math.round(rect.width) || 340),
      height: Math.max(200, Math.round(rect.height) || 260),
    };
  };
  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(38, initSize.width / initSize.height, 0.1, 40);
  camera.position.set(0.15, 0.55, 4.35);
  camera.lookAt(0, 0.05, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  // Slytherin emerald & silver dramatic lighting
  scene.add(new THREE.HemisphereLight(0xc0c0c0, 0x061b14, 0.9));

  const emeraldKey = new THREE.DirectionalLight(0x34d399, 1.55);
  emeraldKey.position.set(2.5, 3.8, 3.5);
  scene.add(emeraldKey);

  const silverRim = new THREE.DirectionalLight(0xe2e8f0, 1.25);
  silverRim.position.set(-3.4, 2.2, -2.2);
  scene.add(silverRim);

  const auraLight = new THREE.PointLight(0x10b981, 2.2, 7, 1.5);
  auraLight.position.set(0, -0.4, 1.4);
  scene.add(auraLight);

  const centerPivot = new THREE.Group();
  scene.add(centerPivot);

  // Sinuous 3D emerald-and-silver aura coil winding around the pedestal
  const auraPoints = [];
  const turns = 2.4;
  for (let i = 0; i <= 48; i += 1) {
    const t = i / 48;
    const angle = t * Math.PI * 2 * turns;
    const r = 1.25 - t * 0.18;
    const y = -1.05 + t * 1.45 + Math.sin(t * Math.PI * 4) * 0.08;
    auraPoints.push(new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r));
  }
  const auraCurve = new THREE.CatmullRomCurve3(auraPoints);
  const auraTube = new THREE.Mesh(
    new THREE.TubeGeometry(auraCurve, 72, 0.032, 8, false),
    new THREE.MeshStandardMaterial({
      color: 0x1a5c3a,
      emissive: 0x0b3d2e,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.75,
      transparent: true,
      opacity: 0.85,
    })
  );
  centerPivot.add(auraTube);

  // Floating emerald & silver aura motes
  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const moteCount = isMobile ? 22 : 48;
  const motePos = new Float32Array(moteCount * 3);
  const moteMeta = [];
  for (let i = 0; i < moteCount; i += 1) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 0.85 + Math.random() * 0.95;
    motePos[i * 3] = Math.cos(ang) * rad;
    motePos[i * 3 + 1] = -1.1 + Math.random() * 2.4;
    motePos[i * 3 + 2] = Math.sin(ang) * rad;
    moteMeta.push({ ang, rad, speed: 0.35 + Math.random() * 0.55 });
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0x34d399,
      size: 0.11,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  centerPivot.add(motes);

  let disposed = false;
  let serpentModel = null;
  let headNode = null;
  let tongueNode = null;

  loadNormalizedGLB('assets/models/slytherin-serpent.glb', 2.85)
    .then((model) => {
      if (disposed) return;
      serpentModel = model;
      model.traverse((node) => {
        const name = (node.name || '').toLowerCase();
        if (name.includes('head')) headNode = node;
        if (name.includes('tongue')) tongueNode = node;
      });
      centerPivot.add(model);
      renderer.render(scene, camera);
    })
    .catch((err) => {
      console.warn('Could not load slytherin-serpent.glb:', err);
    });

  renderer.render(scene, camera);

  if (reduced) {
    return {
      destroy: () => {
        glowTex.dispose();
        disposeRenderer(renderer, scene, { loseContext: true });
      },
    };
  }

  let isVisible = true;
  let rafId = null;

  const onResize = () => {
    if (disposed) return;
    const s = getSize();
    camera.aspect = s.width / s.height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(s.width, s.height, false);
  };
  window.addEventListener('resize', onResize);

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }
    const t = now * 0.001;

    centerPivot.rotation.y = Math.sin(t * 0.45) * 0.35;
    auraTube.rotation.y = t * 0.42;
    auraLight.intensity = 2.0 + Math.sin(t * 2.4) * 0.45;

    if (serpentModel) {
      serpentModel.position.y = Math.sin(t * 1.4) * 0.05;
      if (headNode) {
        headNode.rotation.z = Math.sin(t * 1.7) * 0.06;
      }
      if (tongueNode) {
        const flick = Math.max(0, Math.sin(t * 3.1));
        tongueNode.scale.z = 1 + Math.pow(flick, 6) * 0.35;
      }
    }

    for (let i = 0; i < moteCount; i += 1) {
      const m = moteMeta[i];
      const a = m.ang + t * m.speed * 0.35;
      motePos[i * 3] = Math.cos(a) * m.rad;
      motePos[i * 3 + 2] = Math.sin(a) * m.rad;
      motePos[i * 3 + 1] += 0.004 * m.speed;
      if (motePos[i * 3 + 1] > 1.35) motePos[i * 3 + 1] = -1.15;
    }
    moteGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const stopVis = observeElementVisibility(stageEl || canvas, (visible) => {
    isVisible = visible;
    if (visible && !disposed && rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    } else if (!visible && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  rafId = window.requestAnimationFrame(tick);

  return {
    destroy: () => {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      stopVis();
      window.removeEventListener('resize', onResize);
      glowTex.dispose();
      disposeRenderer(renderer, scene, { loseContext: true });
    },
  };
}

/**
 * Decorate .mirror-serpents-svg on the Hero Enchanted Mirror if empty, or animate existing paths.
 */
function decorateMirrorSerpents(reduced) {
  const mirrorSvgs = document.querySelectorAll('.mirror-serpents-svg');
  mirrorSvgs.forEach((svg, idx) => {
    if (svg.dataset.snakeMounted === '1') return;
    svg.dataset.snakeMounted = '1';
    if (svg.childElementCount > 0) return;

    const gradId = `mirrorDarkGrad-${idx}`;
    const defs = createSvgEl('defs');
    const grad = createSvgEl('linearGradient', { id: gradId, x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
    grad.append(
      createSvgEl('stop', { offset: '0%', 'stop-color': '#090e0c' }),
      createSvgEl('stop', { offset: '45%', 'stop-color': SLYTHERIN.deepEmerald }),
      createSvgEl('stop', { offset: '80%', 'stop-color': SLYTHERIN.green }),
      createSvgEl('stop', { offset: '100%', 'stop-color': SLYTHERIN.silver })
    );
    defs.appendChild(grad);
    svg.appendChild(defs);

    const leftSerpent = createSvgEl('path', {
      d: 'M18 390 C2 320, 26 260, 14 195 C4 132, 34 74, 86 38 C122 14, 158 14, 178 26',
      fill: 'none',
      stroke: `url(#${gradId})`,
      'stroke-width': '7.5',
      'stroke-linecap': 'round',
      class: 'mirror-snake-path',
    });
    const leftSilverHighlight = createSvgEl('path', {
      d: 'M18 390 C2 320, 26 260, 14 195 C4 132, 34 74, 86 38 C122 14, 158 14, 178 26',
      fill: 'none',
      stroke: SLYTHERIN.silver,
      'stroke-width': '1.6',
      'stroke-dasharray': reduced ? 'none' : '8 12',
      opacity: '0.72',
      class: 'snake-coil-path',
    });

    const rightSerpent = createSvgEl('path', {
      d: 'M282 390 C298 320, 274 260, 286 195 C296 132, 266 74, 214 38 C178 14, 142 14, 122 26',
      fill: 'none',
      stroke: `url(#${gradId})`,
      'stroke-width': '7.5',
      'stroke-linecap': 'round',
      class: 'mirror-snake-path',
    });
    const rightSilverHighlight = createSvgEl('path', {
      d: 'M282 390 C298 320, 274 260, 286 195 C296 132, 266 74, 214 38 C178 14, 142 14, 122 26',
      fill: 'none',
      stroke: SLYTHERIN.silver,
      'stroke-width': '1.6',
      'stroke-dasharray': reduced ? 'none' : '8 12',
      opacity: '0.72',
      class: 'snake-coil-path',
    });

    const leftHead = createSvgEl('polygon', {
      points: '174,18 192,28 172,34',
      fill: '#090e0c',
      stroke: SLYTHERIN.silver,
      'stroke-width': '1.2',
    });
    const rightHead = createSvgEl('polygon', {
      points: '126,18 108,28 128,34',
      fill: '#090e0c',
      stroke: SLYTHERIN.silver,
      'stroke-width': '1.2',
    });

    svg.append(
      leftSerpent,
      leftSilverHighlight,
      rightSerpent,
      rightSilverHighlight,
      leftHead,
      rightHead
    );
  });
}

/**
 * Initialize all 5 Slytherin snake placements across the portfolio.
 * @returns {{ refreshFrames: () => void, destroy: () => void }}
 */
export function initSlytherinSnakes() {
  const reduced = isReducedMotion();

  const dividerPaths = buildNavAndDividerSnakes(reduced);
  const heroSerpent = initHeroEdgeSerpent(reduced);
  decorateSnakeFrames(reduced);
  decorateMirrorSerpents(reduced);
  const cleanupScrollAndShimmer = initScrollSnakeAndShimmer(reduced);
  const footerSerpent = initFooterSerpent3D(reduced);

  // Watch dynamic grids (e.g. #diploma-grid rendered async by sections.js) so new frames get coiled
  const diplomaGrid = document.getElementById('diploma-grid');
  let gridObserver = null;
  if (diplomaGrid && 'MutationObserver' in window) {
    gridObserver = new MutationObserver(() => decorateSnakeFrames(reduced));
    gridObserver.observe(diplomaGrid, { childList: true, subtree: true });
  }

  // Subtle ambient animation for SVG coil dash offsets when motion is allowed
  let svgRafId = null;
  let disposed = false;

  if (!reduced) {
    const animateSvgs = (now) => {
      if (disposed) return;
      if (!document.hidden) {
        const t = now * 0.028;
        for (const item of dividerPaths) {
          item.silverThread.setAttribute('stroke-dashoffset', String(-(t + item.phase * 12) % 120));
        }
        const coilPaths = document.querySelectorAll('.snake-coil-path');
        for (const cp of coilPaths) {
          cp.setAttribute('stroke-dashoffset', String(-(t * 0.65) % 208));
        }
      }
      svgRafId = window.requestAnimationFrame(animateSvgs);
    };
    svgRafId = window.requestAnimationFrame(animateSvgs);
  }

  const refreshFrames = () => decorateSnakeFrames(reduced);

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    if (svgRafId !== null) window.cancelAnimationFrame(svgRafId);
    if (gridObserver) gridObserver.disconnect();
    cleanupScrollAndShimmer();
    heroSerpent.destroy();
    footerSerpent.destroy();
    window.removeEventListener('pagehide', destroy);
  };

  window.addEventListener('pagehide', destroy, { once: true });

  return { refreshFrames, destroy };
}

/* --------------------------------------------------------------------------
   6. Interactive 3D Hanging Knotted Rope Theme Switch (#theme-rope-canvas)
   -------------------------------------------------------------------------- */
/**
 * Mount a 3D braided hanging rope with a sculpted knot at the bottom end inside
 * #theme-rope-canvas (#theme-rope-stage). Pulling downward, clicking, or pressing
 * Enter/Space triggers spring-rebound physics and invokes onToggleTheme().
 * @param {{ onToggleTheme?: () => void }} [options]
 * @returns {{ triggerPull: () => void, destroy: () => void }}
 */
export function initThemeRope3D({ onToggleTheme } = {}) {
  const stageEl = document.getElementById('theme-rope-stage');
  const canvas = resolveCanvasElement('theme-rope-canvas', 'theme-rope-canvas');
  const reduced = isReducedMotion();

  if (!canvas) {
    return { triggerPull: () => {}, destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.15 });
  if (!renderer) {
    const fallbackTrigger = () => {
      if (typeof onToggleTheme === 'function') onToggleTheme();
    };
    if (stageEl) {
      stageEl.addEventListener('click', fallbackTrigger);
    }
    return {
      triggerPull: fallbackTrigger,
      destroy: () => {
        if (stageEl) stageEl.removeEventListener('click', fallbackTrigger);
      },
    };
  }

  const scene = new THREE.Scene();
  const getSize = () => {
    const rect = (stageEl || canvas).getBoundingClientRect();
    return {
      width: Math.max(72, Math.round(rect.width) || 92),
      height: Math.max(130, Math.round(rect.height) || 210),
    };
  };
  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(34, initSize.width / initSize.height, 0.1, 20);
  camera.position.set(0, 0.05, 5.1);
  camera.lookAt(0, -0.1, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  scene.add(new THREE.HemisphereLight(0xffe9bd, 0x101c16, 1.05));
  const ropeKey = new THREE.DirectionalLight(0xffdfb0, 1.55);
  ropeKey.position.set(2.2, 3.2, 3.4);
  scene.add(ropeKey);

  const ropeRim = new THREE.DirectionalLight(0x34d399, 0.75);
  ropeRim.position.set(-2.5, 0.4, 2.0);
  scene.add(ropeRim);

  // Anchor pivot at top edge of the stage
  const anchorY = 1.48;
  const ropePivot = new THREE.Group();
  ropePivot.position.set(0, anchorY, 0);
  scene.add(ropePivot);

  const hempLightMat = new THREE.MeshStandardMaterial({
    color: 0xc29b59,
    roughness: 0.82,
    metalness: 0.08,
  });
  const hempDarkMat = new THREE.MeshStandardMaterial({
    color: 0x8b6735,
    roughness: 0.85,
    metalness: 0.06,
  });
  const goldThreadMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.34,
    metalness: 0.75,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.28,
    metalness: 0.88,
  });

  // Top brass eyelet collar
  const topRing = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 10, 20), brassMat);
  topRing.position.y = -0.02;
  ropePivot.add(topRing);

  // Braided 3-strand helical rope shaft (from y = 0 down to y = -2.02)
  const shaftGroup = new THREE.Group();
  ropePivot.add(shaftGroup);

  const ropeLength = 2.02;
  const strandMats = [hempLightMat, hempDarkMat, goldThreadMat];
  for (let s = 0; s < 3; s += 1) {
    const pts = [];
    const phase = (s / 3) * Math.PI * 2;
    const steps = 34;
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      const angle = f * Math.PI * 2 * 6.5 + phase;
      const r = s === 2 ? 0.026 : 0.036;
      pts.push(new THREE.Vector3(Math.cos(angle) * r, -f * ropeLength, Math.sin(angle) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 44, s === 2 ? 0.022 : 0.032, 7, false),
      strandMats[s]
    );
    shaftGroup.add(tube);
  }

  // Sculpted Overhand / Monkey's-Fist Knot at bottom end
  const knotGroup = new THREE.Group();
  knotGroup.position.set(0, -ropeLength, 0);
  ropePivot.add(knotGroup);

  const brassCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.068, 0.09, 14),
    brassMat
  );
  brassCollar.position.y = 0.07;
  knotGroup.add(brassCollar);

  const knotCore = new THREE.Mesh(
    new THREE.TorusKnotGeometry(0.145, 0.05, 56, 10, 2, 3),
    hempLightMat
  );
  knotCore.position.y = -0.09;
  knotGroup.add(knotCore);

  const knotWrap = new THREE.Mesh(
    new THREE.TorusGeometry(0.14, 0.042, 10, 22),
    hempDarkMat
  );
  knotWrap.rotation.x = Math.PI / 2;
  knotWrap.position.y = -0.09;
  knotGroup.add(knotWrap);

  // Frayed tassel tail below knot
  const tassel = new THREE.Mesh(
    new THREE.ConeGeometry(0.085, 0.24, 12),
    hempDarkMat
  );
  tassel.position.y = -0.3;
  knotGroup.add(tassel);

  // Subtle theme aura glow on the knot (golden in Nox, emerald/silver in Lumos)
  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const knotGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd86b,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  knotGlow.scale.set(0.75, 0.75, 1);
  knotGlow.position.set(0, -0.1, 0.12);
  knotGroup.add(knotGlow);

  const syncThemeGlow = () => {
    const isLumos = document.documentElement.getAttribute('data-theme') === 'lumos';
    knotGlow.material.color.setHex(isLumos ? 0x10b981 : 0xffd86b);
    knotGlow.material.opacity = isLumos ? 0.32 : 0.48;
  };
  syncThemeGlow();

  const themeObserver = new MutationObserver(syncThemeGlow);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  // Pull & Spring Rebound Physics
  let isDragging = false;
  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let stretch = 0;
  let stretchVel = 0;
  let swayAngle = 0;
  let swayVel = 0;
  let pullTriggeredDuringDrag = false;
  let lastPointerActionAt = 0;
  let disposed = false;

  const fireThemeToggle = () => {
    if (typeof onToggleTheme === 'function') {
      onToggleTheme();
    }
  };

  const triggerPull = () => {
    if (disposed) return;
    stretch = Math.max(stretch, 0.24);
    stretchVel = -1.6;
    swayVel += 0.55;
    fireThemeToggle();
  };

  const hostEl = stageEl || canvas;
  if (stageEl && !stageEl.hasAttribute('tabindex')) {
    stageEl.setAttribute('tabindex', '0');
  }

  const onPointerDown = (e) => {
    if (disposed) return;
    isDragging = true;
    activePointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    pullTriggeredDuringDrag = false;
    if (hostEl.setPointerCapture) {
      try {
        hostEl.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
    }
  };

  const onPointerMove = (e) => {
    if (!isDragging || e.pointerId !== activePointerId) return;
    const dy = Math.max(0, e.clientY - dragStartY);
    const dx = e.clientX - dragStartX;
    stretch = Math.min(0.42, dy / 130);
    swayAngle = Math.max(-0.22, Math.min(0.22, dx * 0.0022));
    if (dy >= 22 && !pullTriggeredDuringDrag) {
      pullTriggeredDuringDrag = true;
      lastPointerActionAt = performance.now();
      fireThemeToggle();
    }
  };

  const onPointerEnd = (e) => {
    if (!isDragging || e.pointerId !== activePointerId) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    isDragging = false;
    activePointerId = null;

    if (!pullTriggeredDuringDrag && Math.hypot(dx, dy) < 12) {
      lastPointerActionAt = performance.now();
      triggerPull();
    } else {
      lastPointerActionAt = performance.now();
      stretchVel = -2.1;
      swayVel -= swayAngle * 3.2;
    }
  };

  const onClick = () => {
    if (performance.now() - lastPointerActionAt < 450) return;
    triggerPull();
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      triggerPull();
    }
  };

  hostEl.addEventListener('pointerdown', onPointerDown);
  hostEl.addEventListener('pointermove', onPointerMove);
  hostEl.addEventListener('pointerup', onPointerEnd);
  hostEl.addEventListener('pointercancel', onPointerEnd);
  hostEl.addEventListener('click', onClick);
  hostEl.addEventListener('keydown', onKeyDown);

  const onResize = () => {
    if (disposed) return;
    const s = getSize();
    camera.aspect = s.width / s.height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(s.width, s.height, false);
  };
  window.addEventListener('resize', onResize);

  renderer.render(scene, camera);

  if (reduced) {
    const destroyReduced = () => {
      if (disposed) return;
      disposed = true;
      themeObserver.disconnect();
      hostEl.removeEventListener('pointerdown', onPointerDown);
      hostEl.removeEventListener('pointermove', onPointerMove);
      hostEl.removeEventListener('pointerup', onPointerEnd);
      hostEl.removeEventListener('pointercancel', onPointerEnd);
      hostEl.removeEventListener('click', onClick);
      hostEl.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pagehide', destroyReduced);
      glowTex.dispose();
      disposeRenderer(renderer, scene, { loseContext: true });
    };
    window.addEventListener('pagehide', destroyReduced, { once: true });
    return { triggerPull, destroy: destroyReduced };
  }

  let isVisible = true;
  let rafId = null;
  let lastTime = performance.now();

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    if (!isDragging) {
      // Damped Hooke's law spring rebound for stretch
      const kStretch = 46;
      const dampStretch = 7.2;
      stretchVel += (-kStretch * stretch - dampStretch * stretchVel) * dt;
      stretch = Math.max(-0.08, stretch + stretchVel * dt);

      // Gentle pendulum breeze + spring decay
      const breezeTarget = Math.sin(t * 1.4) * 0.042;
      const kSway = 18;
      const dampSway = 3.2;
      swayVel += (-kSway * (swayAngle - breezeTarget) - dampSway * swayVel) * dt;
      swayAngle += swayVel * dt;
    }

    ropePivot.rotation.z = swayAngle;
    ropePivot.rotation.y = Math.sin(t * 0.7) * 0.14;
    shaftGroup.scale.y = 1 + stretch;
    knotGroup.position.y = -ropeLength * (1 + stretch);
    knotGlow.scale.setScalar(0.75 + Math.sin(t * 2.6) * 0.08 + Math.max(0, stretch) * 0.6);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const stopVis = observeElementVisibility(hostEl, (visible) => {
    isVisible = visible;
    if (visible && !disposed && rafId === null) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    } else if (!visible && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    stopVis();
    themeObserver.disconnect();
    hostEl.removeEventListener('pointerdown', onPointerDown);
    hostEl.removeEventListener('pointermove', onPointerMove);
    hostEl.removeEventListener('pointerup', onPointerEnd);
    hostEl.removeEventListener('pointercancel', onPointerEnd);
    hostEl.removeEventListener('click', onClick);
    hostEl.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    glowTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { triggerPull, destroy };
}
