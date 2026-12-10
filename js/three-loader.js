/**
 * Platform 9¾ Cinematic 3D Hogwarts Express Loader
 * - Plays on EVERY browser reload (skipped immediately only when
 *   prefers-reduced-motion: reduce is active).
 * - 10-second cinematic Hogwarts Express steam locomotive on curved misty moonlit track.
 * - Real MP3 audio playback of assets/sounds/train%20sound.mp3 with
 *   #audio-unlock-pill fallback if autoplay is blocked and #loader-sound-toggle.
 */

import * as THREE from 'three';
import {
  isReducedMotion,
  isMobileOrLowPower,
  getCappedPixelRatio,
  resolveCanvasElement,
  createSafeRenderer,
  disposeRenderer,
  createSoftGlowTexture,
  TrainAudioController,
  isWizardingAudioMuted,
} from './three-common.js';

const CINEMATIC_DURATION_MS = 10000;

/**
 * Create a procedural spoked locomotive wheel with steel tire and counterweight.
 * @param {number} radius
 * @param {number} spokes
 * @param {THREE.Material} hubMat
 * @param {THREE.Material} tireMat
 * @returns {THREE.Group}
 */
function createSpokedWheel(radius, spokes, hubMat, tireMat) {
  const wheel = new THREE.Group();

  const tire = new THREE.Mesh(
    new THREE.TorusGeometry(radius, radius * 0.11, 10, 28),
    tireMat
  );
  tire.rotation.y = Math.PI / 2;
  wheel.add(tire);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.24, radius * 0.24, 0.14, 16),
    hubMat
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  const spokeGeo = new THREE.CylinderGeometry(radius * 0.038, radius * 0.038, radius * 1.84, 6);
  for (let i = 0; i < spokes; i += 1) {
    const spoke = new THREE.Mesh(spokeGeo, hubMat);
    spoke.rotation.x = (i / spokes) * Math.PI;
    wheel.add(spoke);
  }

  return wheel;
}

/**
 * Build the procedural Hogwarts Express Locomotive + Tender with animated rods.
 */
