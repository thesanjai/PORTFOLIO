/**
 * Section 3D Artifacts — Lazy-Initialized Interactive GLB Stages
 * Renders the three section-specific 3D models using IntersectionObserver lazy-init,
 * shared Three.js utilities (loadNormalizedGLB, createSafeRenderer, observeElementVisibility),
 * and clean WebGL resource disposal:
 * 1. #potions-cauldron-canvas   -> assets/models/apothecary-cauldron.glb
 * 2. #upahaar-vault-canvas      -> assets/models/seven-serpent-vault.glb
 * 3. #owl-post-canvas           -> assets/models/moonpost-messenger-owl.glb
 *                                  + assets/models/magical-messenger-owl-exploded.glb
 *                                  with #owl-model-toggle & #owl-explode-range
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

const OWL_PART_NAMES = [
  'head',
  'eyes',
  'beak',
  'head_tuft',
  'body',
  'left_wing',
  'right_wing',
  'tail',
  'left_foot',
  'right_foot',
  'scarf',
  'pendant',
  'satchel',
  'parchment',
  'perch',
  'lantern',
];

/**
 * Clamp a number between min and max.
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

/**
 * Read normalized [0, 1] progress from an <input type="range">.
 * @param {HTMLInputElement | null} rangeEl
 * @param {number} fallback
 * @returns {number}
 */
function readRangeNormalized(rangeEl, fallback = 0) {
  if (!rangeEl) return fallback;
  const min = Number(rangeEl.min) || 0;
  const max = Number(rangeEl.max) || 100;
  const val = Number(rangeEl.value);
  if (!Number.isFinite(val) || max <= min) return fallback;
  return clamp((val - min) / (max - min), 0, 1);
}

/**
 * Create a lazy-initialized, visibility-paused, interactive 3D artifact stage.
 * @param {object} config
 * @param {string} config.canvasId
 * @param {string} [config.canvasClass]
 * @param {number} [config.fov]
 * @param {[number, number, number]} [config.cameraPos]
 * @param {number} [config.toneMappingExposure]
 * @param {{ width: number, height: number }} [config.fallbackSize]
 * @param {boolean} [config.interactive]
 * @param {(ctx: {
 *   scene: THREE.Scene,
 *   camera: THREE.PerspectiveCamera,
 *   renderer: THREE.WebGLRenderer,
 *   pivot: THREE.Group,
 *   isMobile: boolean,
 *   reduced: boolean,
 *   requestRender: () => void,
 * }) => {
 *   update?: (t: number, dt: number, state: { rotX: number, rotY: number, hoverX: number, hoverY: number, dragging: boolean }) => void,
 *   cleanup?: () => void,
 * }} config.setup
 * @returns {{ destroy: () => void }}
 */
