/**
 * Helical Solar System 3D Visualization
 * Targets #blackhole-canvas inside #marauders-map, synced to GSAP ScrollTrigger
 * (with native scroll fallback), OrbitControls Free Explore mode, raycasted
 * object selection, procedural NASA-palette textures, and deterministic helical trails.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  createSafeRenderer,
  createSoftGlowTexture,
  disposeRenderer,
  getCappedPixelRatio,
  isMobileOrLowPower,
  isReducedMotion,
  observeElementVisibility,
  resolveCanvasElement,
} from './three-common.js';
import {
  SOLAR_OBJECTS,
  SOLAR_OBJECTS_BY_ID,
  SOLAR_TEXTURE_ATTRIBUTION,
} from './solar-data.js';

// Helical geometry constants: ~60-degree tilted orbital plane relative to travel (+Z)
const ORBITAL_PLANE_TILT = (60 * Math.PI) / 180;
const SIN_TILT = Math.sin(ORBITAL_PLANE_TILT);
const COS_TILT = Math.cos(ORBITAL_PLANE_TILT);

// Deterministic scroll-driven time mapping (Earth days)
const BASE_TIME_DAYS = 450;
const SCROLL_SPAN_DAYS = 4380; // ~12 Earth years across full section scroll
const SUN_SPEED_Z = 0.014; // World units per Earth day along +Z
const TRAIL_WINDOW_DAYS = 420; // Deterministic trail length in Earth days

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic Sun Z-coordinate for a given time in Earth days.
 * @param {number} tDays
 * @returns {number}
 */
function getSunZ(tDays) {
  return tDays * SUN_SPEED_Z;
}

/**
 * Deterministic 3D position for an orbiting body in the 60-degree tilted orbital plane.
 * Planets pass both ahead of (z > sunZ) and behind (z < sunZ) the Sun.
 * @param {object} obj
 * @param {number} tDays
 * @param {THREE.Vector3} [out]
 * @returns {THREE.Vector3}
 */
function computeHelicalPosition(obj, tDays, out = new THREE.Vector3()) {
  const sunZ = getSunZ(tDays);
  if (!obj.orbitalPeriodDays || obj.orbitRadiusVisual === 0) {
    return out.set(0, 0, sunZ);
  }

  const theta = (obj.initialPhase || 0) + (2 * Math.PI * tDays) / obj.orbitalPeriodDays;
  let r = obj.orbitRadiusVisual;

  // Elliptical orbit for comets (Keplerian-style polar radius)
  if (obj.eccentricity) {
    const e = obj.eccentricity;
    r = (obj.orbitRadiusVisual * (1 - e * e)) / (1 + e * Math.cos(theta));
  }

  const x = r * Math.cos(theta);
  const y = r * Math.sin(theta) * SIN_TILT;
  const z = sunZ + r * Math.sin(theta) * COS_TILT;
  return out.set(x, y, z);
}

/**
 * Generate procedural canvas surface textures inspired by NASA/JPL imagery.
 * @param {string} id
 * @param {string} baseColor
 * @param {boolean} isMobile
 * @returns {THREE.CanvasTexture}
 */