function buildHogwartsExpress(glowTex) {
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0x7c1118,
    roughness: 0.34,
    metalness: 0.42,
  });
  const darkCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x560a10,
    roughness: 0.42,
    metalness: 0.35,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x151820,
    roughness: 0.56,
    metalness: 0.68,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x8f98a6,
    roughness: 0.28,
    metalness: 0.88,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.26,
    metalness: 0.86,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x0d0f14,
    roughness: 0.85,
    metalness: 0.18,
  });
  const glassWarmMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
  });

  // 1. Engine group (faces +Z forward)
  const engine = new THREE.Group();

  // Chassis & running board
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.26, 6.2), ironMat);
  chassis.position.set(0, 0.72, 0);
  engine.add(chassis);

  const runningBoard = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.08, 6.35), ironMat);
  runningBoard.position.set(0, 0.94, 0.02);
  engine.add(runningBoard);

  // Front buffer beam & twin spring buffers
  const bufferBeam = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.34, 0.2), crimsonMat);
  bufferBeam.position.set(0, 0.74, 3.18);
  engine.add(bufferBeam);

  for (const side of [-0.56, 0.56]) {
    const bufferStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 0.28, 12),
      ironMat
    );
    bufferStem.rotation.x = Math.PI / 2;
    bufferStem.position.set(side, 0.74, 3.36);
    engine.add(bufferStem);

    const bufferHead = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.06, 14),
      steelMat
    );
    bufferHead.rotation.x = Math.PI / 2;
    bufferHead.position.set(side, 0.74, 3.5);
    engine.add(bufferHead);
  }

  // Main cylindrical crimson boiler
  const boiler = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.68, 3.15, 24),
    crimsonMat
  );
  boiler.rotation.x = Math.PI / 2;
  boiler.position.set(0, 1.62, 0.45);
  engine.add(boiler);

  // Brass boiler bands
  for (const bz of [-0.65, 0.15, 0.95, 1.72]) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.695, 0.695, 0.055, 24),
      brassMat
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(0, 1.62, bz);
    engine.add(band);
  }

  // Charcoal smokebox at front
  const smokebox = new THREE.Mesh(
    new THREE.CylinderGeometry(0.69, 0.69, 1.05, 24),
    ironMat
  );
  smokebox.rotation.x = Math.PI / 2;
  smokebox.position.set(0, 1.62, 2.52);
  engine.add(smokebox);

  // Smokebox door + brass dart lock + 5972 plaque
  const smokeDoor = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.35),
    ironMat
  );
  smokeDoor.rotation.x = Math.PI / 2;
  smokeDoor.scale.set(1, 0.35, 1);
  smokeDoor.position.set(0, 1.62, 2.98);
  engine.add(smokeDoor);

  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.18, 0.05), brassMat);
  plaque.position.set(0, 1.98, 3.06);
  engine.add(plaque);

  // Chimney stack + flared brass lip
  const chimney = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.19, 0.72, 16),
    ironMat
  );
  chimney.position.set(0, 2.56, 2.54);
  engine.add(chimney);

  const chimneyRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.045, 10, 18),
    brassMat
  );
  chimneyRim.rotation.x = Math.PI / 2;
  chimneyRim.position.set(0, 2.91, 2.54);
  engine.add(chimneyRim);

  // Brass steam dome & safety valve
  const steamDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    brassMat
  );
  steamDome.scale.set(1, 1.18, 1);
  steamDome.position.set(0, 2.28, 0.85);
  engine.add(steamDome);

  const safetyValve = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.28, 12),
    brassMat
  );
  safetyValve.position.set(0, 2.38, -0.35);
  engine.add(safetyValve);

  // Engineer Cab
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(1.62, 1.48, 1.85), crimsonMat);
  cabBody.position.set(0, 1.72, -1.98);
  engine.add(cabBody);

  const cabTrim = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.12, 1.88), brassMat);
  cabTrim.position.set(0, 1.1, -1.98);
  engine.add(cabTrim);

  const cabRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 2.02, 16, 1, false, -Math.PI * 0.34, Math.PI * 0.68),
    darkCrimsonMat
  );
  cabRoof.rotation.z = Math.PI / 2;
  cabRoof.rotation.y = Math.PI / 2;
  cabRoof.scale.set(1, 0.42, 1);
  cabRoof.position.set(0, 2.28, -2.02);
  engine.add(cabRoof);

  // Cab side windows + warm flickering firebox glow
  for (const side of [-0.82, 0.82]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.44), glassWarmMat);
    win.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    win.position.set(side, 2.02, -1.92);
    engine.add(win);
  }

  const fireboxLight = new THREE.PointLight(0xff7626, 4.2, 8.5, 1.8);
  fireboxLight.position.set(0, 1.55, -2.1);
  engine.add(fireboxLight);

  // Headlamp + SpotLight + volumetric beam cone
  const headlampHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.18, 0.26, 14),
    brassMat
  );
  headlampHousing.rotation.x = Math.PI / 2;
  headlampHousing.position.set(0, 1.18, 3.16);
  engine.add(headlampHousing);

  const headlampLens = new THREE.Mesh(
    new THREE.CircleGeometry(0.14, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff1c4 })
  );
  headlampLens.position.set(0, 1.18, 3.3);
  engine.add(headlampLens);

  const headlampHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffdf8e,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  headlampHalo.scale.set(1.5, 1.5, 1);
  headlampHalo.position.set(0, 1.18, 3.34);
  engine.add(headlampHalo);

  const beamGeo = new THREE.ConeGeometry(2.6, 15, 24, 1, true);
  beamGeo.translate(0, -7.5, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a0,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const headlampBeam = new THREE.Mesh(beamGeo, beamMat);
  headlampBeam.position.set(0, 1.18, 3.3);
  engine.add(headlampBeam);

  const spotLight = new THREE.SpotLight(0xffe4a0, 26, 42, Math.PI / 6, 0.65, 1.3);
  spotLight.position.set(0, 1.24, 3.25);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0, 0.25, 16);
  engine.add(spotTarget);
  spotLight.target = spotTarget;
  engine.add(spotLight);

  // Steam Cylinders & Pistons
  for (const side of [-0.79, 0.79]) {
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.92, 16),
      ironMat
    );
    cyl.rotation.x = Math.PI / 2;
    cyl.position.set(side, 0.66, 2.28);
    engine.add(cyl);
  }

  // Wheels + Connecting Rods
  const driveZ = [-1.45, 0.0, 1.45];
  const driveRadius = 0.68;
  const driveWheels = [];
  const bogieWheels = [];

  for (const wz of driveZ) {
    for (const side of [-0.62, 0.62]) {
      const wheel = createSpokedWheel(driveRadius, 10, darkCrimsonMat, steelMat);
      wheel.position.set(side, driveRadius, wz);
      engine.add(wheel);
      driveWheels.push(wheel);
    }
  }

  for (const wz of [2.15, 2.85]) {
    for (const side of [-0.58, 0.58]) {
      const wheel = createSpokedWheel(0.36, 8, ironMat, steelMat);
      wheel.position.set(side, 0.36, wz);
      engine.add(wheel);
      bogieWheels.push(wheel);
    }
  }

  // Left & Right Coupling Rods + Piston Rods
  const sideRods = [];
  const pistonRods = [];
  for (const side of [-0.74, 0.74]) {
    const couplingRod = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 3.05), steelMat);
    couplingRod.position.set(side, driveRadius, 0);
    engine.add(couplingRod);
    sideRods.push({ mesh: couplingRod, baseX: side, baseY: driveRadius, baseZ: 0 });

    const pistonRod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.35, 8), steelMat);
    pistonRod.rotation.x = Math.PI / 2;
    pistonRod.position.set(side * 1.03, driveRadius, 1.5);
    engine.add(pistonRod);
    pistonRods.push({ mesh: pistonRod, baseX: side * 1.03, baseY: driveRadius, baseZ: 1.5 });
  }

  // Chimney world-space anchor for steam particle emission
  const chimneyEmitter = new THREE.Object3D();
  chimneyEmitter.position.set(0, 2.98, 2.54);
  engine.add(chimneyEmitter);

  // 2. Coal Tender
  const tender = new THREE.Group();
  const tenderFrame = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.24, 3.7), ironMat);
  tenderFrame.position.set(0, 0.68, 0);
  tender.add(tenderFrame);

  const tenderBody = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.05, 3.55), crimsonMat);
  tenderBody.position.set(0, 1.32, 0);
  tender.add(tenderBody);

  const tenderTrim = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.08, 3.6), brassMat);
  tenderTrim.position.set(0, 1.82, 0);
  tender.add(tenderTrim);

  // Mounded coal pile
  const coalPile = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), coalMat);
  coalPile.scale.set(0.75, 0.42, 1.55);
  coalPile.position.set(0, 1.82, 0.15);
  tender.add(coalPile);

  const tenderWheels = [];
  for (const wz of [-1.15, 0, 1.15]) {
    for (const side of [-0.6, 0.6]) {
      const wheel = createSpokedWheel(0.42, 8, ironMat, steelMat);
      wheel.position.set(side, 0.42, wz);
      tender.add(wheel);
      tenderWheels.push(wheel);
    }
  }

  return {
    engine,
    tender,
    chimneyEmitter,
    fireboxLight,
    headlampBeam,
    driveWheels,
    bogieWheels,
    tenderWheels,
    sideRods,
    pistonRods,
    driveRadius,
  };
}

