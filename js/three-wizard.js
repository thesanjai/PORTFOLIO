/**
 * 3D Hero Wizard Stage & Interactive 3D Sorting Hat
 * - initWizardStage(): Stylized 3D Slytherin wizard with glasses, glowing forehead
 *   lightning scar, flowing robe, and cursor-aimed emberwood-wand.glb with glowing
 *   light trail + click-to-cast emerald/gold spell burst.
 * - initSortingHat3D(): Interactive 3D wizard-hat.glb inside #hat-3d-canvas with
 *   .think() wobble/tilt triggered on #hat-sort-btn click.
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

/**
 * Create a procedural carved wand fallback if emberwood-wand.glb fails to load.
 * Oriented along +Y with handle at y = -0.675 and tip at y = +0.675 (length 1.35).
 */
function createProceduralWandFallback() {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.45,
    metalness: 0.15,
  });
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.28,
    metalness: 0.85,
  });

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.014, 0.04, 1.32, 12),
    woodMat
  );
  group.add(shaft);

  const handleRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.044, 0.009, 8, 16),
    collarMat
  );
  handleRing.rotation.x = Math.PI / 2;
  handleRing.position.y = -0.34;
  group.add(handleRing);

  return group;
}

/**
 * Build stylized 3D Slytherin wizard character with articulated arm & wand pivot.
 */