function createPlanetaryTexture(id, baseColor, isMobile) {
  const width = isMobile ? 256 : 512;
  const height = isMobile ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(hashId(id));

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, width, height);

    if (id === 'earth') {
      // Deep ocean gradient
      const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
      oceanGrad.addColorStop(0, '#dbeafe');
      oceanGrad.addColorStop(0.1, '#1d4ed8');
      oceanGrad.addColorStop(0.5, '#1e40af');
      oceanGrad.addColorStop(0.9, '#1d4ed8');
      oceanGrad.addColorStop(1, '#e2e8f0');
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(0, 0, width, height);

      // Continents
      for (let i = 0; i < 28; i += 1) {
        const cx = rand() * width;
        const cy = height * (0.16 + rand() * 0.68);
        const rx = width * (0.04 + rand() * 0.1);
        const ry = height * (0.05 + rand() * 0.12);
        ctx.fillStyle = rand() > 0.3 ? '#2f855a' : '#8b7355';
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cloud wisps
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      for (let i = 0; i < 42; i += 1) {
        const cx = rand() * width;
        const cy = rand() * height;
        const rx = width * (0.05 + rand() * 0.14);
        const ry = height * (0.015 + rand() * 0.03);
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, (rand() - 0.5) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'jupiter' || id === 'saturn') {
      const palette =
        id === 'jupiter'
          ? ['#d8a675', '#f3e3cf', '#b56d45', '#e4c39d', '#9b5839']
          : ['#e6c98a', '#f5e4b8', '#c8a66a', '#ebd5a0', '#b59258'];

      for (let y = 0; y < height; y += 3) {
        const bandIdx = Math.floor((y / height) * 18 + Math.sin(y * 0.15) * 0.6);
        ctx.fillStyle = palette[Math.abs(bandIdx) % palette.length];
        ctx.globalAlpha = 0.72 + rand() * 0.25;
        ctx.fillRect(0, y, width, 4);
      }
      ctx.globalAlpha = 1;

      // Subtle atmospheric eddies
      for (let i = 0; i < 18; i += 1) {
        ctx.fillStyle = palette[i % palette.length];
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.ellipse(
          rand() * width,
          rand() * height,
          width * (0.04 + rand() * 0.08),
          height * 0.02,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }

      // Great Red Spot on Jupiter
      if (id === 'jupiter') {
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#b9482e';
        ctx.beginPath();
        ctx.ellipse(width * 0.62, height * 0.64, width * 0.055, height * 0.045, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (id === 'mars') {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, '#f8fafc');
      grad.addColorStop(0.08, '#c25934');
      grad.addColorStop(0.5, '#d96b43');
      grad.addColorStop(0.92, '#b84f2d');
      grad.addColorStop(1, '#f8fafc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < 36; i += 1) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(92, 34, 18, 0.35)' : 'rgba(234, 138, 92, 0.3)';
        ctx.beginPath();
        ctx.arc(rand() * width, height * (0.12 + rand() * 0.76), 4 + rand() * 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (id === 'venus' || id === 'uranus' || id === 'neptune') {
      const bandColor =
        id === 'venus' ? '#f5dca8' : id === 'uranus' ? '#bae6fd' : '#60a5fa';
      for (let y = 0; y < height; y += 4) {
        ctx.fillStyle = bandColor;
        ctx.globalAlpha = 0.12 + 0.15 * Math.sin((y / height) * Math.PI * 10);
        ctx.fillRect(0, y, width, 4);
      }
      ctx.globalAlpha = 1;
      if (id === 'neptune') {
        ctx.fillStyle = 'rgba(23, 37, 84, 0.55)';
        ctx.beginPath();
        ctx.ellipse(width * 0.4, height * 0.58, width * 0.06, height * 0.04, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Cratered worlds: Mercury, Moon, Ceres, Pluto, Galilean moons
      const craterCount = isMobile ? 45 : 85;
      for (let i = 0; i < craterCount; i += 1) {
        const cx = rand() * width;
        const cy = rand() * height;
        const r = 2 + rand() * 11;
        ctx.fillStyle = rand() > 0.45 ? 'rgba(0, 0, 0, 0.22)' : 'rgba(255, 255, 255, 0.14)';
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/**
 * Create Saturn's radial ring texture with Cassini Division.
 * @returns {THREE.CanvasTexture}
 */
function createSaturnRingTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 16;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0.0, 'rgba(210, 185, 140, 0.0)');
    grad.addColorStop(0.14, 'rgba(205, 180, 138, 0.35)');
    grad.addColorStop(0.32, 'rgba(236, 214, 170, 0.85)');
    grad.addColorStop(0.58, 'rgba(224, 198, 152, 0.9)');
    grad.addColorStop(0.64, 'rgba(30, 26, 22, 0.08)'); // Cassini Division
    grad.addColorStop(0.7, 'rgba(220, 196, 155, 0.72)');
    grad.addColorStop(0.92, 'rgba(195, 172, 135, 0.42)');
    grad.addColorStop(1.0, 'rgba(195, 172, 135, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, 16);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Create animated procedural Sun shader material.
 * @returns {THREE.ShaderMaterial}
 */
function createSunShaderMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPos;
      void main() {
        vNormal = normalize(normalMatrix * normal);
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vPos;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 nPos = normalize(vPos) * 3.6 + vec3(uTime * 0.14, -uTime * 0.09, uTime * 0.11);
        float gran = fbm(nPos);
        float spots = smoothstep(0.28, 0.78, gran);
        vec3 core = vec3(1.0, 0.94, 0.68);
        vec3 mid = vec3(1.0, 0.62, 0.12);
        vec3 dark = vec3(0.82, 0.24, 0.04);
        vec3 col = mix(dark, mid, spots);
        col = mix(col, core, smoothstep(0.58, 0.92, gran));

        float rim = 1.0 - max(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0)), 0.0);
        col += vec3(1.0, 0.55, 0.15) * pow(rim, 2.2) * 0.65;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/**
 * Create a deterministic vertex-colored trail Line.
 * @param {number} pointCount
 * @param {string} hexColor
 * @param {number} opacity
 * @returns {THREE.Line}
 */
function createTrailLine(pointCount, hexColor, opacity) {
  const positions = new Float32Array(pointCount * 3);
  const colors = new Float32Array(pointCount * 3);
  const base = new THREE.Color(hexColor);

  for (let i = 0; i < pointCount; i += 1) {
    const fade = Math.pow(i / (pointCount - 1), 1.65);
    colors[i * 3] = base.r * fade;
    colors[i * 3 + 1] = base.g * fade;
    colors[i * 3 + 2] = base.b * fade;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  return line;
}

/**
 * Format orbital period cleanly in days or years.
 * @param {number} days
 * @returns {string}
 */
function formatOrbitalPeriod(days) {
  if (!days) return 'Galactic center (~230M yr)';
  if (days >= 730) return `${(days / 365.25).toFixed(1)} years (${days.toLocaleString()} d)`;
  return `${days.toLocaleString()} days`;
}

/**
 * Populate #solar-info-card safely with DOM nodes (no innerHTML).
 * @param {HTMLElement | null} cardEl
 * @param {object} obj
 */
function renderInfoCard(cardEl, obj) {
  if (!cardEl || !obj) return;
  cardEl.textContent = '';

  const header = document.createElement('div');
  header.className = 'solar-info-header';

  const title = document.createElement('h4');
  title.className = 'solar-info-title';
  title.textContent = obj.name;

  const badge = document.createElement('span');
  badge.className = 'solar-info-type';
  badge.textContent = obj.type;

  header.append(title, badge);
  cardEl.appendChild(header);

  const summary = document.createElement('p');
  summary.className = 'solar-info-summary';
  summary.textContent = obj.summary;
  cardEl.appendChild(summary);

  const stats = document.createElement('dl');
  stats.className = 'solar-info-stats';

  const rows = [
    ['Diameter', obj.diameterKm ? `${obj.diameterKm.toLocaleString()} km` : 'Circumstellar region'],
    ['Distance', obj.distanceAU === 0 ? '0 AU (Center)' : `${obj.distanceAU} AU`],
    ['Orbit Period', formatOrbitalPeriod(obj.orbitalPeriodDays)],
    ['Axial Tilt', `${obj.tiltDeg}°`],
    ['Moons', String(obj.moons)],
  ];

  for (const [label, value] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    stats.append(dt, dd);
  }
  cardEl.appendChild(stats);

  const note = document.createElement('p');
  note.className = 'solar-not-to-scale-note';
  note.textContent = SOLAR_TEXTURE_ATTRIBUTION.scaleDisclaimer;
  cardEl.appendChild(note);
}

/**
 * Initialize the 3D Helical Solar System inside #blackhole-canvas (#marauders-map).
 * @returns {{ destroy: () => void, focusObject: (id: string) => void, setFreeExplore: (enabled: boolean) => void }}
 */
export function initHelicalSolarSystem() {
  const canvas = resolveCanvasElement('blackhole-canvas', 'blackhole-canvas');
  if (!canvas) {
    return { destroy: () => {}, focusObject: () => {}, setFreeExplore: () => {} };
  }

  const renderer = createSafeRenderer(canvas, {
    alpha: true,
    toneMappingExposure: 1.15,
  });
  if (!renderer) {
    return { destroy: () => {}, focusObject: () => {}, setFreeExplore: () => {} };
  }

  const reduced = isReducedMotion();
  const isMobile = isMobileOrLowPower();
  const sphereSegments = isMobile ? 20 : 32;
  const trailSteps = isMobile ? 88 : 140;

  const scene = new THREE.Scene();

  const getSize = () => {
    const rect = canvas.getBoundingClientRect();
    return {
      width: Math.max(200, Math.round(rect.width) || 270),
      height: Math.max(220, Math.round(rect.height) || 310),
    };
  };

  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(44, initSize.width / initSize.height, 0.1, 220);
  const defaultCameraOffset = new THREE.Vector3(14.5, 6.8, -12.5);
  camera.position.copy(defaultCameraOffset);
  renderer.setSize(initSize.width, initSize.height, false);

  // OrbitControls for Free Explore mode
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !reduced;
  controls.dampingFactor = 0.06;
  controls.minDistance = 2.4;
  controls.maxDistance = 42;
  controls.enabled = false;

  // Lighting: Ambient + Hemisphere + Sun PointLight
  scene.add(new THREE.AmbientLight(0x334155, 0.72));
  scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.45));
  const sunLight = new THREE.PointLight(0xfff1d6, 3.2, 95, 0.35);
  scene.add(sunLight);

  // Deep Starfield (wraps deterministically around sunZ so forward travel feels endless)
  const starCount = isMobile ? 950 : 2200;
  const starDepth = 110;
  const starBasePositions = new Float32Array(starCount * 3);
  const starPositions = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  const starRand = mulberry32(424242);

  for (let i = 0; i < starCount; i += 1) {
    const r = 18 + starRand() * 58;
    const angle = starRand() * Math.PI * 2;
    starBasePositions[i * 3] = Math.cos(angle) * r;
    starBasePositions[i * 3 + 1] = Math.sin(angle) * r * (0.7 + starRand() * 0.6);
    starBasePositions[i * 3 + 2] = (starRand() - 0.5) * starDepth;

    const temp = starRand();
    const col =
      temp > 0.82
        ? new THREE.Color('#bae6fd')
        : temp > 0.55
          ? new THREE.Color('#f8fafc')
          : new THREE.Color('#fde68a');
    const brightness = 0.45 + starRand() * 0.55;
    starColors[i * 3] = col.r * brightness;
    starColors[i * 3 + 1] = col.g * brightness;
    starColors[i * 3 + 2] = col.b * brightness;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starGlowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 32);
  const starPoints = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({
      size: isMobile ? 0.32 : 0.28,
      map: starGlowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  // Faint Milky Way Band centered on the traveling system
  const mwCount = isMobile ? 450 : 1100;
  const mwPos = new Float32Array(mwCount * 3);
  const mwCol = new Float32Array(mwCount * 3);
  const mwRand = mulberry32(991199);
  for (let i = 0; i < mwCount; i += 1) {
    const theta = mwRand() * Math.PI * 2;
    const bandSpread = (mwRand() - 0.5) * 0.24;
    const dist = 62 + mwRand() * 14;
    const x = dist * Math.cos(theta);
    const y = dist * Math.sin(bandSpread);
    const z = dist * Math.sin(theta);
    // Tilt Milky Way band diagonally across sky
    mwPos[i * 3] = x;
    mwPos[i * 3 + 1] = y * 0.7 + z * 0.45;
    mwPos[i * 3 + 2] = z * 0.88 - y * 0.45;

    const c = new THREE.Color(mwRand() > 0.5 ? '#93c5fd' : '#c4b5fd');
    const b = 0.2 + mwRand() * 0.25;
    mwCol[i * 3] = c.r * b;
    mwCol[i * 3 + 1] = c.g * b;
    mwCol[i * 3 + 2] = c.b * b;
  }
  const mwGeo = new THREE.BufferGeometry();
  mwGeo.setAttribute('position', new THREE.BufferAttribute(mwPos, 3));
  mwGeo.setAttribute('color', new THREE.BufferAttribute(mwCol, 3));
  const milkyWay = new THREE.Points(
    mwGeo,
    new THREE.PointsMaterial({
      size: 0.75,
      map: starGlowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.32,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(milkyWay);

  // Sun Group (mesh + animated shader + glow halo + gold helical trail)
  const sunData = SOLAR_OBJECTS_BY_ID.sun;
  const sunGroup = new THREE.Group();
  const sunShaderMat = createSunShaderMaterial();
  const sunMesh = new THREE.Mesh(
    new THREE.SphereGeometry(sunData.radiusVisual, sphereSegments, sphereSegments),
    sunShaderMat
  );
  sunMesh.userData.solarId = 'sun';
  sunGroup.add(sunMesh);

  const sunHaloTex = createSoftGlowTexture('rgba(255, 200, 90, 0.9)', 'rgba(255, 110, 10, 0)', 128);
  const sunHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: sunHaloTex,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sunHalo.scale.setScalar(sunData.radiusVisual * 4.4);
  sunGroup.add(sunHalo);
  scene.add(sunGroup);

  const sunTrail = createTrailLine(trailSteps, sunData.trailColor, 0.72);
  scene.add(sunTrail);

  // Faint tilted orbital plane reference ring around Earth/Jupiter zone
  const planeGuideGeo = new THREE.RingGeometry(11.6, 11.66, 96);
  const planeGuide = new THREE.Mesh(
    planeGuideGeo,
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  planeGuide.rotation.x = Math.PI / 2 - (Math.PI / 2 - ORBITAL_PLANE_TILT);
  // Align ring normal with tilted orbital plane: (0, cos(60°), -sin(60°))
  planeGuide.rotation.x = -(Math.PI / 2 - ORBITAL_PLANE_TILT);
  sunGroup.add(planeGuide);

  // Build Planets, Dwarf Planets, Moons, and Halley's Comet
  const selectableMeshes = [sunMesh];
  const bodyEntries = [];
  const sharedRingTex = createSaturnRingTexture();

  for (const obj of SOLAR_OBJECTS) {
    if (obj.id === 'sun' || obj.id === 'asteroid-belt' || obj.id === 'kuiper-belt') {
      continue;
    }

    const holder = new THREE.Group();
    const tiltPivot = new THREE.Group();
    tiltPivot.rotation.z = THREE.MathUtils.degToRad(obj.tiltDeg || 0);
    holder.add(tiltPivot);

    const tex = createPlanetaryTexture(obj.id, obj.color, isMobile);
    const mat =
      obj.id === 'halleys-comet'
        ? new THREE.MeshStandardMaterial({
            map: tex,
            emissive: new THREE.Color('#67e8f9'),
            emissiveIntensity: 0.65,
            roughness: 0.6,
          })
        : new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.78,
            metalness: 0.06,
          });

    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(obj.radiusVisual, sphereSegments, sphereSegments),
      mat
    );
    mesh.userData.solarId = obj.id;
    tiltPivot.add(mesh);
    selectableMeshes.push(mesh);

    // Saturn's Rings
    if (obj.hasRings) {
      const ringGeo = new THREE.RingGeometry(obj.ringInnerRadius, obj.ringOuterRadius, 64);
      // Map radial UVs from inner to outer edge
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i += 1) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const dist = Math.sqrt(vx * vx + vy * vy);
        const u = (dist - obj.ringInnerRadius) / (obj.ringOuterRadius - obj.ringInnerRadius);
        uvAttr.setXY(i, u, 0.5);
      }
      const ringMesh = new THREE.Mesh(
        ringGeo,
        new THREE.MeshStandardMaterial({
          map: sharedRingTex,
          transparent: true,
          side: THREE.DoubleSide,
          roughness: 0.7,
          depthWrite: false,
        })
      );
      ringMesh.rotation.x = Math.PI / 2;
      tiltPivot.add(ringMesh);
    }

    // Notable Moons (Earth's Moon, Jupiter's 4 Galilean moons, Saturn's Titan, Neptune's Triton)
    const moonEntries = [];
    if (Array.isArray(obj.notableMoons)) {
      for (const m of obj.notableMoons) {
        const moonTex = createPlanetaryTexture(m.id, m.color, true);
        const moonMesh = new THREE.Mesh(
          new THREE.SphereGeometry(m.radiusVisual, 14, 14),
          new THREE.MeshStandardMaterial({ map: moonTex, roughness: 0.85 })
        );
        holder.add(moonMesh);
        moonEntries.push({ data: m, mesh: moonMesh });
      }
    }

    // Comet Coma & Tail (points away from Sun)
    let cometTail = null;
    if (obj.id === 'halleys-comet') {
      const comaSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: createSoftGlowTexture('rgba(207, 250, 254, 0.95)', 'rgba(34, 211, 238, 0)', 64),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      comaSprite.scale.setScalar(0.55);
      holder.add(comaSprite);

      const tailGeo = new THREE.ConeGeometry(0.14, 1.85, 16, 1, true);
      tailGeo.translate(0, 0.925, 0);
      tailGeo.rotateX(Math.PI / 2);
      cometTail = new THREE.Mesh(
        tailGeo,
        new THREE.MeshBasicMaterial({
          color: 0x67e8f9,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      holder.add(cometTail);
    }

    scene.add(holder);

    const trail = obj.trailColor
      ? createTrailLine(trailSteps, obj.trailColor, obj.type === 'Dwarf Planet' ? 0.32 : 0.58)
      : null;
    if (trail) scene.add(trail);

    bodyEntries.push({
      data: obj,
      holder,
      mesh,
      moonEntries,
      cometTail,
      trail,
    });
  }

  // Instanced Asteroid Belt & Kuiper Belt
  function createInstancedBelt(beltData, count, seed, colorHex) {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.92,
      metalness: 0.08,
    });
    const instanced = new THREE.InstancedMesh(geo, mat, count);
    instanced.frustumCulled = false;

    const rRand = mulberry32(seed);
    const particles = [];
    for (let i = 0; i < count; i += 1) {
      particles.push({
        radius:
          beltData.beltInnerRadius +
          rRand() * (beltData.beltOuterRadius - beltData.beltInnerRadius),
        phase: rRand() * Math.PI * 2,
        yOffset: (rRand() - 0.5) * 0.38,
        scale: (0.018 + rRand() * 0.032) * (beltData.id === 'kuiper-belt' ? 1.15 : 1),
        rotSpeed: (rRand() - 0.5) * 0.4,
      });
    }
    scene.add(instanced);
    return { data: beltData, mesh: instanced, particles };
  }

  const asteroidBelt = createInstancedBelt(
    SOLAR_OBJECTS_BY_ID['asteroid-belt'],
    isMobile ? 200 : 520,
    10101,
    0x9c9286
  );
  const kuiperBelt = createInstancedBelt(
    SOLAR_OBJECTS_BY_ID['kuiper-belt'],
    isMobile ? 260 : 680,
    20202,
    0x94a3b8
  );

  // Scroll Synchronization (GSAP ScrollTrigger + Native Fallback)
  let targetProgress = 0;
  let currentProgress = 0;
  let ambientDays = 0;
  let lastFrameTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const AMBIENT_DAYS_PER_SEC = 14;
  let freeExplore = false;
  let selectedId = 'sun';
  let scrollTriggerInstance = null;
  let fallbackScrollCleanup = null;
  let timelineResizeObserver = null;
  let timelineMutationObserver = null;

  const sectionEl = document.getElementById('marauders-map');
  const timelineEl = document.getElementById('map-timeline');
  const scrollTargetEl = timelineEl || sectionEl;

  function computeFallbackProgress() {
    if (!scrollTargetEl) return 0;
    const rect = scrollTargetEl.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const total = rect.height + vh;
    if (total <= 0) return 0;
    return THREE.MathUtils.clamp((vh - rect.top) / total, 0, 1);
  }

  function isCanvasInViewport() {
    if (document.hidden) return false;
    const rect = canvas.getBoundingClientRect();
    const vh = window.innerHeight || 800;
    const vw = window.innerWidth || 1200;
    return rect.width > 0 && rect.height > 0 && rect.bottom > -80 && rect.top < vh + 80 && rect.right > 0 && rect.left < vw;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  if (gsap && ScrollTrigger && scrollTargetEl) {
    gsap.registerPlugin(ScrollTrigger);
    scrollTriggerInstance = ScrollTrigger.create({
      trigger: scrollTargetEl,
      start: 'top bottom',
      end: 'bottom top',
      scrub: true,
      onUpdate: (self) => {
        targetProgress = THREE.MathUtils.clamp(self.progress, 0, 1);
      },
    });
    targetProgress = computeFallbackProgress();

    // Refresh ScrollTrigger when async #map-timeline milestones render or resize
    let refreshQueued = false;
    const scheduleScrollRefresh = () => {
      if (refreshQueued || destroyed) return;
      refreshQueued = true;
      requestAnimationFrame(() => {
        refreshQueued = false;
        if (!destroyed && scrollTriggerInstance) {
          ScrollTrigger.refresh();
        }
      });
    };
    if ('ResizeObserver' in window) {
      timelineResizeObserver = new ResizeObserver(scheduleScrollRefresh);
      timelineResizeObserver.observe(scrollTargetEl);
    }
    if ('MutationObserver' in window) {
      timelineMutationObserver = new MutationObserver(scheduleScrollRefresh);
      timelineMutationObserver.observe(scrollTargetEl, { childList: true, subtree: true });
    }
  } else {
    const onFallbackScroll = () => {
      targetProgress = computeFallbackProgress();
    };
    window.addEventListener('scroll', onFallbackScroll, { passive: true });
    onFallbackScroll();
    fallbackScrollCleanup = () => window.removeEventListener('scroll', onFallbackScroll);
  }
  currentProgress = targetProgress;

  // Optional UI Hooks (#solar-info-card, #solar-object-list, #solar-free-explore-btn)
  const infoCardEl = document.getElementById('solar-info-card');
  const objectListEl = document.getElementById('solar-object-list');
  const freeExploreBtn = document.getElementById('solar-free-explore-btn');

  function selectObject(id) {
    const obj = SOLAR_OBJECTS_BY_ID[id];
    if (!obj) return;
    selectedId = id;
    renderInfoCard(infoCardEl, obj);

    if (objectListEl) {
      const buttons = objectListEl.querySelectorAll('[data-solar-id]');
      buttons.forEach((btn) => {
        const active = btn.getAttribute('data-solar-id') === id;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }
  }

  function setFreeExplore(enabled) {
    freeExplore = Boolean(enabled);
    controls.enabled = freeExplore;
    canvas.style.pointerEvents = 'auto';
    canvas.style.cursor = freeExplore ? 'grab' : 'pointer';

    if (freeExploreBtn) {
      freeExploreBtn.setAttribute('aria-pressed', freeExplore ? 'true' : 'false');
      freeExploreBtn.classList.toggle('is-active', freeExplore);
      if (freeExploreBtn.dataset.activeLabel && freeExploreBtn.dataset.idleLabel) {
        freeExploreBtn.textContent = freeExplore
          ? freeExploreBtn.dataset.activeLabel
          : freeExploreBtn.dataset.idleLabel;
      }
    }
  }

  if (freeExploreBtn) {
    freeExploreBtn.addEventListener('click', () => setFreeExplore(!freeExplore));
  }

  if (objectListEl) {
    if (objectListEl.children.length === 0) {
      const frag = document.createDocumentFragment();
      for (const obj of SOLAR_OBJECTS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'solar-object-btn';
        btn.setAttribute('data-solar-id', obj.id);
        btn.setAttribute('aria-pressed', obj.id === selectedId ? 'true' : 'false');
        btn.textContent = obj.name;
        frag.appendChild(btn);
      }
      objectListEl.appendChild(frag);
    }

    objectListEl.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-solar-id]');
      if (!btn) return;
      selectObject(btn.getAttribute('data-solar-id'));
    });
  }

  // Initialize default info card & canvas pointer interaction
  selectObject('sun');
  canvas.style.pointerEvents = 'auto';
  canvas.style.cursor = 'pointer';

  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  let pointerDownPos = null;

  const onPointerDown = (e) => {
    pointerDownPos = { x: e.clientX, y: e.clientY };
    if (freeExplore) canvas.style.cursor = 'grabbing';
  };

  const onPointerUp = (e) => {
    if (freeExplore) canvas.style.cursor = 'grab';
    if (!pointerDownPos) return;
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    pointerDownPos = null;
    if (dx * dx + dy * dy > 36) return; // Ignore orbit drags

    const rect = canvas.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(selectableMeshes, false);
    if (hits.length > 0 && hits[0].object.userData.solarId) {
      selectObject(hits[0].object.userData.solarId);
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  // Resize Handling
  const handleResize = () => {
    const { width, height } = getSize();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(width, height, false);
  };
  window.addEventListener('resize', handleResize);
  const resizeObserver =
    'ResizeObserver' in window ? new ResizeObserver(handleResize) : null;
  if (resizeObserver) resizeObserver.observe(canvas);

  // Visibility Observer to pause offscreen RAF
  let isVisible = true;
  let rafId = 0;
  let destroyed = false;

  const tempVec = new THREE.Vector3();
  const tempTrailVec = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  let prevSunZ = getSunZ(BASE_TIME_DAYS + currentProgress * SCROLL_SPAN_DAYS);

  function updateBelt(belt, tDays, sunZ) {
    const { data, mesh, particles } = belt;
    const baseThetaOffset = (2 * Math.PI * tDays) / data.orbitalPeriodDays;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const theta = p.phase + baseThetaOffset;
      const x = p.radius * Math.cos(theta);
      const y = p.radius * Math.sin(theta) * SIN_TILT + p.yOffset;
      const z = sunZ + p.radius * Math.sin(theta) * COS_TILT;
      dummy.position.set(x, y, z);
      dummy.rotation.set(theta * 0.5, p.phase + tDays * 0.02 * p.rotSpeed, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  function updateScene(tDays) {
    const sunZ = getSunZ(tDays);
    sunGroup.position.set(0, 0, sunZ);
    sunLight.position.set(0, 0, sunZ);
    milkyWay.position.set(0, 0, sunZ);
    sunShaderMat.uniforms.uTime.value = tDays * 0.035;

    // Update Sun gold trail deterministically
    const sunTrailAttr = sunTrail.geometry.attributes.position;
    for (let i = 0; i < trailSteps; i += 1) {
      const tau = tDays - ((trailSteps - 1 - i) / (trailSteps - 1)) * TRAIL_WINDOW_DAYS;
      sunTrailAttr.setXYZ(i, 0, 0, getSunZ(tau));
    }
    sunTrailAttr.needsUpdate = true;

    // Update Starfield wrapping around sunZ
    const halfDepth = starDepth * 0.5;
    const starPosAttr = starGeo.attributes.position;
    for (let i = 0; i < starCount; i += 1) {
      const bz = starBasePositions[i * 3 + 2];
      const relZ = ((((bz - sunZ + halfDepth) % starDepth) + starDepth) % starDepth) - halfDepth;
      starPosAttr.setXYZ(
        i,
        starBasePositions[i * 3],
        starBasePositions[i * 3 + 1],
        sunZ + relZ
      );
    }
    starPosAttr.needsUpdate = true;

    // Update Planets, Moons, Comet, and Helical Blue Trails
    for (const entry of bodyEntries) {
      const { data, holder, mesh, moonEntries, cometTail, trail } = entry;
      computeHelicalPosition(data, tDays, tempVec);
      holder.position.copy(tempVec);

      // Deterministic axial spin
      if (data.rotationPeriodHours) {
        mesh.rotation.y = (2 * Math.PI * (tDays * 24)) / data.rotationPeriodHours;
      }

      // Notable Moons
      for (const m of moonEntries) {
        const mTheta = (2 * Math.PI * tDays) / m.data.orbitalPeriodDays;
        m.mesh.position.set(
          m.data.orbitRadiusVisual * Math.cos(mTheta),
          m.data.orbitRadiusVisual * Math.sin(mTheta) * SIN_TILT * 0.35,
          m.data.orbitRadiusVisual * Math.sin(mTheta) * COS_TILT
        );
      }

      // Halley's Comet tail always points away from Sun
      if (cometTail) {
        tempTrailVec.set(tempVec.x, tempVec.y, tempVec.z - sunZ);
        const distFromSun = Math.max(0.5, tempTrailVec.length());
        cometTail.lookAt(
          tempVec.x + tempTrailVec.x,
          tempVec.y + tempTrailVec.y,
          tempVec.z + tempTrailVec.z
        );
        const tailScale = THREE.MathUtils.clamp(5.2 / distFromSun, 0.45, 1.9);
        cometTail.scale.set(1, 1, tailScale);
      }

      // Deterministic Helical Trail
      if (trail) {
        const trailAttr = trail.geometry.attributes.position;
        for (let i = 0; i < trailSteps; i += 1) {
          const tau = tDays - ((trailSteps - 1 - i) / (trailSteps - 1)) * TRAIL_WINDOW_DAYS;
          computeHelicalPosition(data, tau, tempTrailVec);
          trailAttr.setXYZ(i, tempTrailVec.x, tempTrailVec.y, tempTrailVec.z);
        }
        trailAttr.needsUpdate = true;
      }
    }

    // Update Instanced Belts
    updateBelt(asteroidBelt, tDays, sunZ);
    updateBelt(kuiperBelt, tDays, sunZ);

    // Camera Tracking along +Z
    const deltaZ = sunZ - prevSunZ;
    prevSunZ = sunZ;

    if (freeExplore) {
      camera.position.z += deltaZ;
      const targetBody = bodyEntries.find((b) => b.data.id === selectedId);
      if (targetBody) {
        controls.target.lerp(targetBody.holder.position, reduced ? 1 : 0.12);
      } else {
        controls.target.set(0, 0, sunZ);
      }
      controls.update();
    } else {
      camera.position.set(
        defaultCameraOffset.x,
        defaultCameraOffset.y,
        sunZ + defaultCameraOffset.z
      );
      camera.lookAt(0, 0, sunZ + 0.8);
      controls.target.set(0, 0, sunZ);
    }
  }

  function animate(nowMs) {
    if (destroyed) return;
    if (!isVisible) {
      rafId = 0;
      return;
    }

    const now = typeof nowMs === 'number' ? nowMs : performance.now();
    const dtSec = Math.min(Math.max((now - lastFrameTimeMs) / 1000, 0), 0.1);
    lastFrameTimeMs = now;

    if (!reduced) {
      ambientDays += dtSec * AMBIENT_DAYS_PER_SEC;
      currentProgress += (targetProgress - currentProgress) * 0.12;
    } else {
      currentProgress = targetProgress;
    }

    const tDays = BASE_TIME_DAYS + currentProgress * SCROLL_SPAN_DAYS + ambientDays;
    updateScene(tDays);
    renderer.render(scene, camera);
    rafId = requestAnimationFrame(animate);
  }

  const wakeIfVisible = () => {
    if (destroyed) return;
    const nowVisible = isCanvasInViewport();
    if (nowVisible) {
      isVisible = true;
      if (!rafId) {
        lastFrameTimeMs = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    }
  };

  window.addEventListener('scroll', wakeIfVisible, { passive: true });

  const stopVisibility = observeElementVisibility(canvas, (visible) => {
    isVisible = visible || isCanvasInViewport();
    if (isVisible && !rafId && !destroyed) {
      lastFrameTimeMs = performance.now();
      rafId = requestAnimationFrame(animate);
    }
  });

  // Render initial frame immediately
  updateScene(BASE_TIME_DAYS + currentProgress * SCROLL_SPAN_DAYS + ambientDays);
  renderer.render(scene, camera);
  rafId = requestAnimationFrame(animate);

  return {
    focusObject: selectObject,
    setFreeExplore,
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      stopVisibility();
      window.removeEventListener('scroll', wakeIfVisible);
      if (scrollTriggerInstance) scrollTriggerInstance.kill();
      if (fallbackScrollCleanup) fallbackScrollCleanup();
      if (timelineResizeObserver) timelineResizeObserver.disconnect();
      if (timelineMutationObserver) timelineMutationObserver.disconnect();
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      disposeRenderer(renderer, scene);
    },
  };
}