/**
 * Build curved track, ballast, sleepers, moonlit hills, moon & starfield.
 */
function buildLandscapeAndTrack(scene, glowTex, isMobile) {
  const trackCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-22, 0, -72),
    new THREE.Vector3(-12, 0, -44),
    new THREE.Vector3(-3, 0, -18),
    new THREE.Vector3(2.8, 0, 6),
    new THREE.Vector3(11.5, 0, 32),
  ]);

  // Ground plane
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x090e1a,
    roughness: 0.95,
    metalness: 0.05,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.08;
  scene.add(ground);

  // Rolling moonlit hills
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x0c1424,
    roughness: 0.92,
    metalness: 0.06,
  });
  const hillSpecs = [
    [-26, -4, -36, 22, 11, 26],
    [24, -4, -32, 20, 10, 28],
    [-32, -5, -8, 18, 9, 24],
    [28, -5, 4, 20, 8.5, 22],
    [-8, -6, -78, 36, 14, 24],
  ];
  for (const [x, y, z, sx, sy, sz] of hillSpecs) {
    const hill = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hillMat);
    hill.scale.set(sx, sy, sz);
    hill.position.set(x, y, z);
    scene.add(hill);
  }

  // Ballast bed along curve
  const ballastGeo = new THREE.TubeGeometry(trackCurve, 90, 1.35, 8, false);
  ballastGeo.scale(1, 0.14, 1);
  const ballastMat = new THREE.MeshStandardMaterial({
    color: 0x1a1d24,
    roughness: 0.95,
  });
  const ballast = new THREE.Mesh(ballastGeo, ballastMat);
  ballast.position.y = -0.05;
  scene.add(ballast);

  // Two parallel steel rails
  const samples = 110;
  const leftPoints = [];
  const rightPoints = [];
  const up = new THREE.Vector3(0, 1, 0);
  const railOffset = 0.56;

  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const pt = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    leftPoints.push(pt.clone().addScaledVector(right, -railOffset).add(new THREE.Vector3(0, 0.07, 0)));
    rightPoints.push(pt.clone().addScaledVector(right, railOffset).add(new THREE.Vector3(0, 0.07, 0)));
  }

  const railMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b8,
    roughness: 0.28,
    metalness: 0.9,
  });
  const leftRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(leftPoints), 100, 0.045, 6, false),
    railMat
  );
  const rightRail = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rightPoints), 100, 0.045, 6, false),
    railMat
  );
  scene.add(leftRail, rightRail);

  // Wooden sleepers via InstancedMesh for crisp performance
  const sleeperCount = 115;
  const sleeperGeo = new THREE.BoxGeometry(1.72, 0.08, 0.22);
  const sleeperMat = new THREE.MeshStandardMaterial({
    color: 0x261a12,
    roughness: 0.9,
  });
  const sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, sleeperCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < sleeperCount; i += 1) {
    const t = i / (sleeperCount - 1);
    const pt = trackCurve.getPointAt(t);
    const tangent = trackCurve.getTangentAt(t).normalize();
    dummy.position.set(pt.x, 0.01, pt.z);
    dummy.lookAt(pt.x + tangent.x, 0.01, pt.z + tangent.z);
    dummy.updateMatrix();
    sleepers.setMatrixAt(i, dummy.matrix);
  }
  sleepers.instanceMatrix.needsUpdate = true;
  scene.add(sleepers);

  // Glowing Crescent Moon + Starfield
  const moonGroup = new THREE.Group();
  moonGroup.position.set(20, 21, -68);

  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(3.2, 32),
    new THREE.MeshBasicMaterial({ color: 0xf7eed0 })
  );
  moonGroup.add(moonDisc);

  const moonShadow = new THREE.Mesh(
    new THREE.CircleGeometry(2.95, 32),
    new THREE.MeshBasicMaterial({ color: 0x050914 })
  );
  moonShadow.position.set(1.15, 0.65, 0.05);
  moonGroup.add(moonShadow);

  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xb7cff7,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  moonHalo.scale.set(16, 16, 1);
  moonHalo.position.z = -0.2;
  moonGroup.add(moonHalo);
  scene.add(moonGroup);

  // Starfield
  const starCount = isMobile ? 220 : 460;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i += 1) {
    starPos[i * 3] = (Math.random() - 0.5) * 140;
    starPos[i * 3 + 1] = 6 + Math.random() * 44;
    starPos[i * 3 + 2] = -95 + Math.random() * 75;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe6efff,
    size: 0.34,
    transparent: true,
    opacity: 0.85,
    sizeAttenuation: true,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  return { trackCurve };
}

