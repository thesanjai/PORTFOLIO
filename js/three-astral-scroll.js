/**
 * 3D Astral Scroll System for Hall of Diplomas (#diploma-grid & #other-certs-parchment)
 * Uses ONE shared offscreen WebGLRenderer (1 WebGL context total) + 2D canvas drawImage
 * to render assets/models/astral-scroll.glb with RoomEnvironment PMREM lighting, warm lights,
 * and the `Open` AnimationClip across #other-certs-parchment and all 10 #diploma-grid cards.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createGLTFLoader,
  createSafeRenderer,
  disposeRenderer,
  getCappedPixelRatio,
  isReducedMotion,
} from './three-common.js';

const SCROLL_MODEL_URL = 'assets/models/astral-scroll.glb';
const CONTAINER_SELECTOR =
  '#other-certs-parchment, #diploma-grid .diploma-card, #diploma-grid .diploma-scroll, [data-astral-scroll]';

let sharedState = null;

/**
 * Resolve the 2D canvas element inside a scroll container.
 * @param {HTMLElement} container
 * @returns {HTMLCanvasElement | null}
 */
function findScrollCanvas(container) {
  if (!container) return null;
  if (container.id === 'other-certs-parchment') {
    return (
      container.querySelector('#astral-scroll-canvas') ||
      container.querySelector('[data-astral-scroll-canvas]') ||
      container.querySelector('canvas')
    );
  }
  return (
    container.querySelector('[data-astral-scroll-canvas]') ||
    container.querySelector('canvas')
  );
}

/**
 * Refresh and bind any newly added scroll containers in #hall-of-diplomas / #diploma-grid.
 */
export function refreshAstralScrolls() {
  if (!sharedState || sharedState.destroyed) return;
  sharedState.scanContainers();
}

/**
 * Initialize the shared 3D Astral Scroll renderer for #other-certs-parchment and #diploma-grid.
 * @returns {Promise<{ destroy: () => void, refresh: () => void } | null>}
 */
