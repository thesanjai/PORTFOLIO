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

  return { book, leftFlap, rightFlap, runeGlow, coverMat, spineMat, pageMat };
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
    const overscan = 1.28;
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
    lumos: ['assets/images/bg-black.webp', 'assets/images/bg-black.jpg'],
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
  let blackCandleTemplate = null;
  let blackSpellbook = null;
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

          let blackModel = null;
          if (blackCandleTemplate) {
            blackModel = blackCandleTemplate.clone(true);
            blackModel.scale.setScalar(spec.scale);
            blackModel.visible = false;
            holder.add(blackModel);
          }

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
            lightModel: model,
            blackModel,
            flameHalo,
            light,
            spec,
            phase: idx * 0.95 + Math.random() * 2.0,
            parallax: 0.4 + (idx % 4) * 0.16,
            bobAmp: 0.14 + Math.random() * 0.14,
          });
        });
        syncCandleAndBookTheme(getCurrentThemeKey() === 'lumos');
      })
      .catch(() => {});

    loadNormalizedGLB('assets/models/black-candle.glb', 0.82)
      .then((template) => {
        if (disposed) return;
        blackCandleTemplate = template;
        for (const c of candleInstances) {
          if (!c.blackModel) {
            const bm = template.clone(true);
            bm.scale.setScalar(c.spec.scale);
            bm.visible = false;
            c.holder.add(bm);
            c.blackModel = bm;
          }
        }
        syncCandleAndBookTheme(getCurrentThemeKey() === 'lumos');
      })
      .catch(() => {});

    loadNormalizedGLB('assets/models/black-spellbook.glb', 1.35)
      .then((bookModel) => {
        if (disposed) return;
        bookModel.visible = false;
        scene.add(bookModel);
        blackSpellbook = bookModel;
        syncCandleAndBookTheme(getCurrentThemeKey() === 'lumos');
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

  const syncCandleAndBookTheme = (isLumos) => {
    for (const c of candleInstances) {
      if (c.lightModel && c.blackModel) {
        c.lightModel.visible = !isLumos;
        c.blackModel.visible = isLumos;
      } else if (c.lightModel) {
        c.lightModel.visible = true;
      }
    }

    if (spellbook) {
      if (isLumos && !blackSpellbook) {
        spellbook.coverMat.color.setHex(0x111317);
        spellbook.spineMat.color.setHex(0x111317);
        spellbook.pageMat.color.setHex(0x1c2026);
        spellbook.pageMat.emissiveIntensity = 0.05;
      } else {
        spellbook.coverMat.color.setHex(0x0b3d2e);
        spellbook.spineMat.color.setHex(0xd4af37);
        spellbook.pageMat.color.setHex(0xf4e7c5);
        spellbook.pageMat.emissiveIntensity = 0.35;
      }
    }
  };

  const applyThemeTone = () => {
    const themeKey = getCurrentThemeKey();
    const isLumos = themeKey === 'lumos';
    const baseDustOpacity = isMobile ? 0.45 : 0.62;
    dustMat.opacity = isLumos ? baseDustOpacity * 0.45 : baseDustOpacity;
    hemi.intensity = isLumos ? 1.15 : 0.85;
    targetBackdropOpacity = 0.54;
    targetVeilOpacity = 0;
    for (const l of lakeLanterns) {
      l.sp.material.opacity = isLumos ? 0.12 : 0.42;
    }
    for (const m of lakeMistSprites) {
      m.sp.material.opacity = isLumos ? 0.04 : 0.14;
    }

    syncCandleAndBookTheme(isLumos);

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

    backdropGroup.position.x = -smoothMouseX * 0.70;
    backdropGroup.position.y = -smoothMouseY * 0.43 + (scrollFrac - 0.5) * 1.15;
    backdropGroup.rotation.y = smoothMouseX * 0.041;
    backdropGroup.rotation.x = -smoothMouseY * 0.028;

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

    const isLumos = getCurrentThemeKey() === 'lumos';

    // 1. Floating spellbook strictly in outer left desktop margin (omitted when gutter is narrow)
    const useBlackBook = isLumos && Boolean(blackSpellbook);
    spellbook.book.visible = showDesktopMarginProps && !useBlackBook;
    if (blackSpellbook) {
      blackSpellbook.visible = showDesktopMarginProps && useBlackBook;
    }
    if (showDesktopMarginProps) {
      const bookPos = getMarginPosition(-1, -0.24, -1.6, 0.935);
      const bookY = bookPos.y + Math.sin(t * 1.15) * 0.22 + ((scrollNorm * 0.8) % 3.2) * 0.14;
      const bookRotY = 0.42 + Math.sin(t * 0.55) * 0.16;
      if (useBlackBook) {
        blackSpellbook.position.set(bookPos.x, bookY, bookPos.z);
        blackSpellbook.rotation.set(0.24, bookRotY, Math.sin(t * 0.8) * 0.06);
      } else {
        spellbook.book.position.set(bookPos.x, bookY, bookPos.z);
        spellbook.book.rotation.y = bookRotY;
        spellbook.leftFlap.rotation.z = -0.18 + Math.sin(t * 2.4) * 0.18;
        spellbook.rightFlap.rotation.z = 0.18 - Math.sin(t * 2.4 + 0.5) * 0.18;
        spellbook.runeGlow.material.opacity = 0.34 + Math.sin(t * 2.8) * 0.12;
      }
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
 * Create seamless procedural diamond snake-scale bump & roughness CanvasTextures.
 * @returns {{ bumpTex: THREE.CanvasTexture, roughTex: THREE.CanvasTexture }}
 */
function createObsidianScaleTextures() {
  const size = 256;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (bCtx && rCtx) {
    bCtx.fillStyle = '#181a1f';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d8';
    rCtx.fillRect(0, 0, size, size);

    const cols = 8;
    const rows = 8;
    const cellW = size / cols;
    const cellH = size / rows;

    for (let row = -1; row <= rows; row += 1) {
      const offsetX = row % 2 === 0 ? 0 : cellW * 0.5;
      for (let col = -1; col <= cols; col += 1) {
        const cx = col * cellW + offsetX;
        const cy = row * cellH;
        const hw = cellW * 0.52;
        const hh = cellH * 0.62;

        // Diamond scale bump gradient (bright raised center ridge, dark sutures)
        const bGrad = bCtx.createRadialGradient(cx, cy - hh * 0.08, 1, cx, cy, hw);
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.58, '#a3a8b3');
        bGrad.addColorStop(1, '#181a1f');

        bCtx.beginPath();
        bCtx.moveTo(cx, cy - hh);
        bCtx.quadraticCurveTo(cx + hw * 0.85, cy - hh * 0.15, cx, cy + hh);
        bCtx.quadraticCurveTo(cx - hw * 0.85, cy - hh * 0.15, cx, cy - hh);
        bCtx.closePath();
        bCtx.fillStyle = bGrad;
        bCtx.fill();

        bCtx.strokeStyle = '#0e1014';
        bCtx.lineWidth = 1.6;
        bCtx.stroke();

        // Roughness map: glossy center ridge (#444) vs matte scale border (#ccc)
        const rGrad = rCtx.createRadialGradient(cx, cy, 1, cx, cy, hw);
        rGrad.addColorStop(0, '#424248');
        rGrad.addColorStop(0.65, '#7c7e88');
        rGrad.addColorStop(1, '#d4d4d8');

        rCtx.beginPath();
        rCtx.moveTo(cx, cy - hh);
        rCtx.quadraticCurveTo(cx + hw * 0.85, cy - hh * 0.15, cx, cy + hh);
        rCtx.quadraticCurveTo(cx - hw * 0.85, cy - hh * 0.15, cx, cy - hh);
        rCtx.closePath();
        rCtx.fillStyle = rGrad;
        rCtx.fill();
      }
    }
  }

  const bumpTex = new THREE.CanvasTexture(bumpCanvas);
  bumpTex.wrapS = THREE.RepeatWrapping;
  bumpTex.wrapT = THREE.RepeatWrapping;
  bumpTex.repeat.set(20, 3);

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.wrapS = THREE.RepeatWrapping;
  roughTex.wrapT = THREE.RepeatWrapping;
  roughTex.repeat.set(20, 3);

  return { bumpTex, roughTex };
}

/**
 * Build a smooth tapered 3D tube BufferGeometry along a CatmullRomCurve3.
 */
function createTaperedSerpentBodyGeometry(curve, tubularSegments = 140, radialSegments = 18) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i += 1) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    N.copy(frames.normals[i]);
    B.copy(frames.binormals[i]);

    // Neck -> muscular mid-body -> sharp tapered tail tip
    let radius = 0.14;
    if (u < 0.08) {
      radius = 0.115 + (u / 0.08) * 0.045;
    } else if (u < 0.42) {
      radius = 0.16 + Math.sin(((u - 0.08) / 0.34) * (Math.PI / 2)) * 0.025;
    } else {
      const tailT = (u - 0.42) / 0.58;
      radius = 0.185 * (1 - Math.pow(tailT, 1.45)) + 0.014;
    }

    for (let j = 0; j <= radialSegments; j += 1) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = -Math.cos(theta);

      // Slight vertical flatten for realistic snake cross-section
      normal.x = cosT * N.x + sinT * B.x;
      normal.y = cosT * N.y + sinT * B.y;
      normal.z = cosT * N.z + sinT * B.z;
      normal.normalize();

      vertex.x = P.x + radius * normal.x;
      vertex.y = P.y + radius * normal.y;
      vertex.z = P.z + radius * 0.88 * normal.z;

      positions.push(vertex.x, vertex.y, vertex.z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < tubularSegments; i += 1) {
    for (let j = 0; j < radialSegments; j += 1) {
      const a = (radialSegments + 1) * i + j;
      const b = (radialSegments + 1) * (i + 1) + j;
      const c = (radialSegments + 1) * (i + 1) + (j + 1);
      const d = (radialSegments + 1) * i + (j + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/**
 * Mount a realistic 3D Circular Black Serpent with Golden Eyes inside #blackhole-canvas
 * (270x310 stage under "Let's go back in time"). Frames #map-current-year in the center,
 * scales smoothly from 0.45 -> 1.18 via window.__marauderScrollProgress, and tilts subtly
 * with pointermove.
 * @returns {{ destroy: () => void }}
 */
export function initBlackHole3D() {
  const canvas = resolveCanvasElement('blackhole-canvas', 'blackhole-canvas');
  if (!canvas) {
    return { destroy: () => {} };
  }

  const renderer = createSafeRenderer(canvas, { alpha: true, toneMappingExposure: 1.25 });
  if (!renderer) {
    return { destroy: () => {} };
  }

  const reduced = isReducedMotion();
  const isMobile = isMobileOrLowPower();
  const scene = new THREE.Scene();

  const getSize = () => {
    const rect = canvas.getBoundingClientRect();
    return {
      width: Math.max(180, Math.round(rect.width) || 270),
      height: Math.max(200, Math.round(rect.height) || 310),
    };
  };
  const initSize = getSize();
  const camera = new THREE.PerspectiveCamera(40, initSize.width / initSize.height, 0.1, 30);
  camera.position.set(0, 0.08, 4.95);
  camera.lookAt(0, 0, 0);
  renderer.setSize(initSize.width, initSize.height, false);

  // Strong 3-Point Rim/Key Lighting so dark obsidian scales catch crisp specular highlights
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x05070a, 0.78);
  scene.add(hemiLight);

  const silverKey = new THREE.DirectionalLight(0xf1f5f9, 2.35);
  silverKey.position.set(-3.2, 4.2, 3.6);
  scene.add(silverKey);

  const goldRim = new THREE.DirectionalLight(0xffd46b, 1.55);
  goldRim.position.set(3.6, -2.6, 2.9);
  scene.add(goldRim);

  const topRim = new THREE.DirectionalLight(0x94a3b8, 1.25);
  topRim.position.set(0.4, 3.5, -3.2);
  scene.add(topRim);

  const goldEyePoint = new THREE.PointLight(0xffbe42, 1.85, 6.5, 1.5);
  goldEyePoint.position.set(1.2, 1.0, 1.8);
  scene.add(goldEyePoint);

  const emeraldBackLight = new THREE.PointLight(0x10b981, 1.25, 7.5, 1.5);
  emeraldBackLight.position.set(-1.5, -1.2, -1.6);
  scene.add(emeraldBackLight);

  const glowTex = createSoftGlowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const { bumpTex, roughTex } = createObsidianScaleTextures();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: 0x080a0d,
    metalness: 0.35,
    roughness: 0.38,
    bumpMap: bumpTex,
    bumpScale: 0.048,
    roughnessMap: roughTex,
  });

  const darkJawMat = new THREE.MeshStandardMaterial({
    color: 0x0c0f14,
    metalness: 0.3,
    roughness: 0.44,
  });

  const goldEyeMat = new THREE.MeshStandardMaterial({
    color: 0xffd452,
    emissive: 0xffae19,
    emissiveIntensity: 1.4,
    roughness: 0.14,
    metalness: 0.18,
  });

  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x040507 });
  const tongueMat = new THREE.MeshStandardMaterial({
    color: 0x6e101c,
    emissive: 0x2b050a,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });

  // Root Serpent Group (scaled 0.45 -> 1.18 via window.__marauderScrollProgress)
  const serpentGroup = new THREE.Group();
  serpentGroup.scale.setScalar(0.45);
  scene.add(serpentGroup);

  // Subtle emerald-gold mist halo behind the coil framing #map-current-year
  const coilAura = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0x10b981,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  coilAura.scale.set(3.4, 3.4, 1);
  coilAura.position.z = -0.45;
  serpentGroup.add(coilAura);

  // Build Circular Ouroboros Coil Curve (leaves center cleanly open for #map-current-year)
  const coilPts = [];
  const coilSamples = 64;
  const startAngle = Math.PI * 0.42; // Head perched near upper-right / top-right arc
  const totalSpan = Math.PI * 2.12;
  for (let i = 0; i <= coilSamples; i += 1) {
    const f = i / coilSamples;
    const ang = startAngle - f * totalSpan;
    const radialWave = Math.sin(f * Math.PI * 5.0) * 0.055;
    const r = 1.24 - f * 0.08 + radialWave;
    const zWave = Math.sin(f * Math.PI * 6.0) * 0.13 + (f > 0.72 ? (f - 0.72) * 0.45 : 0);
    coilPts.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, zWave));
  }
  const coilCurve = new THREE.CatmullRomCurve3(coilPts);
  const bodyGeo = createTaperedSerpentBodyGeometry(coilCurve, isMobile ? 110 : 150, isMobile ? 14 : 18);
  const bodyMesh = new THREE.Mesh(bodyGeo, obsidianMat);
  serpentGroup.add(bodyMesh);

  // Sculpted 3D Snake Head & Two Prominent Glowing Golden Eyes
  const headPivot = new THREE.Group();
  const headStartPt = coilCurve.getPointAt(0);
  const neckTangent = coilCurve.getTangentAt(0).normalize();
  // Head faces forward (-neckTangent) along the Ouroboros circle, tilted slightly toward viewer
  const forwardDir = neckTangent.clone().negate();
  headPivot.position.copy(headStartPt);
  headPivot.lookAt(headStartPt.clone().add(forwardDir));
  serpentGroup.add(headPivot);

  const headGroup = new THREE.Group();
  headGroup.rotation.y = -0.18;
  headGroup.rotation.x = -0.14;
  headPivot.add(headGroup);

  // Cranium dome
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), obsidianMat);
  cranium.scale.set(1.08, 0.74, 1.38);
  cranium.position.set(0, 0.03, 0.06);
  headGroup.add(cranium);

  // Tapered Viper Snout
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.34, 12), obsidianMat);
  snout.rotation.x = Math.PI / 2;
  snout.scale.set(0.96, 1.0, 0.54);
  snout.position.set(0, 0.015, 0.27);
  headGroup.add(snout);

  // Sculpted Lower Jaw
  const lowerJaw = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 10), darkJawMat);
  lowerJaw.rotation.x = Math.PI / 2;
  lowerJaw.scale.set(0.92, 1.0, 0.36);
  lowerJaw.position.set(0, -0.055, 0.24);
  headGroup.add(lowerJaw);

  // Prominent Brow Ridges + Glowing Golden Eyes + Crisp Vertical Slit Pupils
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.038, 0.16), obsidianMat);
    brow.position.set(side * 0.125, 0.088, 0.17);
    brow.rotation.set(0.16, side * -0.22, side * -0.28);
    headGroup.add(brow);

    const eyeSocket = new THREE.Group();
    eyeSocket.position.set(side * 0.125, 0.042, 0.19);
    eyeSocket.rotation.y = side * 0.38;
    headGroup.add(eyeSocket);

    const eyeBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), goldEyeMat);
    eyeBall.scale.set(0.75, 1.0, 0.95);
    eyeSocket.add(eyeBall);

    // Crisp vertical slit pupil
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.082, 0.024), pupilMat);
    pupil.position.set(side * 0.016, 0, 0.044);
    eyeSocket.add(pupil);

    // Tiny bright specular catchlight
    const catchlight = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfff9db })
    );
    catchlight.position.set(side * 0.012, 0.022, 0.05);
    eyeSocket.add(catchlight);

    // Subtle golden eye glow halo
    const eyeGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffd452,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    eyeGlow.scale.set(0.24, 0.24, 1);
    eyeGlow.position.set(side * 0.01, 0, 0.05);
    eyeSocket.add(eyeGlow);
  }

  // Subtle Dark/Crimson Forked Tongue
  const tonguePivot = new THREE.Group();
  tonguePivot.position.set(0, -0.025, 0.4);
  headGroup.add(tonguePivot);

  const tongueStem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.15, 6), tongueMat);
  tongueStem.rotation.x = Math.PI / 2;
  tongueStem.position.z = 0.06;
  tonguePivot.add(tongueStem);

  for (const side of [-1, 1]) {
    const fork = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.08, 5), tongueMat);
    fork.rotation.x = Math.PI / 2;
    fork.rotation.z = side * -0.45;
    fork.position.set(side * 0.018, -0.005, 0.155);
    tonguePivot.add(fork);
  }

  renderer.render(scene, camera);

  let disposed = false;
  if (reduced) {
    const destroyReduced = () => {
      if (disposed) return;
      disposed = true;
      bumpTex.dispose();
      roughTex.dispose();
      glowTex.dispose();
      disposeRenderer(renderer, scene, { loseContext: true });
    };
    window.addEventListener('pagehide', destroyReduced, { once: true });
    return { destroy: destroyReduced };
  }

  // Subtle 3D tilt on pointermove
  let targetMouseX = 0;
  let targetMouseY = 0;
  let smoothMouseX = 0;
  let smoothMouseY = 0;

  const onPointerMove = (e) => {
    const vw = Math.max(1, window.innerWidth);
    const vh = Math.max(1, window.innerHeight);
    targetMouseX = (e.clientX / vw) * 2 - 1;
    targetMouseY = -((e.clientY / vh) * 2 - 1);
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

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
  let lastTime = performance.now();
  let spinPhase = 0;
  let smoothProgress = Math.max(0, Math.min(1, Number(window.__marauderScrollProgress) || 0));
  let smoothBoost = 0;

  const tick = (now) => {
    if (disposed || !isVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    // Scroll-driven 3D scaling (0.45 small at start -> 1.18 large at bottom)
    const rawProgress = Math.max(0, Math.min(1, Number(window.__marauderScrollProgress) || 0));
    smoothProgress += (rawProgress - smoothProgress) * Math.min(1, dt * 6.5);
    const targetScale = 0.45 + smoothProgress * (1.18 - 0.45);
    serpentGroup.scale.setScalar(targetScale);

    const rawBoost = Number(window.__blackHoleScrollBoost) || 0;
    smoothBoost += (Math.min(4.5, Math.max(0, rawBoost)) - smoothBoost) * Math.min(1, dt * 6);
    spinPhase += dt * (0.42 + smoothBoost * 0.95);

    smoothMouseX += (targetMouseX - smoothMouseX) * Math.min(1, dt * 4.5);
    smoothMouseY += (targetMouseY - smoothMouseY) * Math.min(1, dt * 4.5);

    // Smooth Ouroboros rotation + gentle 3D breathing + pointer parallax tilt
    serpentGroup.rotation.z = -spinPhase * 0.55;
    serpentGroup.rotation.x = smoothMouseY * 0.24 + Math.sin(t * 0.95) * 0.1;
    serpentGroup.rotation.y = smoothMouseX * 0.28 + Math.cos(t * 0.75) * 0.12;

    // Subtle lifelike head sway, golden eye pulse & forked tongue flick
    headGroup.rotation.z = Math.sin(t * 1.4) * 0.06;
    goldEyeMat.emissiveIntensity = 1.35 + Math.sin(t * 2.8) * 0.25;
    const flick = Math.max(0, Math.sin(t * 2.9));
    tonguePivot.scale.z = 0.75 + Math.pow(flick, 8) * 0.7;

    goldEyePoint.position.set(
      Math.cos(serpentGroup.rotation.z + 1.2) * 1.3,
      Math.sin(serpentGroup.rotation.z + 1.2) * 1.3,
      1.9
    );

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
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('pagehide', destroy);
    bumpTex.dispose();
    roughTex.dispose();
    glowTex.dispose();
    disposeRenderer(renderer, scene, { loseContext: true });
  };

  window.addEventListener('pagehide', destroy, { once: true });
  rafId = window.requestAnimationFrame(tick);

  return { destroy };
}
