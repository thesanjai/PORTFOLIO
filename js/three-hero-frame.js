/**
 * Hero 3D Baroque Oval Portrait Frame (#hero-frame-canvas inside #portrait-frame)
 * Renders a compact, realistic Hogwarts-movie-style OVAL 3D baroque portrait frame
 * hugging #portrait-card closely, with a transparent center oval so the living portrait
 * shows cleanly inside.
 * - Multi-tiered carved dark-walnut/ebony & burnished antique-gold oval tube moulding
 * - Sculpted beaded inner gold fillet & baroque acanthus/filigree side scrolls
 * - Crowned top crest medallion with carved scrollwork & faceted glowing emerald cabochon
 * - Subtle bottom filigree finial
 * - RoomEnvironment PMREM + warm flickering candlelight PointLights + subtle cursor tilt
 * - Respects isReducedMotion() and pauses offscreen via observeElementVisibility
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  isReducedMotion,
  isMobileOrLowPower,
  getCappedPixelRatio,
  resolveCanvasElement,
  createSafeRenderer,
  disposeRenderer,
  observeElementVisibility,
} from './three-common.js';

/**
 * Create a closed 3D elliptical curve in the XY plane.
 * @param {number} rx
 * @param {number} ry
 * @param {number} z
 * @param {number} [segments]
 * @returns {THREE.CatmullRomCurve3}
 */
function createOvalCurve(rx, ry, z, segments = 64) {
  const pts = [];
  for (let i = 0; i < segments; i += 1) {
    const theta = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(theta) * rx, Math.sin(theta) * ry, z));
  }
  return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

/**
 * Create a closed oval tube mesh.
 * @param {number} rx
 * @param {number} ry
 * @param {number} z
 * @param {number} tubeRadius
 * @param {THREE.Material} mat
 * @param {boolean} isMobile
 * @returns {THREE.Mesh}
 */
function createOvalMoulding(rx, ry, z, tubeRadius, mat, isMobile) {
  const curve = createOvalCurve(rx, ry, z, isMobile ? 48 : 72);
  const geo = new THREE.TubeGeometry(curve, isMobile ? 56 : 84, tubeRadius, isMobile ? 8 : 12, true);
  return new THREE.Mesh(geo, mat);
}

/**
 * Create a baroque S-scroll curve mesh for crest/side filigree.
 * @param {number} side -1 for left, +1 for right
 * @param {THREE.Material} mat
 * @param {number} [scale]
 * @returns {THREE.Mesh}
 */
function createScrollwork(side, mat, scale = 1) {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.09 * scale, -0.015 * scale, 0.035),
    new THREE.Vector3(side * 0.2 * scale, 0.06 * scale, 0.055),
    new THREE.Vector3(side * 0.32 * scale, 0.015 * scale, 0.045),
    new THREE.Vector3(side * 0.4 * scale, -0.05 * scale, 0.032),
    new THREE.Vector3(side * 0.35 * scale, -0.095 * scale, 0.04),
  ]);
  const geo = new THREE.TubeGeometry(curve, 16, 0.02 * scale, 8, false);
  return new THREE.Mesh(geo, mat);
}

/**
 * Create a sculpted baroque acanthus/filigree side scroll ornament.
 * @param {number} side -1 for left, +1 for right
 * @param {object} mats
 * @returns {THREE.Group}
 */
function createSideFiligree(side, mats) {
  const group = new THREE.Group();

  // Central acanthus medallion
  const back = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.04, 10), mats.ebony);
  back.rotation.x = Math.PI / 2;
  group.add(back);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 8, 16), mats.gold);
  ring.position.z = 0.022;
  group.add(ring);

  const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), mats.darkGold);
  pearl.position.z = 0.032;
  group.add(pearl);

  // Upper and lower curling filigree tendrils hugging the oval
  for (const dirY of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, dirY * 0.04, 0.024),
      new THREE.Vector3(side * 0.048, dirY * 0.11, 0.038),
      new THREE.Vector3(side * 0.012, dirY * 0.2, 0.032),
      new THREE.Vector3(-side * 0.03, dirY * 0.24, 0.022),
    ]);
    const tendril = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.016, 7, false), mats.gold);
    group.add(tendril);
  }

  return group;
}

/**
 * Build the compact 3D baroque oval portrait frame around a transparent oval center.
 * @param {number} rx Inner oval X radius
 * @param {number} ry Inner oval Y radius
 * @param {boolean} isMobile
 * @returns {{ frameGroup: THREE.Group, crestGem: THREE.Mesh }}
 */