function createLazyArtifactStage(config) {
  const {
    canvasId,
    canvasClass = '',
    fov = 38,
    cameraPos = [0, 0.25, 3.6],
    toneMappingExposure = 1.12,
    fallbackSize = { width: 300, height: 280 },
    interactive = true,
    setup,
  } = config;

  const canvas = resolveCanvasElement(canvasId, canvasClass);
  if (!canvas) {
    return { destroy: () => {} };
  }

  let disposed = false;
  let booted = false;
  let lazyObserver = null;
  let stageCleanup = null;

  const boot = () => {
    if (disposed || booted) return;
    booted = true;
    if (lazyObserver) {
      lazyObserver.disconnect();
      lazyObserver = null;
    }

    const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure });
    if (!renderer) {
      canvas.style.display = 'none';
      return;
    }

    const reduced = isReducedMotion();
    const isMobile = isMobileOrLowPower();
    const scene = new THREE.Scene();

    const getSize = () => {
      const rect = canvas.getBoundingClientRect();
      return {
        width: Math.max(140, Math.round(rect.width) || fallbackSize.width),
        height: Math.max(140, Math.round(rect.height) || fallbackSize.height),
      };
    };

    const initSize = getSize();
    const camera = new THREE.PerspectiveCamera(fov, initSize.width / initSize.height, 0.1, 40);
    camera.position.set(cameraPos[0], cameraPos[1], cameraPos[2]);
    camera.lookAt(0, 0, 0);
    renderer.setSize(initSize.width, initSize.height, false);

    const pivot = new THREE.Group();
    scene.add(pivot);

    let isVisible = true;
    let rafId = null;
    let lastTime = performance.now();

    // Interactive drag & hover state
    const pointerState = {
      dragging: false,
      lastX: 0,
      lastY: 0,
      rotY: 0,
      rotX: 0,
      velY: 0,
      velX: 0,
      hoverX: 0,
      hoverY: 0,
    };

    const requestRender = () => {
      if (disposed) return;
      renderer.render(scene, camera);
    };

    const hooks = setup({
      scene,
      camera,
      renderer,
      pivot,
      isMobile,
      reduced,
      requestRender,
    }) || {};

    const onResize = () => {
      if (disposed) return;
      const { width, height } = getSize();
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getCappedPixelRatio());
      renderer.setSize(width, height, false);
      requestRender();
    };
    window.addEventListener('resize', onResize);

    let resizeObserver = null;
    if ('ResizeObserver' in window && canvas.parentElement) {
      resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(canvas.parentElement);
    }

    const cleanups = [];
    if (interactive) {
      canvas.style.cursor = 'grab';
      canvas.style.touchAction = 'pan-y';

      const onPointerDown = (e) => {
        pointerState.dragging = true;
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;
        pointerState.velX = 0;
        pointerState.velY = 0;
        canvas.style.cursor = 'grabbing';
        if (typeof canvas.setPointerCapture === 'function') {
          try {
            canvas.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on synthetic events
          }
        }
      };

      const onPointerMove = (e) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerState.hoverX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointerState.hoverY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
        }
        if (!pointerState.dragging) {
          if (reduced) requestRender();
          return;
        }
        const dx = e.clientX - pointerState.lastX;
        const dy = e.clientY - pointerState.lastY;
        pointerState.lastX = e.clientX;
        pointerState.lastY = e.clientY;

        const dyRot = dx * 0.011;
        const dxRot = dy * 0.008;
        pointerState.rotY += dyRot;
        pointerState.rotX = clamp(pointerState.rotX + dxRot, -0.65, 0.65);
        pointerState.velY = dyRot;
        pointerState.velX = dxRot;

        if (reduced) {
          pivot.rotation.y = pointerState.rotY;
          pivot.rotation.x = pointerState.rotX;
          requestRender();
        }
      };

      const endDrag = (e) => {
        if (!pointerState.dragging) return;
        pointerState.dragging = false;
        canvas.style.cursor = 'grab';
        if (e && typeof canvas.releasePointerCapture === 'function') {
          try {
            canvas.releasePointerCapture(e.pointerId);
          } catch {
            // Ignore release errors
          }
        }
      };

      const onPointerLeave = () => {
        pointerState.hoverX = 0;
        pointerState.hoverY = 0;
        if (!pointerState.dragging) {
          canvas.style.cursor = 'grab';
        }
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove, { passive: true });
      canvas.addEventListener('pointerup', endDrag);
      canvas.addEventListener('pointercancel', endDrag);
      canvas.addEventListener('pointerleave', onPointerLeave);

      cleanups.push(() => {
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', endDrag);
        canvas.removeEventListener('pointercancel', endDrag);
        canvas.removeEventListener('pointerleave', onPointerLeave);
      });
    }

    const tick = (now) => {
      if (disposed || !isVisible) {
        rafId = null;
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const t = now * 0.001;

      if (interactive && !pointerState.dragging) {
        pointerState.rotY += pointerState.velY;
        pointerState.rotX = clamp(pointerState.rotX + pointerState.velX, -0.65, 0.65);
        const damping = Math.pow(0.92, dt * 60);
        pointerState.velY *= damping;
        pointerState.velX *= damping;
      }

      if (typeof hooks.update === 'function') {
        hooks.update(t, dt, pointerState);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    const stopVis = observeElementVisibility(canvas.parentElement || canvas, (visible) => {
      isVisible = visible;
      if (reduced) {
        if (visible) requestRender();
        return;
      }
      if (visible && !disposed && rafId === null) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      } else if (!visible && rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    });

    requestRender();
    if (!reduced) {
      rafId = window.requestAnimationFrame(tick);
    }

    stageCleanup = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      stopVis();
      window.removeEventListener('resize', onResize);
      if (resizeObserver) resizeObserver.disconnect();
      for (const fn of cleanups) fn();
      if (typeof hooks.cleanup === 'function') hooks.cleanup();
      disposeRenderer(renderer, scene, { loseContext: true });
    };
  };

  const targetEl = canvas.parentElement || canvas;
  if ('IntersectionObserver' in window && targetEl) {
    lazyObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            boot();
            break;
          }
        }
      },
      { rootMargin: '260px 0px', threshold: 0.01 }
    );
    lazyObserver.observe(targetEl);
  } else {
    boot();
  }

  return {
    destroy: () => {
      if (disposed) return;
      disposed = true;
      if (lazyObserver) {
        lazyObserver.disconnect();
        lazyObserver = null;
      }
      if (stageCleanup) {
        stageCleanup();
        stageCleanup = null;
      }
    },
  };
}

