/**
 * Shared Three.js Utilities, GLB Loader/Cache, Disposal & Shared Audio State
 * Used across three-loader.js, three-wizard.js, three-atmosphere.js, and three-snakes.js.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

export const DRACO_DECODER_PATH =
  'https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const glbPromiseCache = new Map();

/**
 * Shared global mute state for wizarding audio (read by effects.js & three-loader.js).
 * Unmuted by default; browser autoplay restrictions are handled via #audio-unlock-pill.
 * @returns {boolean}
 */
export function isWizardingAudioMuted() {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__wizardingAudioMuted);
}

/**
 * Set shared global mute state for wizarding audio.
 * @param {boolean} muted
 */
export function setWizardingAudioMuted(muted) {
  if (typeof window === 'undefined') return;
  window.__wizardingAudioMuted = Boolean(muted);
}

/**
 * Check whether the user prefers reduced motion.
 * @returns {boolean}
 */
export function isReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Detect mobile viewport or low-power / data-saver devices.
 * @returns {boolean}
 */
export function isMobileOrLowPower() {
  if (typeof window === 'undefined') return false;
  const narrow = window.innerWidth < 768;
  const lowCores =
    typeof navigator !== 'undefined' &&
    typeof navigator.hardwareConcurrency === 'number' &&
    navigator.hardwareConcurrency > 0 &&
    navigator.hardwareConcurrency <= 4;
  const saveData =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.connection && navigator.connection.saveData);
  return narrow || lowCores || saveData;
}

/**
 * Return device pixel ratio capped for smooth performance.
 * @returns {number}
 */
export function getCappedPixelRatio() {
  if (typeof window === 'undefined') return 1;
  const dpr = window.devicePixelRatio || 1;
  return Math.min(dpr, isMobileOrLowPower() ? 1.5 : 2);
}

/**
 * Resolve either a <canvas> element or create/reuse a <canvas> inside a container element.
 * @param {string | HTMLElement | null} target
 * @param {string} [canvasClass]
 * @returns {HTMLCanvasElement | null}
 */
export function resolveCanvasElement(target, canvasClass = '') {
  const el = typeof target === 'string' ? document.getElementById(target) : target;
  if (!el) return null;

  if (el.tagName === 'CANVAS') {
    return /** @type {HTMLCanvasElement} */ (el);
  }

  let canvas = el.querySelector('canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    if (canvasClass) canvas.className = canvasClass;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    el.appendChild(canvas);
  }
  return canvas;
}

/**
 * Create a WebGLRenderer safely with graceful fallback if WebGL context creation fails.
 * @param {HTMLCanvasElement} canvas
 * @param {object} [options]
 * @returns {THREE.WebGLRenderer | null}
 */
export function createSafeRenderer(canvas, options = {}) {
  if (!canvas) return null;
  const {
    alpha = true,
    antialias = !isMobileOrLowPower(),
    powerPreference = 'high-performance',
    toneMapping = THREE.ACESFilmicToneMapping,
    toneMappingExposure = 1.08,
  } = options;

  try {
    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha,
      antialias,
      powerPreference,
      stencil: false,
      depth: true,
    });
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = toneMapping;
    renderer.toneMappingExposure = toneMappingExposure;
    return renderer;
  } catch (err) {
    console.warn('WebGLRenderer initialization failed; falling back gracefully.', err);
    return null;
  }
}

/**
 * Create a GLTFLoader configured with DRACOLoader.
 * @param {THREE.LoadingManager} [manager]
 * @returns {GLTFLoader}
 */
export function createGLTFLoader(manager) {
  const loader = new GLTFLoader(manager);
  const dracoLoader = new DRACOLoader(manager);
  dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
  dracoLoader.preload();
  loader.setDRACOLoader(dracoLoader);
  loader._dracoLoader = dracoLoader;
  return loader;
}

/**
 * Normalize a cloned GLTF scene into a centered/scaled Group using Box3().setFromObject().
 * @param {THREE.Object3D} rawScene
 * @param {number} [targetSize=1]
 * @param {{ alignBottom?: boolean, uniqueMaterials?: boolean, castShadow?: boolean, receiveShadow?: boolean }} [options]
 * @returns {THREE.Group}
 */
function normalizeModelClone(rawScene, targetSize = 1, options = {}) {
  const {
    alignBottom = false,
    uniqueMaterials = false,
    castShadow = false,
    receiveShadow = false,
  } = options;

  const model = rawScene.clone(true);

  if (uniqueMaterials || castShadow || receiveShadow) {
    model.traverse((child) => {
      if (!child.isMesh) return;
      if (uniqueMaterials && child.material) {
        child.material = Array.isArray(child.material)
          ? child.material.map((m) => m.clone())
          : child.material.clone();
      }
      if (castShadow) child.castShadow = true;
      if (receiveShadow) child.receiveShadow = true;
    });
  }

  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = targetSize / maxDim;

  const wrapper = new THREE.Group();
  model.scale.setScalar(scale);
  model.position.set(
    -center.x * scale,
    (alignBottom ? -box.min.y : -center.y) * scale,
    -center.z * scale
  );
  wrapper.add(model);
  wrapper.updateMatrixWorld(true);

  const normalizedBox = new THREE.Box3().setFromObject(wrapper);
  wrapper.userData.bounds = {
    rawSize: size,
    rawCenter: center,
    scale,
    size: normalizedBox.getSize(new THREE.Vector3()),
    min: normalizedBox.min.clone(),
    max: normalizedBox.max.clone(),
  };

  return wrapper;
}