function buildStylizedWizard(glowTex) {
  const root = new THREE.Group();

  const robeMat = new THREE.MeshStandardMaterial({
    color: 0x0a1612,
    roughness: 0.72,
    metalness: 0.14,
  });
  const cloakMat = new THREE.MeshStandardMaterial({
    color: 0x060d0b,
    roughness: 0.78,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const emeraldTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1a5c3a,
    roughness: 0.42,
    metalness: 0.34,
    emissive: 0x062417,
    emissiveIntensity: 0.45,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xc0c0c0,
    roughness: 0.28,
    metalness: 0.82,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.25,
    metalness: 0.88,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xdab08c,
    roughness: 0.62,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x141318,
    roughness: 0.82,
    metalness: 0.08,
  });

  // Lower Robe Skirt (sways gently)
  const lowerRobe = new THREE.Group();
  const skirtMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.76, 1.55, 22, 1, false),
    robeMat
  );
  skirtMesh.position.y = 0.08;
  lowerRobe.add(skirtMesh);

  const hemTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.75, 0.032, 8, 30),
    emeraldTrimMat
  );
  hemTrim.rotation.x = Math.PI / 2;
  hemTrim.position.y = -0.66;
  lowerRobe.add(hemTrim);
  root.add(lowerRobe);

  // Flowing back Cloak Cape
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.92, -0.2);
  const capeGeo = new THREE.ConeGeometry(0.84, 1.85, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8);
  const capeMesh = new THREE.Mesh(capeGeo, cloakMat);
  capeMesh.position.set(0, -0.82, -0.14);
  capeMesh.rotation.x = 0.14;
  capePivot.add(capeMesh);
  root.add(capePivot);

  // Upper Torso (breathes & turns slightly toward cursor)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.45, 0);
  root.add(torsoPivot);

  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.46, 0.86, 18),
    robeMat
  );
  torsoMesh.position.y = 0.36;
  torsoPivot.add(torsoMesh);

  // Slytherin Lapels & Silver Clasp
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.72, 0.08),
      emeraldTrimMat
    );
    lapel.position.set(side * 0.16, 0.36, 0.36);
    lapel.rotation.z = side * -0.18;
    torsoPivot.add(lapel);
  }

  // Silver & Emerald Sash + Slytherin Crest Medallion
  const sash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.41, 0.43, 0.14, 18),
    emeraldTrimMat
  );
  sash.position.y = 0.04;
  torsoPivot.add(sash);

  const crestMedallion = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    silverMat
  );
  crestMedallion.scale.set(1, 1.25, 0.4);
  crestMedallion.position.set(-0.2, 0.56, 0.4);
  torsoPivot.add(crestMedallion);

  // High Wizard Collar
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.34, 0.24, 18, 1, true, Math.PI * 0.35, Math.PI * 1.3),
    emeraldTrimMat
  );
  collar.position.set(0, 0.82, -0.04);
  torsoPivot.add(collar);

  // Left Relaxed Arm
  const leftArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.78, 12),
    robeMat
  );
  leftArm.position.set(-0.46, 0.42, 0.04);
  leftArm.rotation.z = 0.22;
  torsoPivot.add(leftArm);

  // Head Group (tracks cursor subtly)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.04, 0.02);
  torsoPivot.add(headPivot);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.2, 12),
    skinMat
  );
  neck.position.y = -0.06;
  headPivot.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 18), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.y = 0.16;
  headPivot.add(head);

  // Tousled Dark Hair
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCrown.position.set(0, 0.2, -0.03);
  hairCrown.rotation.x = -0.22;
  headPivot.add(hairCrown);

  const tuftSpecs = [
    [-0.14, 0.38, 0.16, 0.2, 0.12, 0.14, -0.3],
    [0.14, 0.38, 0.16, 0.2, 0.12, 0.14, 0.3],
    [0.0, 0.42, 0.14, 0.18, 0.12, 0.16, 0.08],
  ];
  for (const [x, y, z, sx, sy, sz, rz] of tuftSpecs) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 8), hairMat);
    tuft.position.set(x, y, z);
    tuft.scale.set(sx * 5, sy * 5, sz * 5);
    tuft.rotation.set(0.65, 0, rz);
    headPivot.add(tuft);
  }

  // Round Gold-Rimmed Glasses
  const glassesGroup = new THREE.Group();
  glassesGroup.position.set(0, 0.16, 0.26);
  const lensTintMat = new THREE.MeshStandardMaterial({
    color: 0xbef5e3,
    transparent: true,
    opacity: 0.22,
    roughness: 0.1,
    metalness: 0.2,
  });

  for (const side of [-0.095, 0.095]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0085, 8, 22), goldMat);
    rim.position.x = side;
    glassesGroup.add(rim);

    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.063, 18), lensTintMat);
    lens.position.set(side, 0, -0.002);
    glassesGroup.add(lens);

    // Subtle bright eyes behind lenses
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0x164e38, roughness: 0.2 })
    );
    eye.position.set(side, 0, -0.025);
    glassesGroup.add(eye);
  }

  const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.06, 8), goldMat);
  bridge.rotation.z = Math.PI / 2;
  glassesGroup.add(bridge);
  headPivot.add(glassesGroup);

  // Forehead Lightning Scar Emblem (#ffd86b subtle glow)
  const scarMat = new THREE.MeshBasicMaterial({ color: 0xffd86b });
  const scarGroup = new THREE.Group();
  scarGroup.position.set(0.075, 0.295, 0.245);
  scarGroup.rotation.z = -0.18;

  const seg1 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.042, 0.012), scarMat);
  seg1.position.set(0.008, 0.022, 0);
  seg1.rotation.z = 0.45;
  const seg2 = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.036, 0.012), scarMat);
  seg2.position.set(0, 0, 0);
  seg2.rotation.z = -0.55;
  const seg3 = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.042, 0.012), scarMat);
  seg3.position.set(-0.008, -0.022, 0);
  seg3.rotation.z = 0.45;
  scarGroup.add(seg1, seg2, seg3);

  const scarGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd86b,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scarGlow.scale.set(0.16, 0.16, 1);
  scarGlow.position.z = 0.015;
  scarGroup.add(scarGlow);
  headPivot.add(scarGroup);

  // Pointed Wizard Hat Silhouette (perched back so forehead scar & glasses remain clearly visible)
  const wizardHat = new THREE.Group();
  wizardHat.position.set(0, 0.34, -0.08);
  wizardHat.rotation.x = -0.26;
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.56, 0.03, 24), cloakMat);
  wizardHat.add(hatBrim);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.07, 20), emeraldTrimMat);
  hatBand.position.y = 0.05;
  wizardHat.add(hatBand);
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.68, 20), cloakMat);
  hatCone.position.y = 0.38;
  hatCone.rotation.z = -0.14;
  wizardHat.add(hatCone);
  headPivot.add(wizardHat);

  // Articulated Right Arm -> Elbow -> Hand -> Wand Pivot
  const shoulderPivot = new THREE.Group();
  shoulderPivot.position.set(0.42, 0.68, 0.08);
  torsoPivot.add(shoulderPivot);

  const upperArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.44, 12),
    robeMat
  );
  upperArm.position.set(0.06, -0.16, 0.12);
  upperArm.rotation.set(-0.7, 0, -0.22);
  shoulderPivot.add(upperArm);

  const forearmPivot = new THREE.Group();
  forearmPivot.position.set(0.12, -0.28, 0.28);
  shoulderPivot.add(forearmPivot);

  const sleeve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 0.42, 12),
    robeMat
  );
  sleeve.position.set(0, 0.04, 0.18);
  sleeve.rotation.x = Math.PI / 2 - 0.35;
  forearmPivot.add(sleeve);

  const handMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), skinMat);
  handMesh.position.set(0, 0.1, 0.38);
  forearmPivot.add(handMesh);

  // Wand Pivot at hand
  const wandPivot = new THREE.Group();
  wandPivot.position.set(0, 0.1, 0.38);
  // Tilt wand forward (+Z) and slightly upward (+Y)
  wandPivot.rotation.set(Math.PI * 0.36, 0, -0.12);
  forearmPivot.add(wandPivot);

  // Wand Tip Anchor (local +Y = 1.24 when normalized wand of 1.35 is offset by +0.58)
  const wandTipAnchor = new THREE.Object3D();
  wandTipAnchor.position.set(0, 1.24, 0);
  wandPivot.add(wandTipAnchor);

  const tipOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 14, 14),
    new THREE.MeshBasicMaterial({ color: 0xffeaa0 })
  );
  wandTipAnchor.add(tipOrb);

  const tipHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  tipHalo.scale.set(0.58, 0.58, 1);
  wandTipAnchor.add(tipHalo);

  const wandLight = new THREE.PointLight(0x34d399, 3.6, 5.5, 1.6);
  wandTipAnchor.add(wandLight);

  return {
    root,
    lowerRobe,
    capePivot,
    torsoPivot,
    headPivot,
    shoulderPivot,
    forearmPivot,
    wandPivot,
    wandTipAnchor,
    tipOrb,
    tipHalo,
    wandLight,
    scarGlow,
  };
}