/**
 * 1. Potions Classroom: Apothecary Cauldron (#potions-cauldron-canvas)
 * Bubbling emerald & gold point lights, rising brew motes, and gentle hover/drag rotation.
 */
function initPotionsCauldronStage() {
  return createLazyArtifactStage({
    canvasId: 'potions-cauldron-canvas',
    canvasClass: 'potions-cauldron-canvas',
    fov: 36,
    cameraPos: [0, 0.45, 3.35],
    toneMappingExposure: 1.15,
    setup: ({ scene, pivot, isMobile, requestRender }) => {
      scene.add(new THREE.HemisphereLight(0xcfe8dc, 0x0b1712, 0.88));

      const keyLight = new THREE.DirectionalLight(0xffdfa0, 1.35);
      keyLight.position.set(2.5, 3.8, 3.0);
      scene.add(keyLight);

      const emeraldRim = new THREE.DirectionalLight(0x10b981, 0.95);
      emeraldRim.position.set(-2.8, 1.5, -2.4);
      scene.add(emeraldRim);

      // Bubbling emerald & gold point lights above the cauldron mouth
      const emeraldBubbleLight = new THREE.PointLight(0x10b981, 2.3, 6.5, 1.45);
      emeraldBubbleLight.position.set(0, 0.72, 0.16);
      pivot.add(emeraldBubbleLight);

      const goldBubbleLight = new THREE.PointLight(0xfbbf24, 1.45, 5.5, 1.55);
      goldBubbleLight.position.set(0.18, 0.82, -0.1);
      pivot.add(goldBubbleLight);

      // Subtle rising potion-brew bubble sprites
      const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
      const bubbleCount = isMobile ? 6 : 12;
      const bubbles = [];
      for (let i = 0; i < bubbleCount; i += 1) {
        const isGold = i % 3 === 0;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: isGold ? 0xfbbf24 : 0x34d399,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const angle = (i / bubbleCount) * Math.PI * 2;
        const radius = 0.08 + Math.random() * 0.28;
        const baseY = 0.36 + Math.random() * 0.55;
        const scale = 0.08 + Math.random() * 0.11;
        sp.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
        sp.scale.setScalar(scale);
        pivot.add(sp);
        bubbles.push({
          sp,
          angle,
          radius,
          y: baseY,
          speed: 0.25 + Math.random() * 0.35,
          scale,
        });
      }

      let alive = true;
      loadNormalizedGLB('assets/models/apothecary-cauldron.glb', 1.85)
        .then((model) => {
          if (!alive) return;
          model.rotation.y = -0.35;
          pivot.add(model);
          requestRender();
        })
        .catch((err) => {
          console.warn('Could not load apothecary-cauldron.glb:', err);
        });

      return {
        update: (t, dt, state) => {
          emeraldBubbleLight.intensity =
            2.15 + Math.sin(t * 4.4) * 0.45 + Math.sin(t * 7.3) * 0.22;
          emeraldBubbleLight.position.y = 0.72 + Math.sin(t * 3.1) * 0.06;

          goldBubbleLight.intensity =
            1.35 + Math.cos(t * 3.9) * 0.35 + Math.sin(t * 6.5) * 0.18;
          goldBubbleLight.position.x = 0.16 + Math.sin(t * 2.4) * 0.07;

          for (const b of bubbles) {
            b.y += dt * b.speed;
            if (b.y > 1.15) {
              b.y = 0.36;
            }
            const life = clamp((b.y - 0.36) / (1.15 - 0.36), 0, 1);
            b.sp.position.y = b.y;
            b.sp.position.x = Math.cos(b.angle + t * 0.6) * b.radius;
            b.sp.position.z = Math.sin(b.angle + t * 0.6) * b.radius;
            b.sp.material.opacity = Math.sin(life * Math.PI) * 0.68;
          }

          const idleY = Math.sin(t * 0.55) * 0.22;
          const targetRotY = state.rotY + idleY + state.hoverX * 0.18;
          const targetRotX = state.rotX + state.hoverY * 0.12;
          pivot.rotation.y += (targetRotY - pivot.rotation.y) * Math.min(1, dt * 7);
          pivot.rotation.x += (targetRotX - pivot.rotation.x) * Math.min(1, dt * 7);
          pivot.position.y = Math.sin(t * 1.35) * 0.04;
        },
        cleanup: () => {
          alive = false;
          glowTex.dispose();
        },
      };
    },
  });
}