/**
 * Load a GLB once (cached by URL) and return a normalized, cloned THREE.Group.
 * @param {string} url
 * @param {number} [targetSize=1]
 * @param {THREE.LoadingManager} [manager]
 * @param {{ alignBottom?: boolean, uniqueMaterials?: boolean, castShadow?: boolean, receiveShadow?: boolean }} [options]
 * @returns {Promise<THREE.Group>}
 */
export function loadNormalizedGLB(url, targetSize = 1, manager, options = {}) {
  if (!glbPromiseCache.has(url)) {
    const loader = createGLTFLoader(manager);
    const promise = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => {
          if (loader._dracoLoader) {
            loader._dracoLoader.dispose();
          }
          resolve(gltf.scene);
        },
        undefined,
        (error) => {
          if (loader._dracoLoader) {
            loader._dracoLoader.dispose();
          }
          glbPromiseCache.delete(url);
          reject(error);
        }
      );
    });
    glbPromiseCache.set(url, promise);
  }

  return glbPromiseCache.get(url).then((rawScene) =>
    normalizeModelClone(rawScene, targetSize, options)
  );
}

/**
 * Clear cached GLB template scenes.
 */
export function clearGLBCache() {
  glbPromiseCache.clear();
}

const TEXTURE_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
];

function disposeMaterial(material) {
  if (!material) return;
  for (const key of TEXTURE_KEYS) {
    const tex = material[key];
    if (tex && typeof tex.dispose === 'function') {
      tex.dispose();
    }
  }
  if (typeof material.dispose === 'function') {
    material.dispose();
  }
}

/**
 * Recursively dispose geometries, materials, and textures in an Object3D subtree.
 * @param {THREE.Object3D | null | undefined} root
 */
export function disposeObject3D(root) {
  if (!root) return;
  root.traverse((obj) => {
    if (obj.geometry && typeof obj.geometry.dispose === 'function') {
      obj.geometry.dispose();
    }
    if (obj.material) {
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          disposeMaterial(mat);
        }
      } else {
        disposeMaterial(obj.material);
      }
    }
  });
}

/**
 * Dispose a Three.js scene and WebGLRenderer cleanly.
 * @param {THREE.WebGLRenderer | null | undefined} renderer
 * @param {THREE.Scene | null | undefined} scene
 * @param {{ loseContext?: boolean }} [options]
 */
export function disposeRenderer(renderer, scene, options = {}) {
  if (scene) {
    disposeObject3D(scene);
    scene.clear();
  }
  if (renderer) {
    try {
      renderer.renderLists?.dispose?.();
      renderer.dispose();
      if (options.loseContext && typeof renderer.forceContextLoss === 'function') {
        renderer.forceContextLoss();
      }
    } catch (err) {
      console.warn('Renderer disposal warning:', err);
    }
  }
}

/**
 * Observe element intersection and document visibility to pause offscreen RAF loops.
 * @param {Element} element
 * @param {(visible: boolean) => void} onChange
 * @returns {() => void} cleanup
 */
export function observeElementVisibility(element, onChange) {
  let inViewport = true;

  const notify = () => {
    onChange(inViewport && !document.hidden);
  };

  let observer = null;
  if ('IntersectionObserver' in window && element) {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === element) {
            inViewport = entry.isIntersecting;
            notify();
          }
        }
      },
      { threshold: 0.01, rootMargin: '80px 0px' }
    );
    observer.observe(element);
  }

  const handleVisibilityChange = () => notify();
  document.addEventListener('visibilitychange', handleVisibilityChange);

  return () => {
    if (observer) observer.disconnect();
    document.removeEventListener('visibilitychange', handleVisibilityChange);
  };
}

/**
 * Create a soft radial glow texture on an offscreen canvas (used for particles/lights).
 * @param {string} [innerColor]
 * @param {string} [outerColor]
 * @param {number} [size]
 * @returns {THREE.CanvasTexture}
 */
export function createSoftGlowTexture(
  innerColor = 'rgba(255, 255, 255, 1)',
  outerColor = 'rgba(255, 255, 255, 0)',
  size = 64
) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.38, innerColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Real MP3 Train Audio Controller for Platform 9¾ Loader
 * Plays assets/sounds/train%20sound.mp3 during the 10s entrance,
 * handles browser autoplay NotAllowedError via #audio-unlock-pill,
 * and syncs mute state with window.__wizardingAudioMuted.
 */
export class TrainAudioController {
  constructor(src = 'assets/sounds/train%20sound.mp3') {
    this.src = src;
    this.audio = null;
    this.enabled = !isWizardingAudioMuted();
    this.blockedByPolicy = false;
    this.fadeTimer = null;
    this._unlockHandler = null;
    this._unlockIgnoreEl = null;
  }

