/**
 * Magical Background & Margin 3D Atmosphere
 * - Fixed #three-atmosphere WebGL canvas (pointer-events: none).
 * - Disabled under prefers-reduced-motion: reduce.
 * - Lazy-loads floating-candle.glb (margin candles with flickering flames) and
 *   broomstick.glb (hovering in far margin), plus procedural open 3D spellbook with
 *   flapping glowing pages, luminous magical orbs, and drifting gold/emerald dust.
 * - Scroll-linked parallax depth and mobile low-power scaling.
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
  createSoftGlowTexture,
} from './three-common.js';

/**
 * Create a procedural floating 3D open spellbook whose pages gently flap & glow.
 */
function createFloatingSpellbook(glowTex) {
  const book = new THREE.Group();

  const coverMat = new THREE.MeshStandardMaterial({
    color: 0x0b3d2e,
    roughness: 0.45,
    metalness: 0.35,
  });
  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xd4af37,
    roughness: 0.3,
    metalness: 0.8,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: 0xf4e7c5,
    roughness: 0.78,
    metalness: 0.04,
    emissive: 0x3b2f10,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  // Spine
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.96), spineMat);
  book.add(spine);

  // Left & right angled covers
  const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.96), coverMat);
  leftCover.position.set(-0.35, 0.05, 0);
  leftCover.rotation.z = -0.22;
  book.add(leftCover);

  const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.96), coverMat);
  rightCover.position.set(0.35, 0.05, 0);
  rightCover.rotation.z = 0.22;
  book.add(rightCover);

  // Resting page blocks
  const leftBlock = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.88), pageMat);
  leftBlock.position.set(-0.32, 0.1, 0);
  leftBlock.rotation.z = -0.22;
  book.add(leftBlock);

  const rightBlock = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.88), pageMat);
  rightBlock.position.set(0.32, 0.1, 0);
  rightBlock.rotation.z = 0.22;
  book.add(rightBlock);

  // Animated flapping curved pages (pivot at spine)
  const leftPageGeo = new THREE.PlaneGeometry(0.58, 0.86, 8, 2);
  leftPageGeo.translate(-0.29, 0, 0);
  leftPageGeo.rotateX(-Math.PI / 2);
  const leftFlap = new THREE.Mesh(leftPageGeo, pageMat);
  leftFlap.position.set(-0.02, 0.11, 0);
  book.add(leftFlap);

  const rightPageGeo = new THREE.PlaneGeometry(0.58, 0.86, 8, 2);
  rightPageGeo.translate(0.29, 0, 0);
  rightPageGeo.rotateX(-Math.PI / 2);
  const rightFlap = new THREE.Mesh(rightPageGeo, pageMat);
  rightFlap.position.set(0.02, 0.11, 0);
  book.add(rightFlap);

  // Enchanted glow sprite rising from open spellbook pages
  const runeGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x34d399,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  runeGlow.scale.set(1.15, 1.15, 1);
  runeGlow.position.set(0, 0.35, 0);
  book.add(runeGlow);

  return { book, leftFlap, rightFlap, runeGlow };
}

/**
 * Initialize the fixed margin-framed 3D magical atmosphere on #three-atmosphere.
 * @returns {{ destroy: () => void }}
 */