/**
 * 2. Upahaar: Seven Serpent Vault (#upahaar-vault-canvas)
 * Dramatic rim lighting and interactive drag/hover rotation.
 */
function initUpahaarVaultStage() {
  return createLazyArtifactStage({
    canvasId: 'upahaar-vault-canvas',
    canvasClass: 'upahaar-vault-canvas',
    fov: 36,
    cameraPos: [0, 0.3, 3.45],
    toneMappingExposure: 1.18,
    setup: ({ scene, pivot, requestRender }) => {
      scene.add(new THREE.HemisphereLight(0xa3c2ff, 0x090d14, 0.58));

      // Dramatic dual rim lights (warm gold + emerald)
      const goldRim = new THREE.DirectionalLight(0xffd269, 2.15);
      goldRim.position.set(-2.8, 2.6, -2.5);
      scene.add(goldRim);

      const emeraldRim = new THREE.DirectionalLight(0x10b981, 1.75);
      emeraldRim.position.set(2.8, 1.8, -2.4);
      scene.add(emeraldRim);

      const frontKey = new THREE.DirectionalLight(0xfff0cc, 1.15);
      frontKey.position.set(1.5, 3.0, 3.2);
      scene.add(frontKey);

      const vaultCoreLight = new THREE.PointLight(0xd4af37, 1.15, 5.5, 1.5);
      vaultCoreLight.position.set(0, 0.25, 1.85);
      scene.add(vaultCoreLight);

      let alive = true;
      loadNormalizedGLB('assets/models/seven-serpent-vault.glb', 1.95)
        .then((model) => {
          if (!alive) return;
          model.rotation.y = 0.25;
          pivot.add(model);
          requestRender();
        })
        .catch((err) => {
          console.warn('Could not load seven-serpent-vault.glb:', err);
        });

      return {
        update: (t, dt, state) => {
          vaultCoreLight.intensity = 1.1 + Math.sin(t * 2.1) * 0.25;
          const idleSway = Math.sin(t * 0.42) * 0.28;
          const targetRotY = state.rotY + idleSway + state.hoverX * 0.22;
          const targetRotX = state.rotX + state.hoverY * 0.14;
          pivot.rotation.y += (targetRotY - pivot.rotation.y) * Math.min(1, dt * 7);
          pivot.rotation.x += (targetRotX - pivot.rotation.x) * Math.min(1, dt * 7);
        },
        cleanup: () => {
          alive = false;
        },
      };
    },
  });
}

/**
 * Inspect the 16 named parts of magical-messenger-owl-exploded.glb and record
 * each part's exploded vs assembled target positions.
 * @param {THREE.Group} explodedRoot
 * @returns {Array<{ node: THREE.Object3D, explodedPos: THREE.Vector3, assembledPos: THREE.Vector3 }>}
 */