function buildOvalBaroqueFrame(rx, ry, isMobile) {
  const frameGroup = new THREE.Group();

  const mats = {
    walnut: new THREE.MeshStandardMaterial({
      color: 0x22150d,
      roughness: 0.44,
      metalness: 0.14,
      envMapIntensity: 0.9,
    }),
    ebony: new THREE.MeshStandardMaterial({
      color: 0x120c08,
      roughness: 0.34,
      metalness: 0.22,
      envMapIntensity: 1.0,
    }),
    gold: new THREE.MeshStandardMaterial({
      color: 0xd4af37,
      roughness: 0.24,
      metalness: 0.9,
      envMapIntensity: 1.4,
    }),
    darkGold: new THREE.MeshStandardMaterial({
      color: 0x9b7a29,
      roughness: 0.36,
      metalness: 0.82,
      envMapIntensity: 1.2,
    }),
    emerald: new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x046c4e,
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.58,
    }),
  };

  // 1. Inner burnished antique-gold fillet bordering the transparent oval opening
  frameGroup.add(createOvalMoulding(rx + 0.015, ry + 0.015, 0.028, 0.024, mats.gold, isMobile));

  // 2. Sculpted beaded inner gold trim (InstancedMesh)
  const beadCount = isMobile ? 48 : 72;
  const beadGeo = new THREE.SphereGeometry(0.014, isMobile ? 6 : 8, isMobile ? 5 : 6);
  const beads = new THREE.InstancedMesh(beadGeo, mats.gold, beadCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < beadCount; i += 1) {
    const theta = (i / beadCount) * Math.PI * 2;
    dummy.position.set(
      Math.cos(theta) * (rx + 0.048),
      Math.sin(theta) * (ry + 0.048),
      0.048
    );
    dummy.updateMatrix();
    beads.setMatrixAt(i, dummy.matrix);
  }
  beads.instanceMatrix.needsUpdate = true;
  frameGroup.add(beads);

  // 3. Mid-tier carved ebony recess
  frameGroup.add(createOvalMoulding(rx + 0.082, ry + 0.082, 0.008, 0.042, mats.ebony, isMobile));

  // 4. Outer carved dark-walnut baroque moulding
  frameGroup.add(createOvalMoulding(rx + 0.132, ry + 0.132, 0.024, 0.056, mats.walnut, isMobile));

  // 5. Outer tarnished-gold edge rim
  frameGroup.add(createOvalMoulding(rx + 0.18, ry + 0.18, 0.028, 0.016, mats.darkGold, isMobile));

  // 6. Baroque acanthus/filigree side scrolls
  for (const side of [-1, 1]) {
    const sideOrnament = createSideFiligree(side, mats);
    sideOrnament.position.set(side * (rx + 0.165), 0, 0.055);
    frameGroup.add(sideOrnament);
  }

  // 7. Crowned top crest medallion with carved scrollwork & faceted glowing emerald cabochon
  const crestGroup = new THREE.Group();
  crestGroup.position.set(0, ry + 0.165, 0.062);
  frameGroup.add(crestGroup);

  const crestBack = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.17, 0.048, 12), mats.ebony);
  crestBack.rotation.x = Math.PI / 2;
  crestGroup.add(crestBack);

  const crestRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 10, 24), mats.gold);
  crestRing.position.z = 0.028;
  crestGroup.add(crestRing);

  const crestCrown = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.11, 6), mats.gold);
  crestCrown.position.set(0, 0.14, 0.026);
  crestGroup.add(crestCrown);

  const crestCrownTip = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), mats.gold);
  crestCrownTip.position.set(0, 0.2, 0.026);
  crestGroup.add(crestCrownTip);

  crestGroup.add(createScrollwork(-1, mats.gold, 0.92));
  crestGroup.add(createScrollwork(1, mats.gold, 0.92));

  const gemBezel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 8, 18), mats.gold);
  gemBezel.scale.set(0.86, 1.12, 1);
  gemBezel.position.z = 0.044;
  crestGroup.add(gemBezel);

  const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.056, 1), mats.emerald);
  crestGem.scale.set(0.84, 1.08, 0.56);
  crestGem.position.z = 0.048;
  crestGroup.add(crestGem);

  // 8. Subtle bottom filigree finial
  const finialGroup = new THREE.Group();
  finialGroup.position.set(0, -(ry + 0.145), 0.055);
  frameGroup.add(finialGroup);

  const finialRing = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.015, 8, 18), mats.gold);
  finialRing.position.z = 0.02;
  finialGroup.add(finialRing);

  const finialDrop = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.085, 6), mats.darkGold);
  finialDrop.rotation.x = Math.PI;
  finialDrop.position.set(0, -0.075, 0.02);
  finialGroup.add(finialDrop);

  const finialGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), mats.emerald);
  finialGem.scale.set(0.88, 1.1, 0.6);
  finialGem.position.z = 0.032;
  finialGroup.add(finialGem);

  finialGroup.add(createScrollwork(-1, mats.darkGold, 0.65));
  finialGroup.add(createScrollwork(1, mats.darkGold, 0.65));

  return { frameGroup, crestGem };
}

/**
 * Initialize the 3D ornate Hogwarts oval portrait frame on #hero-frame-canvas.
 * @returns {{ destroy: () => void }}
 */