export function initMagicalAtmosphere() {
  const canvas = resolveCanvasElement('three-atmosphere', 'three-atmosphere');
  if (!canvas) {
    return { destroy: () => {} };
  }

  if (isReducedMotion()) {
    canvas.style.display = 'none';
    return { destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.05 });
  if (!renderer) {
    canvas.style.display = 'none';
    return { destroy: () => {} };
  }

  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    45,
    Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    0.1,
    100
  );
  camera.position.set(0, 0, 14);
  renderer.setSize(window.innerWidth, window.innerHeight, false);

  // Soft ambient & directional magic lights
  const hemi = new THREE.HemisphereLight(0xa3c2ff, 0x0a1410, 0.85);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe0a0, 1.1);
  keyLight.position.set(6, 9, 8);
  scene.add(keyLight);

  const emeraldRim = new THREE.DirectionalLight(0x10b981, 0.75);
  emeraldRim.position.set(-7, -3, 5);
  scene.add(emeraldRim);

  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);

  // 0. Site-Wide 3D Parallax Backdrop: Theme-Aware bg-black (Nox) / bg-white (Lumos)
  const backdropGroup = new THREE.Group();
  backdropGroup.position.set(0, 0, -12);
  scene.add(backdropGroup);

  const backdropGeo = new THREE.PlaneGeometry(1, 1, 24, 16);
  const posAttr = backdropGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    // Subtle concave theater curve for 3D parallax depth
    posAttr.setZ(i, -(x * x * 1.4 + y * y * 0.5));
  }
  backdropGeo.computeVertexNormals();

  const backdropMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
  backdropGroup.add(backdropMesh);

  // Warm parchment veil plane in Lumos mode to guarantee crisp dark-text contrast
  const lumosVeilMat = new THREE.MeshBasicMaterial({
    color: 0xf4e7c8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const lumosVeilMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lumosVeilMat);
  lumosVeilMesh.position.z = 0.6;
  backdropGroup.add(lumosVeilMesh);

  // Soft animated mist shimmer
  const mistMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x34d399,
    transparent: true,
    opacity: 0.14,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lakeMistSprites = [];
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Sprite(mistMat.clone());
    sp.position.set(-7 + i * 4.6, -3.2 + (i % 2) * 0.7, 1.0);
    sp.scale.set(10, 3.2, 1);
    backdropGroup.add(sp);
    lakeMistSprites.push({ sp, baseX: sp.position.x, phase: i * 1.4 });
  }

  // Subtle ambient lantern-glow points across lower horizon
  const lakeLanternCount = isMobile ? 7 : 14;
  const lakeLanterns = [];
  for (let i = 0; i < lakeLanternCount; i += 1) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: i % 3 === 0 ? 0xffc864 : 0xffdf8e,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const bx = -7.5 + (i / (lakeLanternCount - 1)) * 15 + (Math.random() - 0.5) * 1.1;
    const by = -2.4 + (Math.random() - 0.5) * 2.2;
    const scale = 0.55 + Math.random() * 0.75;
    sp.position.set(bx, by, 1.3);
    sp.scale.setScalar(scale);
    backdropGroup.add(sp);
    lakeLanterns.push({
      sp,
      bx,
      by,
      scale,
      phase: Math.random() * Math.PI * 2,
    });
  }

  let disposed = false;
  let backdropTex = null;
  let backdropAspect = 1920 / 1080;
  let targetBackdropOpacity = 0.54;
  let targetVeilOpacity = 0;

  const sizeBackdropCover = () => {
    const dist = camera.position.z - backdropGroup.position.z;
    const viewH = 2 * Math.tan((camera.fov * Math.PI) / 360) * dist;
    const viewW = viewH * camera.aspect;
    const overscan = 1.18;
    let planeW = viewW * overscan;
    let planeH = planeW / backdropAspect;
    if (planeH < viewH * overscan) {
      planeH = viewH * overscan;
      planeW = planeH * backdropAspect;
    }
    backdropMesh.scale.set(planeW, planeH, 1);
    lumosVeilMesh.scale.set(viewW * 1.35, viewH * 1.35, 1);
  };
  sizeBackdropCover();

  const THEME_BACKDROPS = {
    nox: ['assets/images/bg-black.webp', 'assets/images/bg-black.jpg'],
    lumos: ['assets/images/bg-white.webp', 'assets/images/bg-white.jpg'],
  };
  const texLoader = new THREE.TextureLoader();
  const themeTextures = { nox: null, lumos: null };
  const themeLoading = { nox: false, lumos: false };

  const getCurrentThemeKey = () =>
    document.documentElement.getAttribute('data-theme') === 'lumos' ? 'lumos' : 'nox';

  const setActiveBackdropTexture = (tex) => {
    if (!tex || disposed) return;
    if (backdropTex && backdropTex !== tex && backdropTex !== themeTextures.nox && backdropTex !== themeTextures.lumos) {
      backdropTex.dispose();
    }
    backdropTex = tex;
    if (tex.image && tex.image.width && tex.image.height) {
      backdropAspect = tex.image.width / tex.image.height;
      sizeBackdropCover();
    }
    if (backdropMat.map !== tex) {
      backdropMat.map = tex;
      backdropMat.needsUpdate = true;
    }
  };

  const loadThemeBackdrop = (themeKey) => {
    if (disposed || themeTextures[themeKey] || themeLoading[themeKey]) return;
    themeLoading[themeKey] = true;
    const [primaryUrl, fallbackUrl] = THEME_BACKDROPS[themeKey];

    const onLoaded = (tex) => {
      themeLoading[themeKey] = false;
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      if (themeTextures[themeKey] && themeTextures[themeKey] !== tex) {
        themeTextures[themeKey].dispose();
      }
      themeTextures[themeKey] = tex;
      if (getCurrentThemeKey() === themeKey) {
        setActiveBackdropTexture(tex);
      }
    };

    texLoader.load(
      primaryUrl,
      onLoaded,
      undefined,
      () => {
        texLoader.load(
          fallbackUrl,
          onLoaded,
          undefined,
          () => {
            themeLoading[themeKey] = false;
          }
        );
      }
    );
  };

  loadThemeBackdrop(getCurrentThemeKey());

  // Helper to convert outer-margin lane (-1..1) and depth z into world X/Y strictly outside .container
  const getMarginPosition = (side, normY, zDepth, edgeFracOverride) => {
    const dist = camera.position.z - zDepth;
    const halfH = Math.tan((camera.fov * Math.PI) / 360) * dist;
    const halfW = halfH * camera.aspect;
    const defaultEdge = window.innerWidth >= 1340 ? 0.925 : 0.955;
    const marginFrac = edgeFracOverride ?? defaultEdge;
    return {
      x: side * halfW * marginFrac,
      y: normY * halfH,
      z: zDepth,
    };
  };

  // 1. Procedural Floating Spellbook (placed strictly in outer left desktop margin)
  const spellbook = createFloatingSpellbook(glowTex);
  spellbook.book.scale.setScalar(0.56);
  spellbook.book.rotation.set(0.38, 0.48, -0.14);
  scene.add(spellbook.book);

  // 2. Glowing Magical Orbs in far outer margins
  const orbSpecs = isMobile
    ? [
        { side: -1, normY: 0.62, z: -2.5, color: 0xe8c86b, scale: 0.36 },
        { side: 1, normY: -0.58, z: -3.2, color: 0x34d399, scale: 0.38 },
      ]
    : [
        { side: -1, normY: 0.64, z: -2.4, color: 0xe8c86b, scale: 0.44 },
        { side: 1, normY: 0.48, z: -4.2, color: 0x34d399, scale: 0.5 },
        { side: -1, normY: -0.58, z: -3.6, color: 0x2dd4bf, scale: 0.42 },
        { side: 1, normY: -0.64, z: -2.8, color: 0xffd86b, scale: 0.44 },
      ];

  const orbs = orbSpecs.map((spec, idx) => {
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 12, 12),
      new THREE.MeshBasicMaterial({ color: spec.color })
    );
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: spec.color,
        transparent: true,
        opacity: isMobile ? 0.36 : 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.scale.setScalar(spec.scale * 2.0);
    group.add(core, halo);
    scene.add(group);
    return {
      group,
      halo,
      spec,
      phase: idx * 1.7,
      parallax: 0.45 + idx * 0.14,
    };
  });

  // 3. Drifting Gold & Emerald Dust / Spell Particles (biased toward outer margins)
  const dustCount = isMobile ? 48 : 150;
  const dustPos = new Float32Array(dustCount * 3);
  const dustCol = new Float32Array(dustCount * 3);
  const dustMeta = [];

  for (let i = 0; i < dustCount; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const lane = isMobile ? 0.72 + Math.random() * 0.28 : 0.8 + Math.random() * 0.2;
    const z = -6 + Math.random() * 8;
    const pos = getMarginPosition(side, (Math.random() - 0.5) * 2.1, z, lane);

    dustPos[i * 3] = pos.x;
    dustPos[i * 3 + 1] = pos.y;
    dustPos[i * 3 + 2] = z;

    const isEmerald = i % 3 !== 0;
    dustCol[i * 3] = isEmerald ? 0.18 : 0.96;
    dustCol[i * 3 + 1] = isEmerald ? 0.84 : 0.82;
    dustCol[i * 3 + 2] = isEmerald ? 0.62 : 0.38;

    dustMeta.push({
      side,
      lane,
      z,
      speedY: 0.16 + Math.random() * 0.28,
      driftPhase: Math.random() * Math.PI * 2,
      baseY: pos.y,
    });
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustMat = new THREE.PointsMaterial({
    map: glowTex,
    size: isMobile ? 0.15 : 0.2,
    vertexColors: true,
    transparent: true,
    opacity: isMobile ? 0.45 : 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // 4. Lazy-loaded Floating Candles (38 scattered on desktop, 14 on mobile) & Broomstick
  const candleInstances = [];
  let broomInstance = null;

  const desktopCandleCount = 38;
  const mobileCandleCount = 14;
  const targetCandleCount = isMobile ? mobileCandleCount : desktopCandleCount;
  const candleSpecs = Array.from({ length: targetCandleCount }, (_, idx) => {
    const isOuterMargin = idx < (isMobile ? 5 : 16);
    if (isOuterMargin) {
      const side = idx % 2 === 0 ? -1 : 1;
      const band = Math.floor(idx / 2);
      const normY = ((band * 0.27) % 1.72) - 0.86 + (Math.random() - 0.5) * 0.18;
      return {
        mode: 'margin',
        side,
        normY,
        edgeFrac: 0.895 + Math.random() * 0.075,
        z: -1.2 - Math.random() * 3.4,
        scale: (isMobile ? 0.36 : 0.52) + Math.random() * 0.3,
        haloOpacity: isMobile ? 0.32 : 0.52,
      };
    }
    // Distant Hogwarts Great Hall sky & mid-background depth candles
    return {
      mode: 'sky',
      normX: (Math.random() - 0.5) * 1.88,
      normY: (Math.random() - 0.45) * 1.68,
      z: -4.8 - Math.random() * 5.6,
      scale: 0.26 + Math.random() * 0.32,
      haloOpacity: 0.3 + Math.random() * 0.22,
    };
  });

  // Defer secondary theme texture & GLB network requests slightly so hero paint stays priority
  const lazyTimer = window.setTimeout(() => {
    if (disposed) return;
    loadThemeBackdrop(getCurrentThemeKey() === 'lumos' ? 'nox' : 'lumos');

    loadNormalizedGLB('assets/models/floating-candle.glb', 0.82)
      .then((template) => {
        if (disposed) return;
        candleSpecs.forEach((spec, idx) => {
          const holder = new THREE.Group();
          const model = template.clone(true);
          model.scale.setScalar(spec.scale);
          holder.add(model);

          // Soft warm candle flame halo
          const flameHalo = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0xffca6b,
              transparent: true,
              opacity: spec.haloOpacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          flameHalo.scale.setScalar(0.5 * spec.scale);
          flameHalo.position.set(0, 0.4 * spec.scale, 0);
          holder.add(flameHalo);

          let light = null;
          if (!isMobile && spec.mode === 'margin' && idx < 2) {
            light = new THREE.PointLight(0xffb85c, 0.85, 4.5, 1.8);
            light.position.set(0, 0.44 * spec.scale, 0.2);
            holder.add(light);
          }

          scene.add(holder);
          candleInstances.push({
            holder,
            flameHalo,
            light,
            spec,
            phase: idx * 0.95 + Math.random() * 2.0,
            parallax: 0.4 + (idx % 4) * 0.16,
            bobAmp: 0.14 + Math.random() * 0.14,
          });
        });
      })
      .catch(() => {});

    if (window.innerWidth >= 900) {
      loadNormalizedGLB('assets/models/broomstick.glb', 1.85)
        .then((broom) => {
          if (disposed) return;
          broom.rotation.set(0.18, -0.52, -0.2);
          scene.add(broom);
          broomInstance = broom;
        })
        .catch(() => {});
    }
  }, 450);

  // Scroll-linked + Cursor parallax & Nox/Lumos theme sync
  let targetScrollY = window.scrollY || 0;
  let smoothScrollY = targetScrollY;
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;

  const onScroll = () => {
    targetScrollY = window.scrollY || 0;
  };
  const onPointerMove = (e) => {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    targetMouseX = (e.clientX / vw) * 2 - 1;
    targetMouseY = -((e.clientY / vh) * 2 - 1);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const applyThemeTone = () => {
    const themeKey = getCurrentThemeKey();
    const isLumos = themeKey === 'lumos';
    const baseDustOpacity = isMobile ? 0.45 : 0.62;
    dustMat.opacity = isLumos ? baseDustOpacity * 0.45 : baseDustOpacity;
    hemi.intensity = isLumos ? 1.15 : 0.85;
    targetBackdropOpacity = isLumos ? 0.34 : 0.54;
    targetVeilOpacity = isLumos ? 0.24 : 0;
    for (const l of lakeLanterns) {
      l.sp.material.opacity = isLumos ? 0.12 : 0.42;
    }
    for (const m of lakeMistSprites) {
      m.sp.material.opacity = isLumos ? 0.04 : 0.14;
    }

    if (themeTextures[themeKey]) {
      setActiveBackdropTexture(themeTextures[themeKey]);
    } else {
      loadThemeBackdrop(themeKey);
    }
  };
  applyThemeTone();

  const themeObserver = new MutationObserver(applyThemeTone);
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });

  const onResize = () => {
    if (disposed) return;
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    sizeBackdropCover();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(w, h, false);
  };
  window.addEventListener('resize', onResize);

  let rafId = null;
  let lastTime = performance.now();

  const tick = (now) => {
    if (disposed || document.hidden) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    smoothScrollY += (targetScrollY - smoothScrollY) * Math.min(1, dt * 6);
    smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 3.5);
    smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 3.5);

    const docMax = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const scrollFrac = Math.max(0, Math.min(1, smoothScrollY / docMax));
    const scrollNorm = smoothScrollY / Math.max(600, window.innerHeight);

    // 0. Update 3D Black Lake backdrop parallax, lantern flicker & Lumos/Nox opacity
    if (backdropTex) {
      backdropMat.opacity += (targetBackdropOpacity - backdropMat.opacity) * Math.min(1, dt * 4);
    }
    lumosVeilMat.opacity += (targetVeilOpacity - lumosVeilMat.opacity) * Math.min(1, dt * 4);

    backdropGroup.position.x = -smoothMouseX * 0.55;
    backdropGroup.position.y = -smoothMouseY * 0.35 + (scrollFrac - 0.5) * 1.15;
    backdropGroup.rotation.y = smoothMouseX * 0.032;
    backdropGroup.rotation.x = -smoothMouseY * 0.022;

    for (const m of lakeMistSprites) {
      m.sp.position.x = m.baseX + Math.sin(t * 0.28 + m.phase) * 1.1;
    }
    for (const l of lakeLanterns) {
      const flicker = 0.84 + Math.sin(t * 3.2 + l.phase) * 0.16;
      l.sp.position.x = l.bx + Math.sin(t * 0.35 + l.phase) * 0.18;
      l.sp.position.y = l.by + Math.cos(t * 0.75 + l.phase) * 0.08;
      l.sp.scale.setScalar(l.scale * flicker);
    }

    const vw = window.innerWidth;
    const showDesktopMarginProps = vw >= 1340;
    const showSideCandles = vw >= 1280;

    // 1. Floating spellbook strictly in outer left desktop margin (omitted when gutter is narrow)
    spellbook.book.visible = showDesktopMarginProps;
    if (showDesktopMarginProps) {
      const bookPos = getMarginPosition(-1, -0.24, -1.6, 0.935);
      spellbook.book.position.set(
        bookPos.x,
        bookPos.y + Math.sin(t * 1.15) * 0.22 + ((scrollNorm * 0.8) % 3.2) * 0.14,
        bookPos.z
      );
      spellbook.book.rotation.y = 0.42 + Math.sin(t * 0.55) * 0.16;
      spellbook.leftFlap.rotation.z = -0.18 + Math.sin(t * 2.4) * 0.18;
      spellbook.rightFlap.rotation.z = 0.18 - Math.sin(t * 2.4 + 0.5) * 0.18;
      spellbook.runeGlow.material.opacity = 0.34 + Math.sin(t * 2.8) * 0.12;
    }

    // 2. Far-margin broomstick strictly in outer right desktop margin
    if (broomInstance) {
      broomInstance.visible = showDesktopMarginProps;
      if (showDesktopMarginProps) {
        const broomPos = getMarginPosition(1, 0.28, -4.4, 0.935);
        broomInstance.position.set(
          broomPos.x,
          broomPos.y + Math.sin(t * 0.85) * 0.28 - (scrollNorm % 4) * 0.12,
          broomPos.z
        );
        broomInstance.rotation.z = -0.2 + Math.sin(t * 0.95) * 0.08;
        broomInstance.rotation.x = 0.16 + Math.cos(t * 0.7) * 0.06;
      }
    }

    // 3. Scattered Hogwarts Floating Candles (outer margins + deep background sky)
    const isLumos = getCurrentThemeKey() === 'lumos';
    for (const c of candleInstances) {
      if (c.spec.mode === 'margin') {
        c.holder.visible = showSideCandles || vw < 900;
        if (!c.holder.visible) continue;
        const base = getMarginPosition(c.spec.side, c.spec.normY, c.spec.z, vw < 900 ? 0.96 : c.spec.edgeFrac);
        const wrapOffset = (((scrollNorm * c.parallax + c.phase) % 2.6) - 1.3) * 0.45;
        c.holder.position.set(
          base.x + Math.sin(t * 0.6 + c.phase) * 0.06,
          base.y + Math.sin(t * 1.3 + c.phase) * c.bobAmp + wrapOffset,
          base.z
        );
      } else {
        c.holder.visible = true;
        const dist = camera.position.z - c.spec.z;
        const halfH = Math.tan((camera.fov * Math.PI) / 360) * dist;
        const halfW = halfH * camera.aspect;
        const wrapOffset = (((scrollNorm * c.parallax + c.phase) % 2.8) - 1.4) * 0.4;
        c.holder.position.set(
          c.spec.normX * halfW + Math.sin(t * 0.45 + c.phase) * 0.16,
          c.spec.normY * halfH + Math.sin(t * 1.15 + c.phase) * c.bobAmp + wrapOffset,
          c.spec.z
        );
      }
      c.holder.rotation.y = Math.sin(t * 0.5 + c.phase) * 0.32;
      const flicker = 0.88 + Math.sin(t * 12 + c.phase * 4) * 0.12;
      c.flameHalo.scale.setScalar(0.5 * c.spec.scale * flicker);
      c.flameHalo.material.opacity = (isLumos ? 0.35 : 1.0) * c.spec.haloOpacity;
      if (c.light) c.light.intensity = (isLumos ? 0.35 : 0.82) * flicker;
    }

    // 4. Outer-edge glowing magical orbs
    const orbEdge = vw < 900 ? 0.955 : 0.93;
    for (const orb of orbs) {
      const base = getMarginPosition(orb.spec.side, orb.spec.normY, orb.spec.z, orbEdge);
      orb.group.position.set(
        base.x + Math.cos(t * 0.7 + orb.phase) * 0.08,
        base.y + Math.sin(t * 1.1 + orb.phase) * 0.24 + Math.sin(scrollNorm + orb.phase) * 0.25,
        base.z
      );
      const pulse = 1 + Math.sin(t * 2.5 + orb.phase) * 0.16;
      orb.halo.scale.setScalar(orb.spec.scale * 2.0 * pulse);
    }

    // 5. Drifting margin stardust
    for (let i = 0; i < dustCount; i += 1) {
      const meta = dustMeta[i];
      meta.baseY += meta.speedY * dt;
      if (meta.baseY > 7.5) meta.baseY = -7.5;
      const base = getMarginPosition(meta.side, 0, meta.z, meta.lane);
      dustPos[i * 3] = base.x + Math.sin(t * 0.6 + meta.driftPhase) * 0.22;
      dustPos[i * 3 + 1] = meta.baseY + Math.sin(scrollNorm + meta.driftPhase) * 0.25;
    }
    dustGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const onVisChange = () => {
    if (!document.hidden && !disposed && rafId === null) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    } else if (document.hidden && rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  };
  document.addEventListener('visibilitychange', onVisChange);

  const destroy = () => {
    if (disposed) return;
    disposed = true;
    window.clearTimeout(lazyTimer);
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    themeObserver.disconnect();
    document.removeEventListener('visibilitychange', onVisChange);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    if (backdropTex) backdropTex.dispose();
    if (themeTextures.nox && themeTextures.nox !== backdropTex) themeTextures.nox.dispose();
    if (themeTextures.lumos && themeTextures.lumos !== backdropTex) themeTextures.lumos.dispose();
    themeTextures.nox = null;
    themeTextures.lumos = null;
    mistMat.dispose();
    glowTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { destroy };
}

/**
 * Mount a 3D Tornado-Like Revolving Black Hole inside #blackhole-canvas
 * (in #marauders-map -> .year-spiral-dial). Features a pitch-black event horizon core,
 * photon ring, multi-layered 3D helical tornado spiral ribbons, swirling accretion
 * vortex, and inward-spiraling emerald-gold dust accelerating with window.__blackHoleScrollBoost.
 * @returns {{ destroy: () => void }}
 */
export function initBlackHole3D() {
  const canvas = resolveCanvasElement('blackhole-canvas', 'blackhole-canvas');
  if (!canvas) {
    return { destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.22 });
  if (!renderer) {
    return { destroy: () => {} };
  }

  const reduced = isReducedMotion();
  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();

  const getSize = () => {
    const rect = canvas.getBoundingClientRect();
    const s = Math.max(180, Math.round(Math.min(rect.width || 270, rect.height || 270)));
    return { width: s, height: s };
  };
  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
  camera.position.set(0, 1.35, 5.15);
  camera.lookAt(0, -0.08, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);

  // Outer ambient gravitational glow
  const outerHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xd99b38,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  outerHalo.scale.set(4.4, 4.4, 1);
  outerHalo.position.z = -0.5;
  scene.add(outerHalo);

  // Pitch-black Event Horizon Core
  const horizonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0x010205 })
  );
  scene.add(horizonMesh);

  // Bright thin Photon Ring facing camera
  const photonRingMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float ring = exp(-pow((r - 0.51) * 26.0, 2.0));
        float shimmer = 0.84 + 0.16 * sin(ang * 8.0 - uTime * 4.2);
        vec3 col = mix(vec3(0.92, 0.65, 0.24), vec3(1.0, 0.96, 0.84), ring);
        float alpha = ring * shimmer * 0.96;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const photonPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), photonRingMat);
  photonPlane.lookAt(camera.position);
  scene.add(photonPlane);

  // Tornado Vortex Group (tilted slightly toward viewer so 3D funnel depth reads clearly)
  const vortexGroup = new THREE.Group();
  vortexGroup.rotation.set(0.22, 0, -0.14);
  scene.add(vortexGroup);

  // Swirling Equatorial Accretion Vortex Disk
  const accretionMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vPos;
      uniform float uTime;
      void main() {
        float r = length(vPos.xy);
        float normR = clamp((r - 0.62) / 1.48, 0.0, 1.0);
        float ang = atan(vPos.y, vPos.x);

        float spiral1 = sin(ang * 4.0 - r * 11.0 + uTime * 3.8);
        float spiral2 = cos(ang * 7.0 - r * 18.0 + uTime * 5.6);
        float turbulence = 0.55 + 0.26 * spiral1 + 0.16 * spiral2;

        float doppler = 0.8 + 0.25 * cos(ang + 0.5);
        float innerFade = smoothstep(0.0, 0.08, normR);
        float outerFade = 1.0 - smoothstep(0.3, 1.0, normR);

        vec3 hotCore = vec3(1.0, 0.95, 0.80);
        vec3 goldPlasma = vec3(0.92, 0.66, 0.24);
        vec3 emeraldEdge = vec3(0.10, 0.62, 0.44);
        vec3 col = mix(hotCore, goldPlasma, smoothstep(0.04, 0.46, normR));
        col = mix(col, emeraldEdge, smoothstep(0.58, 1.0, normR));

        float alpha = innerFade * outerFade * clamp(turbulence, 0.0, 1.2) * doppler * 0.88;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const accretionDisk = new THREE.Mesh(
    new THREE.RingGeometry(0.62, 2.1, 96, 2),
    accretionMat
  );
  accretionDisk.rotation.x = -Math.PI / 2;
  vortexGroup.add(accretionDisk);

  // Multi-layered 3D Helical Tornado Spiral Ribbons pulling inward toward the dark core
  const ribbonGroup = new THREE.Group();
  vortexGroup.add(ribbonGroup);

  const ribbonSpecs = [
    { turns: 2.6, yStart: 1.08, yEnd: -0.05, rStart: 1.95, rEnd: 0.6, thickness: 0.028, color: 0xe8c86b, opacity: 0.72, phase: 0 },
    { turns: 2.8, yStart: 0.92, yEnd: -0.1, rStart: 1.78, rEnd: 0.58, thickness: 0.022, color: 0x34d399, opacity: 0.62, phase: (Math.PI * 2) / 5 },
    { turns: 2.4, yStart: 0.75, yEnd: -0.04, rStart: 1.65, rEnd: 0.62, thickness: 0.024, color: 0xfff0c2, opacity: 0.68, phase: (Math.PI * 4) / 5 },
    { turns: 2.7, yStart: -0.95, yEnd: 0.04, rStart: 1.82, rEnd: 0.6, thickness: 0.024, color: 0xd99b38, opacity: 0.6, phase: (Math.PI * 6) / 5 },
    { turns: 2.5, yStart: -0.78, yEnd: 0.02, rStart: 1.62, rEnd: 0.58, thickness: 0.02, color: 0x10b981, opacity: 0.54, phase: (Math.PI * 8) / 5 },
  ];

  ribbonSpecs.forEach((spec) => {
    const pts = [];
    const steps = 64;
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      const easeR = Math.pow(1 - f, 0.75);
      const r = spec.rEnd + (spec.rStart - spec.rEnd) * easeR;
      const y = spec.yStart + (spec.yEnd - spec.yStart) * Math.pow(f, 0.85);
      const ang = spec.phase + f * Math.PI * 2 * spec.turns;
      pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 68, spec.thickness, 6, false),
      new THREE.MeshBasicMaterial({
        color: spec.color,
        transparent: true,
        opacity: spec.opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ribbonGroup.add(tube);
  });

  // Inward-Spiraling 3D Tornado Dust & Emerald-Gold Spark Particles
  const dustCount = isMobile ? 115 : 250;
  const bhPos = new Float32Array(dustCount * 3);
  const bhCol = new Float32Array(dustCount * 3);
  const bhParticles = [];

  for (let i = 0; i < dustCount; i += 1) {
    const tNorm = Math.random();
    const r = 0.64 + tNorm * 1.45;
    const angle = Math.random() * Math.PI * 2;
    const funnelSign = i % 3 === 0 ? -1 : 1;
    const funnelH = funnelSign * Math.pow(tNorm, 1.35) * (0.25 + Math.random() * 0.9);
    bhParticles.push({
      r,
      angle,
      funnelSign,
      heightScale: 0.25 + Math.random() * 0.9,
      speed: 0.85 + Math.random() * 0.7,
    });
    bhPos[i * 3] = Math.cos(angle) * r;
    bhPos[i * 3 + 1] = funnelH;
    bhPos[i * 3 + 2] = Math.sin(angle) * r;

    const isGold = i % 3 !== 0;
    bhCol[i * 3] = isGold ? 1.0 : 0.22;
    bhCol[i * 3 + 1] = isGold ? 0.85 : 0.88;
    bhCol[i * 3 + 2] = isGold ? 0.46 : 0.62;
  }

  const bhGeo = new THREE.BufferGeometry();
  bhGeo.setAttribute('position', new THREE.BufferAttribute(bhPos, 3));
  bhGeo.setAttribute('color', new THREE.BufferAttribute(bhCol, 3));
  const bhPoints = new THREE.Points(
    bhGeo,
    new THREE.PointsMaterial({
      map: glowTex,
      size: 0.12,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  vortexGroup.add(bhPoints);

  renderer.render(scene, camera);

  let disposed = false;
  if (reduced) {
    const destroyReduced = () => {
      if (disposed) return;
      disposed = true;
      glowTex.dispose();
      disposeRenderer(renderer, scene, { loseContext: true });
    };
    window.addEventListener('pagehide', destroyReduced, { once: true });
    return { destroy: destroyReduced };
  }

  const onResize = () => {
    if (disposed) return;
    const { width, height } = getSize();
    renderer.setPixelRatio(getCappedPixelRatio());
    renderer.setSize(width, height, false);
  };
  window.addEventListener('resize', onResize);

  let isVisible = true;
  let rafId = null;
  let lastTime = performance.now();
  let swirlPhase = 0;
  let smoothBoost = 0;

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const rawBoost = Number(window.__blackHoleScrollBoost) || 0;
    smoothBoost += (Math.min(5.0, Math.max(0, rawBoost)) - smoothBoost) * Math.min(1, dt * 6);
    const speedFactor = 1 + smoothBoost * 2.4;
    swirlPhase += dt * speedFactor;

    photonRingMat.uniforms.uTime.value = swirlPhase;
    accretionMat.uniforms.uTime.value = swirlPhase;

    // Constant tornado revolution of the 3D funnel ribbons around the dark core
    ribbonGroup.rotation.y = -swirlPhase * 1.35;
    vortexGroup.rotation.y = Math.sin(swirlPhase * 0.35) * 0.12;

    // Update inward-spiraling 3D tornado dust & emerald-gold sparks
    for (let i = 0; i < dustCount; i += 1) {
      const p = bhParticles[i];
      const keplerOmega = (p.speed * speedFactor) / Math.pow(Math.max(0.62, p.r), 1.3);
      p.angle += keplerOmega * dt;
      p.r -= dt * (0.14 * speedFactor);
      if (p.r < 0.6) {
        p.r = 1.92 + Math.random() * 0.25;
        p.angle = Math.random() * Math.PI * 2;
      }
      const tNorm = Math.max(0, (p.r - 0.62) / 1.48);
      bhPos[i * 3] = Math.cos(p.angle) * p.r;
      bhPos[i * 3 + 1] = p.funnelSign * Math.pow(tNorm, 1.35) * p.heightScale;
      bhPos[i * 3 + 2] = Math.sin(p.angle) * p.r;
    }
    bhGeo.attributes.position.needsUpdate = true;

    outerHalo.material.opacity = 0.3 + Math.sin(swirlPhase * 2) * 0.04 + Math.min(0.2, smoothBoost * 0.05);

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(tick);
  };

  const stopVis = observeElementVisibility(canvas.parentElement || canvas, (visible) => {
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
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    glowTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { destroy };
}