/**
 * Initialize the Platform 9¾ 3D Hogwarts Express Loader.
 * @param {{ onComplete?: () => void }} [options]
 * @returns {Promise<void>}
 */
export function initTrainLoader({ onComplete } = {}) {
  const loaderEl = document.getElementById('loader-934');
  const skipBtn = document.getElementById('loader-skip');
  const soundBtn = document.getElementById('loader-sound-toggle');
  const progressBar = document.getElementById('loader-progress-bar');
  const progressText = document.getElementById('loader-progress-text');

  let completed = false;
  const finishCallback = () => {
    if (completed) return;
    completed = true;
    if (typeof onComplete === 'function') {
      onComplete();
    }
  };

  if (!loaderEl) {
    finishCallback();
    return Promise.resolve();
  }

  if (isReducedMotion()) {
    loaderEl.classList.add('is-hidden');
    loaderEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-locked');
    finishCallback();
    return Promise.resolve();
  }

  document.body.classList.add('is-locked');

  const canvas = resolveCanvasElement('loader-canvas', 'loader-canvas');
  const renderer = canvas
    ? createSafeRenderer(canvas, { alpha: false, toneMappingExposure: 1.15 })
    : null;

  if (!renderer) {
    // Graceful non-WebGL fallback
    loaderEl.classList.add('is-leaving');
    return new Promise((resolve) => {
      window.setTimeout(() => {
        loaderEl.classList.add('is-hidden');
        loaderEl.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('is-locked');
        finishCallback();
        resolve();
      }, 450);
    });
  }

  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050914);
  scene.fog = new THREE.FogExp2(0x060b18, 0.022);

  const camera = new THREE.PerspectiveCamera(
    46,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    180
  );
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  // Lighting
  const hemiLight = new THREE.HemisphereLight(0x5273a8, 0x10141c, 0.72);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xaac4f2, 1.35);
  moonLight.position.set(18, 24, -22);
  scene.add(moonLight);

  const rimLight = new THREE.DirectionalLight(0xd4af37, 0.45);
  rimLight.position.set(-14, 8, 18);
  scene.add(rimLight);

  // LoadingManager wired to real progress bar
  const loadingManager = new THREE.LoadingManager();
  const setProgress = (pct, label) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (progressBar) {
      progressBar.style.width = `${clamped}%`;
      progressBar.setAttribute('aria-valuenow', String(clamped));
    }
    if (progressText) {
      progressText.textContent = label ? `${label} (${clamped}%)` : `${clamped}%`;
    }
  };

  setProgress(12, 'Stoking Platform 9¾ firebox');

  loadingManager.onProgress = (_url, loaded, total) => {
    if (total > 0) {
      setProgress(20 + (loaded / total) * 55, 'Preparing Hogwarts Express');
    }
  };

  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const steamTex = createSoftGlowTexture('rgba(220,228,242,0.72)', 'rgba(200,214,235,0)', 96);

  const { trackCurve } = buildLandscapeAndTrack(scene, glowTex, isMobile);
  const train = buildHogwartsExpress(glowTex);
  scene.add(train.engine, train.tender);

  // Chimney steam particle pool
  const steamPoolSize = isMobile ? 34 : 64;
  const steamParticles = [];
  for (let i = 0; i < steamPoolSize; i += 1) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: steamTex,
        color: 0xd9e2f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    sprite.visible = false;
    scene.add(sprite);
    steamParticles.push({
      sprite,
      age: 0,
      life: 1.6,
      vx: 0,
      vy: 0,
      vz: 0,
      active: false,
    });
  }

  let steamCursor = 0;
  let steamEmitAcc = 0;
  const emitterWorldPos = new THREE.Vector3();

  function spawnSteamPuff(trainDir) {
    const p = steamParticles[steamCursor];
    steamCursor = (steamCursor + 1) % steamPoolSize;
    train.chimneyEmitter.getWorldPosition(emitterWorldPos);
    p.sprite.position.copy(emitterWorldPos);
    p.sprite.position.x += (Math.random() - 0.5) * 0.14;
    p.sprite.position.z += (Math.random() - 0.5) * 0.14;
    p.sprite.scale.setScalar(0.45 + Math.random() * 0.25);
    p.sprite.visible = true;
    p.sprite.material.opacity = 0.52;
    p.age = 0;
    p.life = 1.45 + Math.random() * 0.85;
    p.vx = -trainDir.x * 2.2 + (Math.random() - 0.5) * 0.55;
    p.vy = 2.1 + Math.random() * 1.1;
    p.vz = -trainDir.z * 2.2 + (Math.random() - 0.5) * 0.55;
    p.active = true;
  }

  // Real MP3 Audio controller (attempts immediate autoplay of train sound.mp3;
  // shows #audio-unlock-pill if browser blocks autoplay until first gesture)
  const audio = new TrainAudioController('assets/sounds/train%20sound.mp3');
  const syncSoundBtn = (enabled) => {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', String(enabled));
    soundBtn.classList.toggle('is-active', enabled);
    const label = soundBtn.querySelector('span');
    if (label) label.textContent = enabled ? 'Sound On' : 'Sound Off';
  };

  syncSoundBtn(!isWizardingAudioMuted());
  audio.start([soundBtn, skipBtn]);

  if (soundBtn) {
    soundBtn.addEventListener('click', () => {
      const enabled = audio.toggle();
      syncSoundBtn(enabled);
    });
  }

  let dismissed = false;
  let rafId = null;
  let dismissTimer = null;

  const handleResize = () => {
    if (dismissed) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(w, h, false);
  };
  window.addEventListener('resize', handleResize);

  const cleanup = (immediateAudioStop = false) => {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (dismissTimer !== null) {
      window.clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    window.removeEventListener('resize', handleResize);
    document.removeEventListener('keydown', handleKeyDown);
    audio.stop(immediateAudioStop);
    glowTex.dispose();
    steamTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  let activeDismiss = () => {};

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      activeDismiss(true);
    }
  }

  document.addEventListener('keydown', handleKeyDown);

  return new Promise((resolve) => {
    const resolveAndFinish = () => {
      finishCallback();
      resolve();
    };

    const triggerDismiss = (immediate) => {
      if (dismissed) return;
      dismissed = true;
      document.body.classList.remove('is-locked');

      if (immediate) {
        cleanup(true);
        loaderEl.classList.add('is-hidden');
        loaderEl.setAttribute('aria-hidden', 'true');
        resolveAndFinish();
        return;
      }

      // Fade out train sound smoothly alongside visual transition
      audio.stop(false);
      loaderEl.classList.add('is-leaving');
      dismissTimer = window.setTimeout(() => {
        cleanup(true);
        loaderEl.classList.add('is-hidden');
        loaderEl.setAttribute('aria-hidden', 'true');
        resolveAndFinish();
      }, 620);
    };

    activeDismiss = triggerDismiss;
    if (skipBtn) {
      skipBtn.addEventListener('click', () => triggerDismiss(true));
    }

    const curveLength = trackCurve.getLength();
    let wheelAngle = 0;
    let lastTime = performance.now();
    let cinematicStart = null;
    let warmupFrames = 0;

    // Position locomotive at start of run and compile shaders during warm-up frames
    const updateTrainPose = (progress01, dt) => {
      const engineT = 0.1 + progress01 * 0.74;
      const tenderT = Math.max(0.02, engineT - 5.35 / curveLength);

      const enginePos = trackCurve.getPointAt(engineT);
      const engineTan = trackCurve.getTangentAt(engineT).normalize();
      train.engine.position.copy(enginePos);
      train.engine.lookAt(enginePos.clone().add(engineTan));

      const tenderPos = trackCurve.getPointAt(tenderT);
      const tenderTan = trackCurve.getTangentAt(tenderT).normalize();
      train.tender.position.copy(tenderPos);
      train.tender.lookAt(tenderPos.clone().add(tenderTan));

      // Rotate spoked wheels & pump coupling rods via crank-pin sin/cos phase
      const distanceDelta = (2.1 / (CINEMATIC_DURATION_MS / 1000)) * curveLength * dt;
      wheelAngle += distanceDelta / train.driveRadius;

      for (const w of train.driveWheels) w.rotation.x = wheelAngle;
      for (const w of train.bogieWheels) w.rotation.x = wheelAngle * (train.driveRadius / 0.36);
      for (const w of train.tenderWheels) w.rotation.x = wheelAngle * (train.driveRadius / 0.42);

      const crankR = 0.24;
      const crankY = Math.sin(wheelAngle) * crankR;
      const crankZ = Math.cos(wheelAngle) * crankR;
      for (const rod of train.sideRods) {
        rod.mesh.position.y = rod.baseY + crankY;
        rod.mesh.position.z = rod.baseZ + crankZ;
      }
      for (const piston of train.pistonRods) {
        piston.mesh.position.z = piston.baseZ + crankZ * 0.85;
      }

      // Flickering firebox & subtle volumetric headlamp pulse
      train.fireboxLight.intensity = 3.8 + Math.sin(lastTime * 0.025) * 0.85;
      train.headlampBeam.material.opacity = 0.1 + Math.sin(lastTime * 0.008) * 0.015;

      // Tracking camera sweeping alongside and ahead of the oncoming locomotive
      const camSide = new THREE.Vector3(-engineTan.z, 0, engineTan.x).normalize();
      const camPos = enginePos
        .clone()
        .addScaledVector(engineTan, 11.2 - progress01 * 5.4)
        .addScaledVector(camSide, 4.4 - progress01 * 1.1)
        .add(new THREE.Vector3(0, 1.85 + progress01 * 1.5, 0));

      const lookTarget = enginePos
        .clone()
        .addScaledVector(engineTan, 1.2)
        .add(new THREE.Vector3(0, 1.45, 0));

      camera.position.copy(camPos);
      camera.lookAt(lookTarget);

      return engineTan;
    };

    try {
      renderer.compile(scene, camera);
    } catch {
      // Ignore compile warnings on older drivers
    }

    const tick = (now) => {
      if (dismissed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (warmupFrames < 3) {
        warmupFrames += 1;
        setProgress(75 + warmupFrames * 8, 'Lighting Hogwarts Express');
        updateTrainPose(0, dt);
        renderer.render(scene, camera);
        if (warmupFrames === 3) {
          setProgress(100, 'Platform 9¾ Ready');
          cinematicStart = now;
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const elapsed = now - cinematicStart;
      const progress01 = Math.min(1, elapsed / CINEMATIC_DURATION_MS);
      const eased = progress01 < 0.5
        ? 2 * progress01 * progress01
        : 1 - Math.pow(-2 * progress01 + 2, 2) / 2;

      const trainDir = updateTrainPose(eased, dt);

      // Emit and update chimney steam particles
      steamEmitAcc += dt;
      const emitInterval = isMobile ? 0.085 : 0.048;
      while (steamEmitAcc >= emitInterval) {
        steamEmitAcc -= emitInterval;
        spawnSteamPuff(trainDir);
      }

      for (const p of steamParticles) {
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        const lifeT = p.age / p.life;
        p.sprite.position.x += p.vx * dt;
        p.sprite.position.y += p.vy * dt;
        p.sprite.position.z += p.vz * dt;
        p.vy *= 0.992;
        const scale = 0.5 + lifeT * 2.55;
        p.sprite.scale.set(scale, scale, 1);
        p.sprite.material.opacity = (1 - lifeT) * 0.44;
      }

      renderer.render(scene, camera);

      if (progress01 >= 1) {
        triggerDismiss(false);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
  });
}