function collectExplodedOwlParts(explodedRoot) {
  const parts = [];
  const byName = new Map();

  explodedRoot.traverse((node) => {
    if (!node.name) return;
    const key = node.name.trim().toLowerCase();
    if (OWL_PART_NAMES.includes(key) && !byName.has(key)) {
      byName.set(key, node);
    }
  });

  const bodyNode = byName.get('body');
  const rootBox = new THREE.Box3().setFromObject(explodedRoot);
  const rootCenter = rootBox.getCenter(new THREE.Vector3());
  const bodyCenter = bodyNode
    ? new THREE.Box3().setFromObject(bodyNode).getCenter(new THREE.Vector3())
    : rootCenter;

  for (const name of OWL_PART_NAMES) {
    const node = byName.get(name);
    if (!node) continue;

    const u = node.userData || {};
    if (
      Array.isArray(u.assembledTranslation) &&
      u.assembledTranslation.length === 3 &&
      Array.isArray(u.explodedTranslation) &&
      u.explodedTranslation.length === 3
    ) {
      parts.push({
        node,
        assembledPos: new THREE.Vector3(...u.assembledTranslation),
        explodedPos: new THREE.Vector3(...u.explodedTranslation),
      });
      continue;
    }

    const explodedPos = node.position.clone();
    let assembledPos = explodedPos.clone();

    if (name !== 'body') {
      const hasNodeOffset = explodedPos.lengthSq() > 1e-5;
      if (hasNodeOffset) {
        // Check if geometry vertices are already offset from local origin or centered at (0,0,0)
        let localCenterSq = 0;
        node.updateMatrixWorld(true);
        const geoBox = new THREE.Box3();
        node.traverse((child) => {
          if (child.isMesh && child.geometry) {
            child.geometry.computeBoundingBox();
            if (child.geometry.boundingBox) {
              geoBox.union(child.geometry.boundingBox);
            }
          }
        });
        if (!geoBox.isEmpty()) {
          localCenterSq = geoBox.getCenter(new THREE.Vector3()).lengthSq();
        }
        // If geometry already carries anatomical offset, (0,0,0) is assembled;
        // otherwise pull partway along its attachment axis toward center.
        assembledPos = localCenterSq > 1e-4 ? new THREE.Vector3(0, 0, 0) : explodedPos.clone().multiplyScalar(0.42);
      } else {
        // Vertices baked at exploded position: compute inward pull vector toward bodyCenter
        const partWorldCenter = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        const offsetFromBody = partWorldCenter.sub(bodyCenter);
        assembledPos = offsetFromBody.multiplyScalar(-0.52);
      }
    }

    parts.push({ node, explodedPos, assembledPos });
  }

  return parts;
}

/**
 * 4. Owl Post: Moonpost Messenger Owl & Magical Messenger Owl Exploded (#owl-post-canvas)
 * Interactive mode toggle (#owl-model-toggle) and explode/assemble slider (#owl-explode-range).
 */