export async function initAstralScroll3D() {
  if (sharedState && !sharedState.destroyed) {
    sharedState.scanContainers();
    return sharedState.api;
  }

  const hall = document.getElementById('hall-of-diplomas');
  const initialContainers = document.querySelectorAll(CONTAINER_SELECTOR);
  if (!hall && initialContainers.length === 0) return null;

  const offscreenCanvas = document.createElement('canvas');
  const renderer = createSafeRenderer(offscreenCanvas, {
    alpha: true,
    antialias: true,
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 1.02,
  });
  if (!renderer) return null;

  // Offscreen renderer uses exact physical pixel dimensions of each target 2D canvas
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const envTarget = pmrem.fromScene(room, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.68;
  room.dispose();
  pmrem.dispose();

  const camera = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 40);
  camera.position.z = 12;

  const keyLight = new THREE.DirectionalLight(0xffe7bb, 1.75);
  keyLight.position.set(-3, 5, 6);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xffdb8f, 2);
  rimLight.position.set(1, 2, -2);
  scene.add(rimLight);

  const pointLight = new THREE.PointLight(0xffca72, 0, 9);
  pointLight.position.set(-0.5, 0.35, 2.5);
  scene.add(pointLight);

  const loader = createGLTFLoader();
  let gltf;
  try {
    gltf = await loader.loadAsync(SCROLL_MODEL_URL);
  } catch (err) {
    console.warn('Failed to load astral-scroll.glb; falling back to CSS parchment.', err);
    envTarget.dispose();
    disposeRenderer(renderer, scene);
    return null;
  } finally {
    loader._dracoLoader?.dispose?.();
  }

  const scroll = gltf.scene;
  scroll.rotation.set(0.075, -0.2, -0.13);
  scene.add(scroll);

  const mixer = new THREE.AnimationMixer(scroll);
  const clip =
    THREE.AnimationClip.findByName(gltf.animations, 'Open') ||
    gltf.animations?.[0] ||
    null;

  let action = null;
  if (clip) {
    action = mixer.clipAction(clip);
    action.play();
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.paused = true;
  }

  const skins = [];
  scroll.traverse((obj) => {
    if (obj.isSkinnedMesh) {
      obj.frustumCulled = false;
      skins.push(obj);
    }
  });

  const duration = clip ? clip.duration : 1;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  /** @type {Map<HTMLElement, any>} */
  const instances = new Map();
  let offscreenWidth = 0;
  let offscreenHeight = 0;
  let lastAspect = 0;
  let docVisible = !document.hidden;
  let previousNow = 0;

  function updateCameraForSize(width, height) {
    if (!width || !height) return;
    if (offscreenWidth !== width || offscreenHeight !== height) {
      offscreenWidth = width;
      offscreenHeight = height;
      renderer.setSize(width, height, false);
    }
    const aspect = width / height;
    if (Math.abs(aspect - lastAspect) > 0.0001) {
      lastAspect = aspect;
      const h = Math.max(5.55, 7.95 / aspect);
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.left = (-h * aspect) / 2;
      camera.right = (h * aspect) / 2;
      camera.updateProjectionMatrix();
    }
  }

  function poseScrollAt(timeSec) {
    if (action) {
      action.time = timeSec;
      mixer.update(0);
    }
    scroll.updateMatrixWorld(true);
    for (const skin of skins) {
      skin.computeBoundingSphere();
      skin.computeBoundingBox();
    }
  }

  function hitsScroll(instance, event) {
    const bounds = instance.canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return false;
    const aspect = bounds.width / bounds.height;
    if (Math.abs(aspect - lastAspect) > 0.0001) {
      lastAspect = aspect;
      const h = Math.max(5.55, 7.95 / aspect);
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.left = (-h * aspect) / 2;
      camera.right = (h * aspect) / 2;
      camera.updateProjectionMatrix();
    }
    poseScrollAt(instance.time);
    pointer.set(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2
    );
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObject(scroll, true).length > 0;
  }

  function setOpenState(instance, open) {
    const isOpen = Boolean(open);
    instance.isOpen = isOpen;
    instance.target = isOpen ? duration : 0;
    if (isReducedMotion()) {
      instance.time = instance.target;
      instance.container.classList.toggle('is-revealed', isOpen);
    } else if (!isOpen) {
      // Remove .is-revealed immediately so the card disappears first before the 3D scroll rewinds
      instance.container.classList.remove('is-revealed');
    }
    instance.container.classList.toggle('is-open', isOpen);
    instance.canvas.setAttribute('aria-pressed', String(isOpen));
    instance.canvas.setAttribute(
      'aria-label',
      isOpen ? 'Close the astral scroll' : 'Open the astral scroll'
    );
    instance.dirty = true;
  }

  function syncCanvasResolution(instance) {
    const { container, canvas } = instance;
    const cssWidth = canvas.clientWidth || container.clientWidth;
    const cssHeight = canvas.clientHeight || container.clientHeight;
    if (!cssWidth || !cssHeight) return;

    const dpr = getCappedPixelRatio();
    const targetW = Math.max(1, Math.round(cssWidth * dpr));
    const targetH = Math.max(1, Math.round(cssHeight * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      instance.dirty = true;
    }
  }

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const instance = instances.get(/** @type {HTMLElement} */ (entry.target));
        if (!instance) continue;
        instance.inViewport = entry.isIntersecting;
        if (entry.isIntersecting) {
          instance.dirty = true;
        }
      }
    },
    { threshold: 0.01, rootMargin: '120px 0px' }
  );

  const resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const target = /** @type {HTMLElement} */ (entry.target);
      const instance =
        instances.get(target) ||
        instances.get(/** @type {HTMLElement} */ (target.closest(CONTAINER_SELECTOR)));
      if (instance) {
        syncCanvasResolution(instance);
      }
    }
  });

  function bindContainer(container) {
    if (instances.has(container)) return;
    const canvas = findScrollCanvas(container);
    if (!canvas || canvas.tagName !== 'CANVAS') return;

    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    if (!container.hasAttribute('tabindex')) {
      container.setAttribute('tabindex', '0');
    }
    if (!canvas.hasAttribute('aria-pressed')) {
      canvas.setAttribute('aria-pressed', 'false');
    }
    if (!canvas.hasAttribute('aria-label')) {
      canvas.setAttribute('aria-label', 'Open the astral scroll');
    }

    container.classList.remove('is-open', 'is-revealed');
    container.style.setProperty('--open', '0');

    const instance = {
      container,
      canvas,
      ctx2d,
      isOpen: false,
      target: 0,
      time: 0,
      dirty: true,
      inViewport: true,
      cleanup: null,
    };

    const onPointerEnter = (event) => {
      if (event.pointerType === 'touch') return;
      setOpenState(instance, true);
    };

    const onPointerLeave = (event) => {
      if (event.pointerType === 'touch') return;
      canvas.style.cursor = 'default';
      setOpenState(instance, false);
    };

    const onPointerMove = (event) => {
      if (event.pointerType === 'touch') return;
      const over = hitsScroll(instance, event);
      canvas.style.cursor = over ? 'pointer' : 'default';
      if (!instance.isOpen) {
        setOpenState(instance, true);
      }
    };

    const onPointerUp = (event) => {
      if (event.pointerType !== 'touch') return;
      if (
        event.target instanceof Element &&
        event.target.closest('button, a, input, select, textarea')
      ) {
        return;
      }
      setOpenState(instance, !instance.isOpen);
    };

    const onKeyDown = (event) => {
      if ((event.key !== ' ' && event.key !== 'Enter') || event.repeat) return;
      if (
        event.target instanceof Element &&
        event.target.closest('button, a, input, select, textarea')
      ) {
        return;
      }
      event.preventDefault();
      setOpenState(instance, !instance.isOpen);
    };

    container.addEventListener('pointerenter', onPointerEnter);
    container.addEventListener('pointerleave', onPointerLeave);
    canvas.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerup', onPointerUp);
    container.addEventListener('keydown', onKeyDown);

    instance.cleanup = () => {
      container.removeEventListener('pointerenter', onPointerEnter);
      container.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('keydown', onKeyDown);
      intersectionObserver.unobserve(container);
      resizeObserver.unobserve(container);
      resizeObserver.unobserve(canvas);
    };

    instances.set(container, instance);
    intersectionObserver.observe(container);
    resizeObserver.observe(container);
    resizeObserver.observe(canvas);
    syncCanvasResolution(instance);
  }

  function scanContainers() {
    const found = new Set(document.querySelectorAll(CONTAINER_SELECTOR));
    for (const [container, instance] of instances.entries()) {
      if (!found.has(container) || !container.isConnected) {
        instance.cleanup?.();
        instances.delete(container);
      }
    }
    for (const el of found) {
      bindContainer(/** @type {HTMLElement} */ (el));
    }
  }

  const gridEl = document.getElementById('diploma-grid');
  let mutationObserver = null;
  if (gridEl) {
    mutationObserver = new MutationObserver(() => {
      scanContainers();
    });
    mutationObserver.observe(gridEl, { childList: true, subtree: true });
  }

  const onVisibilityChange = () => {
    docVisible = !document.hidden;
    if (docVisible) {
      previousNow = 0;
      for (const instance of instances.values()) {
        if (instance.inViewport) instance.dirty = true;
      }
    }
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  scanContainers();

  renderer.setAnimationLoop((now) => {
    if (sharedState?.destroyed || !docVisible) {
      previousNow = now;
      return;
    }

    const step = previousNow ? Math.min((now - previousNow) / 1000, 0.1) : 0;
    const animStep = step * 1.45;
    previousNow = now;

    for (const instance of instances.values()) {
      if (!instance.inViewport) continue;
      if (!instance.dirty && instance.time === instance.target) continue;

      if (isReducedMotion()) {
        instance.time = instance.target;
      } else {
        instance.time +=
          Math.sign(instance.target - instance.time) *
          Math.min(Math.abs(instance.target - instance.time), animStep);
      }

      if (!instance.canvas.width || !instance.canvas.height) {
        syncCanvasResolution(instance);
      }
      if (!instance.canvas.width || !instance.canvas.height) continue;

      updateCameraForSize(instance.canvas.width, instance.canvas.height);
      poseScrollAt(instance.time);

      const amount = duration > 0 ? instance.time / duration : instance.isOpen ? 1 : 0;
      pointLight.intensity = amount * 1.2;
      instance.container.style.setProperty('--open', amount.toFixed(4));

      if (instance.isOpen && (isReducedMotion() || amount >= 0.88)) {
        instance.container.classList.add('is-revealed');
      } else if (!instance.isOpen) {
        instance.container.classList.remove('is-revealed');
      }

      renderer.render(scene, camera);
      instance.ctx2d.clearRect(0, 0, instance.canvas.width, instance.canvas.height);
      instance.ctx2d.drawImage(
        offscreenCanvas,
        0,
        0,
        instance.canvas.width,
        instance.canvas.height
      );

      instance.dirty = false;
    }
  });

  const api = {
    refresh: scanContainers,
    destroy() {
      if (!sharedState || sharedState.destroyed) return;
      sharedState.destroyed = true;
      renderer.setAnimationLoop(null);
      mutationObserver?.disconnect();
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      for (const instance of instances.values()) {
        instance.cleanup?.();
      }
      instances.clear();
      envTarget.dispose();
      disposeRenderer(renderer, scene);
      sharedState = null;
    },
  };

  sharedState = {
    destroyed: false,
    scanContainers,
    api,
  };

  return api;
}