export function initHeroFrame3D() {
  const canvas = resolveCanvasElement('hero-frame-canvas', 'hero-frame-canvas');
  if (!canvas) {
    return { destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, {
    alpha: true,
    toneMappingExposure: 1.16,
  });
  if (!renderer) {
    canvas.style.display = 'none';
    return { destroy: () => {} };
  }

  const reduced = isReducedMotion();
  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();

  // RoomEnvironment PMREM for realistic metallic gold & carved walnut reflections
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const pmremTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = pmremTarget.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const getSize = () => {
    const rect = canvas.getBoundingClientRect();
    return {
      width: Math.max(200, Math.round(rect.width) || 340),
      height: Math.max(220, Math.round(rect.height) || 440),
    };
  };

  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(34, initSize.width / initSize.height, 0.1, 30);
  camera.position.set(0, 0.02, 5.2);
  camera.lookAt(0, 0.01, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  // Warm Hogwarts candlelight + emerald crest lighting
  scene.add(new THREE.HemisphereLight(0xffe6b3, 0x101814, 0.55));

  const keyLight = new THREE.DirectionalLight(0xffdfa0, 1.25);
  keyLight.position.set(2.2, 3.4, 4.2);
  scene.add(keyLight);

  const candleLightA = new THREE.PointLight(0xffb347, 1.8, 7.5, 1.4);
  candleLightA.position.set(-1.55, 1.5, 2.2);
  scene.add(candleLightA);

  const candleLightB = new THREE.PointLight(0xffd27d, 1.45, 7.5, 1.4);
  candleLightB.position.set(1.55, -1.2, 2.1);
  scene.add(candleLightB);

  const crestEmeraldLight = new THREE.PointLight(0x10b981, 0.85, 3.5, 1.5);
  crestEmeraldLight.position.set(0, 1.55, 1.1);
  scene.add(crestEmeraldLight);

  const framePivot = new THREE.Group();
  scene.add(framePivot);

  // Compact ~3:4 oval opening hugging #portrait-card closely inside .hero-frame-canvas
  const { frameGroup, crestGem } = buildOvalBaroqueFrame(0.95, 1.27, isMobile);
  framePivot.add(frameGroup);

  const fitCamera = () => {
    const { width, height } = getSize();
    const aspect = width / height;
    camera.aspect = aspect;
    // Fit oval frame + top crest/bottom finial tightly inside the canvas
    const vFovRad = (camera.fov * Math.PI) / 180;
    const neededH = 3.16;
    const neededW = 2.44;
    const distH = neededH / (2 * Math.tan(vFovRad / 2));
    const distW = neededW / (2 * Math.tan(vFovRad / 2) * Math.max(0.4, aspect));
    camera.position.z = Math.max(distH, distW);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(width, height, false);
  };

  fitCamera();
  renderer.render(scene, camera);

  let disposed = false;
  let isVisible = true;
  let rafId = null;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;
  let lastTime = performance.now();

  const onPointerMove = (e) => {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    targetMouseX = (e.clientX / vw) * 2 - 1;
    targetMouseY = (e.clientY / vh) * 2 - 1;
  };

  const onResize = () => {
    if (disposed) return;
    fitCamera();
    renderer.render(scene, camera);
  };

  window.addEventListener('resize', onResize);

  let resizeObserver = null;
  if ('ResizeObserver' in window && canvas.parentElement) {
    resizeObserver = new ResizeObserver(() => onResize());
    resizeObserver.observe(canvas.parentElement);
  }

  if (!reduced) {
    window.addEventListener('pointermove', onPointerMove, { passive: true });
  }

  const tick = (now) => {
    if (disposed || !isVisible || reduced) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    // Candlelight shimmer
    candleLightA.intensity = 1.72 + Math.sin(t * 5.2) * 0.22 + Math.sin(t * 9.7) * 0.1;
    candleLightB.intensity = 1.4 + Math.cos(t * 4.6) * 0.18 + Math.sin(t * 8.1) * 0.09;
    crestEmeraldLight.intensity = 0.8 + Math.sin(t * 2.4) * 0.16;
    crestGem.material.emissiveIntensity = 0.68 + Math.sin(t * 2.4) * 0.18;

    // Subtle 3D cursor tilt
    smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 5);
    smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 5);
    framePivot.rotation.y = smoothMouseX * 0.05;
    framePivot.rotation.x = smoothMouseY * 0.036;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const stopVis = observeElementVisibility(canvas.parentElement || canvas, (visible) => {
    isVisible = visible;
    if (reduced) {
      if (visible && !disposed) renderer.render(scene, camera);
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

  if (!reduced) {
    rafId = window.requestAnimationFrame(tick);
  }

  return {
    destroy: () => {
      if (disposed) return;
      disposed = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      stopVis();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      if (resizeObserver) resizeObserver.disconnect();
      scene.environment = null;
      pmremTarget.dispose();
      disposeRenderer(renderer, scene, { loseContext: true });
    },
  };
}