function initOwlPostStage() {
  return createLazyArtifactStage({
    canvasId: 'owl-post-canvas',
    canvasClass: 'owl-post-canvas',
    fov: 36,
    cameraPos: [0, 0.35, 3.55],
    toneMappingExposure: 1.15,
    setup: ({ scene, pivot, reduced, requestRender }) => {
      scene.add(new THREE.HemisphereLight(0xf3e8ff, 0x0d1320, 0.92));

      const warmKey = new THREE.DirectionalLight(0xffe6b3, 1.45);
      warmKey.position.set(2.4, 3.6, 3.0);
      scene.add(warmKey);

      const moonRim = new THREE.DirectionalLight(0xa78bfa, 1.15);
      moonRim.position.set(-2.6, 2.0, -2.2);
      scene.add(moonRim);

      const lanternGlow = new THREE.PointLight(0xfbbf24, 1.1, 5.5, 1.5);
      lanternGlow.position.set(0.7, -0.35, 1.2);
      scene.add(lanternGlow);

      const toggleBtn = document.getElementById('owl-model-toggle');
      const explodeRange = /** @type {HTMLInputElement | null} */ (
        document.getElementById('owl-explode-range')
      );
      const explodeValueEl = document.getElementById('owl-explode-value');

      let alive = true;
      let mode = 'exploded'; // 'exploded' | 'moonpost'
      let moonpostGroup = null;
      let explodedGroup = null;
      let explodedParts = [];
      let targetExplode = readRangeNormalized(explodeRange, 0);
      let currentExplode = targetExplode;

      const applyExplodeFactor = (factor) => {
        for (const p of explodedParts) {
          p.node.position.lerpVectors(p.assembledPos, p.explodedPos, factor);
        }
      };

      const syncControlsUI = () => {
        const isExplodedMode = mode === 'exploded';
        if (toggleBtn) {
          toggleBtn.dataset.mode = mode;
          toggleBtn.setAttribute('aria-pressed', isExplodedMode ? 'false' : 'true');
          const labelEl = toggleBtn.querySelector('.owl-toggle-label');
          const labelText = isExplodedMode
            ? 'Switch to Moonpost Owl'
            : 'Switch to Exploded Owl';
          if (labelEl) {
            labelEl.textContent = labelText;
          } else if (toggleBtn.tagName === 'BUTTON') {
            toggleBtn.textContent = labelText;
          }
        }
        if (explodeRange) {
          explodeRange.disabled = !isExplodedMode;
          explodeRange.setAttribute('aria-disabled', isExplodedMode ? 'false' : 'true');
        }
        if (explodeValueEl) {
          explodeValueEl.textContent = `${Math.round(targetExplode * 100)}%`;
        }
      };

      const syncVisibility = () => {
        if (explodedGroup) explodedGroup.visible = mode === 'exploded';
        if (moonpostGroup) moonpostGroup.visible = mode === 'moonpost';
        syncControlsUI();
        requestRender();
      };

      syncControlsUI();

      // Load both owl GLBs
      loadNormalizedGLB('assets/models/magical-messenger-owl-exploded.glb', 1.95)
        .then((model) => {
          if (!alive) return;
          explodedGroup = model;
          explodedParts = collectExplodedOwlParts(model);
          applyExplodeFactor(currentExplode);
          pivot.add(model);
          syncVisibility();
        })
        .catch((err) => {
          console.warn('Could not load magical-messenger-owl-exploded.glb:', err);
          // Fallback to moonpost owl if exploded GLB is unavailable
          mode = 'moonpost';
          syncVisibility();
        });

      loadNormalizedGLB('assets/models/moonpost-messenger-owl.glb', 1.9)
        .then((model) => {
          if (!alive) return;
          moonpostGroup = model;
          moonpostGroup.visible = mode === 'moonpost';
          pivot.add(model);
          requestRender();
        })
        .catch((err) => {
          console.warn('Could not load moonpost-messenger-owl.glb:', err);
        });

      const onToggle = () => {
        if (toggleBtn instanceof HTMLInputElement && toggleBtn.type === 'checkbox') {
          mode = toggleBtn.checked ? 'moonpost' : 'exploded';
        } else {
          mode = mode === 'exploded' ? 'moonpost' : 'exploded';
        }
        syncVisibility();
      };

      const onRangeInput = () => {
        targetExplode = readRangeNormalized(explodeRange, 0);
        if (mode !== 'exploded') {
          mode = 'exploded';
          syncVisibility();
        } else {
          syncControlsUI();
        }
        if (reduced) {
          currentExplode = targetExplode;
          applyExplodeFactor(currentExplode);
          requestRender();
        }
      };

      if (toggleBtn) {
        const evt =
          toggleBtn instanceof HTMLInputElement && toggleBtn.type === 'checkbox'
            ? 'change'
            : 'click';
        toggleBtn.addEventListener(evt, onToggle);
      }
      if (explodeRange) {
        explodeRange.addEventListener('input', onRangeInput);
      }

      return {
        update: (t, dt, state) => {
          lanternGlow.intensity = 1.05 + Math.sin(t * 3.2) * 0.2;

          if (explodedParts.length > 0 && mode === 'exploded') {
            currentExplode += (targetExplode - currentExplode) * Math.min(1, dt * 8.5);
            applyExplodeFactor(currentExplode);
          }

          const idleY = Math.sin(t * 0.48) * 0.24;
          const targetRotY = state.rotY + idleY + state.hoverX * 0.22;
          const targetRotX = state.rotX + state.hoverY * 0.12;
          pivot.rotation.y += (targetRotY - pivot.rotation.y) * Math.min(1, dt * 7);
          pivot.rotation.x += (targetRotX - pivot.rotation.x) * Math.min(1, dt * 7);
          pivot.position.y = Math.sin(t * 1.1) * 0.04;
        },
        cleanup: () => {
          alive = false;
          if (toggleBtn) {
            const evt =
              toggleBtn instanceof HTMLInputElement && toggleBtn.type === 'checkbox'
                ? 'change'
                : 'click';
            toggleBtn.removeEventListener(evt, onToggle);
          }
          if (explodeRange) {
            explodeRange.removeEventListener('input', onRangeInput);
          }
        },
      };
    },
  });
}

/**
 * Initialize the three section-specific 3D GLB artifact stages.
 * @returns {{ destroy: () => void }}
 */
export function initSectionArtifacts3D() {
  const stages = [
    initPotionsCauldronStage(),
    initUpahaarVaultStage(),
    initOwlPostStage(),
  ];

  return {
    destroy: () => {
      for (const stage of stages) {
        stage?.destroy?.();
      }
    },
  };
}