/**
 * Initialize the Full-Viewport Free-Roaming Ghost Wizard on #wizard-ghost-canvas.
 * Floats gracefully along open viewport margins like a Hogwarts ghost, turns head
 * & wand toward the cursor, leaves a glowing wand trail, and casts sparks on click.
 * @returns {{ castSpell: () => void, destroy: () => void }}
 */
export function initWizardStage() {
  const stageEl = document.getElementById('hero-wizard-stage');
  const canvas =
    resolveCanvasElement('wizard-ghost-canvas', 'wizard-ghost-canvas') ||
    resolveCanvasElement('hero-wizard-canvas', 'hero-wizard-canvas');

  if (!canvas) {
    return { castSpell: () => {}, destroy: () => {} };
  }

  if (isReducedMotion()) {
    canvas.style.display = 'none';
    if (stageEl) {
      stageEl.setAttribute('data-wizard-fallback', 'reduced-motion');
    }
    return { castSpell: () => {}, destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.18 });
  if (!renderer) {
    canvas.style.display = 'none';
    if (stageEl) stageEl.setAttribute('data-wizard-fallback', 'no-webgl');
    return { castSpell: () => {}, destroy: () => {} };
  }

  const isMobile = isMobileOrLowPower();
  const isFullViewport = canvas.id === 'wizard-ghost-canvas';
  const scene = new THREE.Scene();

  const getSize = () => {
    if (isFullViewport) {
      return {
        width: Math.max(1, window.innerWidth),
        height: Math.max(1, window.innerHeight),
      };
    }
    const rect = (stageEl || canvas).getBoundingClientRect();
    return {
      width: Math.max(220, Math.round(rect.width) || 360),
      height: Math.max(260, Math.round(rect.height) || 440),
    };
  };

  const initialSize = getSize();
  const camera = new THREE.PerspectiveCamera(40, initialSize.width / initialSize.height, 0.1, 50);
  camera.position.set(0, 0.3, isFullViewport ? 9.2 : 4.15);
  camera.lookAt(0, isFullViewport ? 0 : 0.88, 0);
  renderer.setSize(initialSize.width, initialSize.height, false);

  // Ethereal Hogwarts Ghost Lighting
  const hemi = new THREE.HemisphereLight(0xa7f3d0, 0x091611, 1.05);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe2a3, 1.35);
  keyLight.position.set(2.5, 4.2, 4.5);
  scene.add(keyLight);

  const emeraldRim = new THREE.DirectionalLight(0x34d399, 1.35);
  emeraldRim.position.set(-3.2, 2.1, -2.5);
  scene.add(emeraldRim);

  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const wizard = buildStylizedWizard(glowTex);

  // Give the roaming wizard an ethereal semi-translucent Hogwarts ghost sheen & aura
  wizard.root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mat = obj.material;
    if (mat.color && mat.color.getHex() !== 0xffd86b) {
      mat.transparent = true;
      mat.opacity = isFullViewport ? 0.88 : 1;
      if ('emissive' in mat && mat.emissive.getHex() === 0x000000) {
        mat.emissive = new THREE.Color(0x09291e);
        mat.emissiveIntensity = 0.28;
      }
    }
  });

  const ghostAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  ghostAura.scale.set(2.8, 3.2, 1);
  ghostAura.position.set(0, 0.45, -0.35);
  wizard.root.add(ghostAura);

  const ghostScaler = isFullViewport ? (isMobile ? 0.46 : 0.72) : 1;
  wizard.root.scale.setScalar(ghostScaler);
  wizard.root.position.set(isFullViewport ? 3.2 : -0.08, isFullViewport ? 0.4 : 0.18, 0);
  scene.add(wizard.root);

  // Load real emberwood-wand.glb at hand pivot (graceful procedural fallback on failure)
  let wandHolder = createProceduralWandFallback();
  wandHolder.position.y = 0.58;
  wizard.wandPivot.add(wandHolder);

  let disposed = false;
  loadNormalizedGLB('assets/models/emberwood-wand.glb', 1.35)
    .then((glbWand) => {
      if (disposed) return;
      wizard.wandPivot.remove(wandHolder);
      glbWand.position.y = 0.58;
      wandHolder = glbWand;
      wizard.wandPivot.add(wandHolder);
    })
    .catch(() => {
      // Keep procedural wand fallback cleanly
    });

  // Glowing Wand Light Trail (THREE.Line with per-vertex fade)
  const trailLength = isMobile ? 18 : 30;
  const trailPositions = new Float32Array(trailLength * 3);
  const trailColors = new Float32Array(trailLength * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const trailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  trailLine.frustumCulled = false;
  scene.add(trailLine);

  const trailHistory = [];
  const tipWorld = new THREE.Vector3();

  // Ambient floating magic dust motes following near the ghost wizard
  const ambientCount = isMobile ? 20 : 48;
  const ambientPos = new Float32Array(ambientCount * 3);
  const ambientSeed = [];
  for (let i = 0; i < ambientCount; i += 1) {
    ambientPos[i * 3] = (Math.random() - 0.5) * 3.0;
    ambientPos[i * 3 + 1] = -0.6 + Math.random() * 2.6;
    ambientPos[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
    ambientSeed.push(Math.random() * Math.PI * 2);
  }
  const ambientGeo = new THREE.BufferGeometry();
  ambientGeo.setAttribute('position', new THREE.BufferAttribute(ambientPos, 3));
  const ambientPoints = new THREE.Points(
    ambientGeo,
    new THREE.PointsMaterial({
      map: glowTex,
      color: 0xa7f3d0,
      size: 0.095,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  wizard.root.add(ambientPoints);

  // Click-to-cast Burst Particles (Golden + Emerald)
  const burstCount = isMobile ? 28 : 64;
  const burstPos = new Float32Array(burstCount * 3);
  const burstCol = new Float32Array(burstCount * 3);
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  burstGeo.setAttribute('color', new THREE.BufferAttribute(burstCol, 3));
  const burstPoints = new THREE.Points(
    burstGeo,
    new THREE.PointsMaterial({
      map: glowTex,
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  burstPoints.frustumCulled = false;
  scene.add(burstPoints);

  const sparks = Array.from({ length: burstCount }, () => ({
    active: false,
    age: 0,
    life: 0.9,
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    r: 1,
    g: 0.85,
    b: 0.4,
  }));

  let flickEnergy = 0;

  function castSpell() {
    if (disposed) return;
    flickEnergy = 1;
    wizard.wandTipAnchor.getWorldPosition(tipWorld);

    for (let i = 0; i < burstCount; i += 1) {
      const s = sparks[i];
      s.active = true;
      s.age = 0;
      s.life = 0.65 + Math.random() * 0.55;
      s.x = tipWorld.x;
      s.y = tipWorld.y;
      s.z = tipWorld.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 1.25 + Math.random() * 2.6;
      s.vx = Math.sin(phi) * Math.cos(theta) * speed;
      s.vy = Math.abs(Math.cos(phi)) * speed * 0.8 + 0.35;
      s.vz = Math.sin(phi) * Math.sin(theta) * speed * 0.85 + 0.4;

      if (i % 2 === 0) {
        s.r = 1.0;
        s.g = 0.85;
        s.b = 0.42;
      } else {
        s.r = 0.2;
        s.g = 0.86;
        s.b = 0.62;
      }
    }
  }

  // Pointer aiming & window click casting
  let pointerWorldX = 0;
  let pointerWorldY = 0;
  let aimX = 0;
  let aimY = 0;
  let lastPointerMove = 0;
  let targetScrollY = window.scrollY || 0;
  let smoothScrollY = targetScrollY;

  const handlePointerMove = (event) => {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    const ndcX = (event.clientX / vw) * 2 - 1;
    const ndcY = -((event.clientY / vh) * 2 - 1);

    const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const halfW = halfH * camera.aspect;
    pointerWorldX = ndcX * halfW;
    pointerWorldY = ndcY * halfH;
    lastPointerMove = performance.now();
  };

  const handleWindowScroll = () => {
    targetScrollY = window.scrollY || 0;
  };

  const handleWindowClick = (event) => {
    if (event.target instanceof Element && event.target.closest('#theme-rope-stage')) {
      return;
    }
    castSpell();
  };

  window.addEventListener('pointermove', handlePointerMove, { passive: true });
  window.addEventListener('scroll', handleWindowScroll, { passive: true });
  window.addEventListener('pointerdown', handleWindowClick);

  const handleResize = () => {
    if (disposed) return;
    const { width, height } = getSize();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(width, height, false);
    if (isFullViewport) {
      const s = window.innerWidth < 1100 ? 0.46 : 0.72;
      wizard.root.scale.setScalar(s);
    }
  };
  window.addEventListener('resize', handleResize);

  let isVisible = true;
  let rafId = null;
  let lastTime = performance.now();
  const targetWizardPos = new THREE.Vector3(
    isFullViewport ? 3.2 : -0.08,
    isFullViewport ? 0.4 : 0.18,
    0
  );

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    smoothScrollY += (targetScrollY - smoothScrollY) * Math.min(1, dt * 5);

    if (isFullViewport) {
      const halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
      const halfW = halfH * camera.aspect;
      const scrollRatio = smoothScrollY / Math.max(800, window.innerHeight);

      if (window.innerWidth >= 1100) {
        // Figure-8 / margin-dwelling Hogwarts ghost flight path avoiding central text
        const orbitPhase = t * 0.24 + scrollRatio * 1.45;
        const rawSide = Math.sin(orbitPhase);
        const ghostX = Math.tanh(rawSide * 2.1) * halfW * 0.85;
        const crossingLift = (1 - Math.min(1, Math.abs(rawSide) * 1.5)) * 0.52 * halfH;
        const marginBob = Math.sin(orbitPhase * 2) * halfH * 0.42;
        const ghostY = (rawSide >= 0 ? marginBob : -marginBob) + (Math.cos(orbitPhase) >= 0 ? crossingLift : -crossingLift) * 0.45;
        targetWizardPos.set(
          ghostX,
          Math.max(-halfH * 0.72, Math.min(halfH * 0.68, ghostY)),
          Math.cos(orbitPhase * 2) * 0.55
        );
        wizard.root.position.lerp(targetWizardPos, Math.min(1, dt * 4.5));
        wizard.root.rotation.y += (-wizard.root.position.x * 0.12 - wizard.root.rotation.y) * Math.min(1, dt * 5);
      } else {
        // Compact mobile corner float so text remains 100% readable
        targetWizardPos.set(
          halfW * 0.7,
          -halfH * 0.62 + Math.sin(t * 1.2) * 0.24,
          0
        );
        wizard.root.position.lerp(targetWizardPos, Math.min(1, dt * 5));
        wizard.root.rotation.y = -0.25;
      }
    }

    // Aim head & wand smoothly toward cursor relative to current wizard position
    const pointerRecent = now - lastPointerMove < 3000;
    const relX = pointerRecent
      ? Math.max(-1.2, Math.min(1.2, (pointerWorldX - wizard.root.position.x) * 0.35))
      : Math.sin(t * 0.9) * 0.45;
    const relY = pointerRecent
      ? Math.max(-1.0, Math.min(1.0, (pointerWorldY - wizard.root.position.y) * 0.35))
      : Math.sin(t * 1.4) * 0.22 + 0.1;

    aimX += (relX - aimX) * Math.min(1, dt * 6.5);
    aimY += (relY - aimY) * Math.min(1, dt * 6.5);
    flickEnergy = Math.max(0, flickEnergy - dt * 2.8);

    // Subtle breathing, robe sway, and cursor aiming
    wizard.torsoPivot.position.y = 0.45 + Math.sin(t * 1.8) * 0.025;
    wizard.torsoPivot.rotation.y = aimX * 0.28;
    wizard.lowerRobe.rotation.z = Math.sin(t * 1.1) * 0.04;
    wizard.capePivot.rotation.x = 0.06 + Math.sin(t * 1.7) * 0.065;
    wizard.headPivot.rotation.y = aimX * 0.32;
    wizard.headPivot.rotation.x = -aimY * 0.16;

    wizard.shoulderPivot.rotation.y = aimX * 0.5;
    wizard.shoulderPivot.rotation.x = -aimY * 0.38 - flickEnergy * 0.42;
    wizard.forearmPivot.rotation.y = aimX * 0.28;
    wizard.forearmPivot.rotation.x = -aimY * 0.22 + Math.sin(t * 2.3) * 0.06 + flickEnergy * 0.55;

    // Wand tip orb, ghost aura & scar pulse
    const glowPulse = 1 + Math.sin(t * 4.2) * 0.15 + flickEnergy * 0.9;
    wizard.tipHalo.scale.setScalar(0.58 * glowPulse);
    wizard.wandLight.intensity = 3.2 + flickEnergy * 4.5 + Math.sin(t * 5) * 0.4;
    wizard.scarGlow.material.opacity = 0.45 + Math.sin(t * 2.8) * 0.18;
    ghostAura.material.opacity = 0.22 + Math.sin(t * 1.9) * 0.06;

    // Update Wand Light Trail (reset on large jump so trail stays cleanly around wand tip)
    wizard.root.updateMatrixWorld(true);
    wizard.wandTipAnchor.getWorldPosition(tipWorld);
    if (trailHistory.length > 0 && tipWorld.distanceTo(trailHistory[0]) > 0.9) {
      trailHistory.length = 0;
    }
    trailHistory.unshift(tipWorld.clone());
    if (trailHistory.length > trailLength) trailHistory.pop();

    for (let i = 0; i < trailLength; i += 1) {
      const pt = trailHistory[Math.min(i, trailHistory.length - 1)] || tipWorld;
      trailPositions[i * 3] = pt.x;
      trailPositions[i * 3 + 1] = pt.y;
      trailPositions[i * 3 + 2] = pt.z;

      const fade = Math.max(0, 1 - i / trailLength);
      trailColors[i * 3] = fade * (0.28 + flickEnergy * 0.72);
      trailColors[i * 3 + 1] = fade * 0.94;
      trailColors[i * 3 + 2] = fade * (0.68 - flickEnergy * 0.22);
    }
    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;

    // Update ambient dust motes around ghost
    for (let i = 0; i < ambientCount; i += 1) {
      const seed = ambientSeed[i];
      ambientPos[i * 3 + 1] += dt * 0.2;
      ambientPos[i * 3] += Math.sin(t * 0.9 + seed) * dt * 0.09;
      if (ambientPos[i * 3 + 1] > 2.2) {
        ambientPos[i * 3 + 1] = -0.65;
      }
    }
    ambientGeo.attributes.position.needsUpdate = true;

    // Update click burst sparks
    for (let i = 0; i < burstCount; i += 1) {
      const s = sparks[i];
      if (!s.active) {
        burstPos[i * 3 + 1] = -99;
        continue;
      }
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        burstPos[i * 3 + 1] = -99;
        continue;
      }
      const k = 1 - s.age / s.life;
      s.vy -= 1.8 * dt;
      s.vx *= 0.97;
      s.vz *= 0.97;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;

      burstPos[i * 3] = s.x;
      burstPos[i * 3 + 1] = s.y;
      burstPos[i * 3 + 2] = s.z;
      burstCol[i * 3] = s.r * k;
      burstCol[i * 3 + 1] = s.g * k;
      burstCol[i * 3 + 2] = s.b * k;
    }
    burstGeo.attributes.position.needsUpdate = true;
    burstGeo.attributes.color.needsUpdate = true;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const stopVisibilityWatch = isFullViewport
    ? (() => {
        const onVis = () => {
          isVisible = !document.hidden;
          if (isVisible && !disposed && rafId === null) {
            lastTime = performance.now();
            rafId = window.requestAnimationFrame(tick);
          } else if (!isVisible && rafId !== null) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
          }
        };
        document.addEventListener('visibilitychange', onVis);
        return () => document.removeEventListener('visibilitychange', onVis);
      })()
    : observeElementVisibility(stageEl || canvas, (visible) => {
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
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    stopVisibilityWatch();
    window.removeEventListener('pointermove', handlePointerMove);
    window.removeEventListener('scroll', handleWindowScroll);
    window.removeEventListener('pointerdown', handleWindowClick);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('pagehide', destroy);
    glowTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { castSpell, destroy };
}

/**
 * Mount interactive 3D Sorting Hat (assets/models/wizard-hat.glb) inside #hat-3d-canvas.
 * @returns {{ think: (durationMs?: number) => void, destroy: () => void }}
 */
export function initSortingHat3D() {
  const hatWrap = document.getElementById('hat-svg-wrap');
  const sortBtn = document.getElementById('hat-sort-btn');
  const canvas = resolveCanvasElement('hat-3d-canvas', 'hat-3d-canvas');

  if (!canvas) {
    return { think: () => {}, destroy: () => {} };
  }

  if (isReducedMotion()) {
    return { think: () => {}, destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.18 });
  if (!renderer) {
    return { think: () => {}, destroy: () => {} };
  }

  const scene = new THREE.Scene();
  const getSize = () => {
    const rect = canvas.getBoundingClientRect();
    return {
      width: Math.max(180, Math.round(rect.width) || 260),
      height: Math.max(180, Math.round(rect.height) || 240),
    };
  };
  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(36, initSize.width / initSize.height, 0.1, 30);
  camera.position.set(0, 0.42, 3.2);
  camera.lookAt(0, 0.02, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  const hemi = new THREE.HemisphereLight(0xffebc2, 0x101c16, 1.05);
  scene.add(hemi);

  const warmKey = new THREE.DirectionalLight(0xffd88a, 1.65);
  warmKey.position.set(2.4, 3.6, 2.8);
  scene.add(warmKey);

  const emeraldGlow = new THREE.PointLight(0x10b981, 1.2, 6, 1.5);
  emeraldGlow.position.set(-1.3, 0.5, 1.6);
  scene.add(emeraldGlow);

  const hatPivot = new THREE.Group();
  scene.add(hatPivot);

  let disposed = false;
  let hatLoaded = false;

  loadNormalizedGLB('assets/models/wizard-hat.glb', 1.78)
    .then((hatModel) => {
      if (disposed) return;
      hatModel.rotation.y = -0.25;
      hatPivot.add(hatModel);
      hatLoaded = true;
      if (hatWrap) {
        hatWrap.classList.add('has-3d-hat');
        const fallbackSvg = hatWrap.querySelector(':scope > svg');
        if (fallbackSvg) fallbackSvg.style.display = 'none';
      }
    })
    .catch((err) => {
      console.warn('Could not load wizard-hat.glb; keeping SVG hat fallback.', err);
    });

  let thinkUntil = 0;
  let hoverX = 0;
  let hoverY = 0;

  function think(durationMs = 1750) {
    thinkUntil = performance.now() + durationMs;
  }

  const onSortClick = () => think(1750);
  if (sortBtn) {
    sortBtn.addEventListener('click', onSortClick);
  }

  const onPointerMove = (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    hoverX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    hoverY = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  };
  const onPointerLeave = () => {
    hoverX = 0;
    hoverY = 0;
  };

  canvas.addEventListener('pointermove', onPointerMove, { passive: true });
  canvas.addEventListener('pointerleave', onPointerLeave);

  const onResize = () => {
    if (disposed) return;
    const { width, height } = getSize();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(width, height, false);
  };
  window.addEventListener('resize', onResize);

  let isVisible = true;
  let rafId = null;

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }
    const t = now * 0.001;
    const isThinking = now < thinkUntil;

    if (hatLoaded) {
      if (isThinking) {
        // Animated Sorting Hat wobble, tilt, and emerald glow surge
        hatPivot.rotation.z = Math.sin(t * 14.5) * 0.17;
        hatPivot.rotation.x = Math.cos(t * 11.2) * 0.13;
        hatPivot.rotation.y = Math.sin(t * 6.5) * 0.35;
        hatPivot.position.y = Math.abs(Math.sin(t * 9.5)) * 0.09;
        emeraldGlow.intensity = 2.8 + Math.sin(t * 16) * 0.9;
      } else {
        hatPivot.rotation.z += (hoverX * -0.14 + Math.sin(t * 1.4) * 0.04 - hatPivot.rotation.z) * 0.08;
        hatPivot.rotation.x += (hoverY * 0.1 + Math.cos(t * 1.1) * 0.03 - hatPivot.rotation.x) * 0.08;
        hatPivot.rotation.y += (hoverX * 0.32 + Math.sin(t * 0.7) * 0.16 - hatPivot.rotation.y) * 0.08;
        hatPivot.position.y += (Math.sin(t * 1.8) * 0.04 - hatPivot.position.y) * 0.08;
        emeraldGlow.intensity += (1.15 - emeraldGlow.intensity) * 0.08;
      }
      renderer.render(scene, camera);
    }

    rafId = window.requestAnimationFrame(tick);
  };

  const stopVis = observeElementVisibility(hatWrap || canvas, (visible) => {
    isVisible = visible;
    if (visible && !disposed && rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    } else if (!visible && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  });

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    stopVis();
    if (sortBtn) sortBtn.removeEventListener('click', onSortClick);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { think, destroy };
}