  _ensureAudio() {
    if (this.audio) return this.audio;
    const audio = new Audio(this.src);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0.72;
    this.audio = audio;
    return audio;
  }

  _showUnlockPill(show) {
    const pill = document.getElementById('audio-unlock-pill');
    if (!pill) return;
    pill.hidden = !show;
    pill.classList.toggle('is-visible', show);
    if (show) {
      pill.setAttribute('aria-hidden', 'false');
    } else {
      pill.setAttribute('aria-hidden', 'true');
    }
  }

  _bindUnlockListeners() {
    if (this._unlockHandler) return;
    this._unlockHandler = (event) => {
      if (
        Array.isArray(this._unlockIgnoreEl) &&
        event.target instanceof Element &&
        this._unlockIgnoreEl.some((el) => el && el.contains(event.target))
      ) {
        return;
      }
      if (
        !Array.isArray(this._unlockIgnoreEl) &&
        this._unlockIgnoreEl &&
        event.target instanceof Element &&
        this._unlockIgnoreEl.contains(event.target)
      ) {
        return;
      }
      this._removeUnlockListeners();
      this.blockedByPolicy = false;
      this._showUnlockPill(false);
      if (this.enabled && !isWizardingAudioMuted()) {
        const audio = this._ensureAudio();
        audio.muted = false;
        audio.volume = 0.72;
        if (audio.paused) {
          audio.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', this._unlockHandler, { capture: true, passive: true });
    window.addEventListener('touchstart', this._unlockHandler, { capture: true, passive: true });
    window.addEventListener('keydown', this._unlockHandler, { capture: true, passive: true });
    window.addEventListener('click', this._unlockHandler, { capture: true, passive: true });
    const pill = document.getElementById('audio-unlock-pill');
    if (pill) {
      pill.addEventListener('click', this._unlockHandler);
    }
  }

  _removeUnlockListeners() {
    if (!this._unlockHandler) return;
    window.removeEventListener('pointerdown', this._unlockHandler, { capture: true });
    window.removeEventListener('touchstart', this._unlockHandler, { capture: true });
    window.removeEventListener('keydown', this._unlockHandler, { capture: true });
    window.removeEventListener('click', this._unlockHandler, { capture: true });
    const pill = document.getElementById('audio-unlock-pill');
    if (pill) {
      pill.removeEventListener('click', this._unlockHandler);
    }
    this._unlockHandler = null;
  }

  /**
   * Attempt immediate unmuted autoplay during loader boot; if blocked, start muted
   * playback immediately and unmute on first user interaction via #audio-unlock-pill.
   * @param {Element | Element[] | null} [ignoreToggleEl]
   * @returns {Promise<boolean>}
   */
  async start(ignoreToggleEl = null) {
    this._unlockIgnoreEl = ignoreToggleEl;
    if (isWizardingAudioMuted()) {
      this.enabled = false;
      this._showUnlockPill(false);
      return false;
    }

    this.enabled = true;
    const audio = this._ensureAudio();
    audio.muted = false;
    audio.volume = 0.72;

    try {
      await audio.play();
      this.blockedByPolicy = false;
      this._showUnlockPill(false);
      this._removeUnlockListeners();
      return true;
    } catch {
      // Cold unmuted autoplay blocked: run muted so it's active, then unmute on first gesture
      this.blockedByPolicy = true;
      audio.muted = true;
      audio.play().catch(() => {});
      this._showUnlockPill(true);
      this._bindUnlockListeners();
      return false;
    }
  }

  /**
   * Toggle mute/unmute state (updates window.__wizardingAudioMuted).
   * @returns {boolean} true if sound is now active/unmuted
   */
  toggle() {
    if (this.enabled) {
      this.enabled = false;
      setWizardingAudioMuted(true);
      this._removeUnlockListeners();
      this._showUnlockPill(false);
      if (this.audio) {
        this.audio.muted = true;
        this.audio.pause();
      }
      return false;
    }

    this.enabled = true;
    setWizardingAudioMuted(false);
    this._showUnlockPill(false);
    this._removeUnlockListeners();
    const audio = this._ensureAudio();
    audio.muted = false;
    audio.volume = 0.72;
    audio.play().catch(() => {
      this._showUnlockPill(true);
      this._bindUnlockListeners();
    });
    return true;
  }

  /**
   * Smoothly fade out train sound over ~360ms, or stop immediately.
   * @param {boolean} [immediate=false]
   */
  stop(immediate = false) {
    this._removeUnlockListeners();
    this._showUnlockPill(false);
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (!this.audio) return;

    const audio = this.audio;
    if (immediate || audio.paused || audio.volume <= 0.05) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute('src');
      this.audio = null;
      return;
    }

    this.fadeTimer = window.setInterval(() => {
      if (!audio || audio.volume <= 0.08) {
        if (this.fadeTimer !== null) {
          window.clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        if (this.audio === audio) this.audio = null;
        return;
      }
      audio.volume = Math.max(0, audio.volume - 0.12);
    }, 45);
  }
}
