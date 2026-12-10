/**
 * Atmospheric Effects, Real Background Audio & Navigation Controls
 * - Subtle margin Great Hall Floating Candles (#candles-layer)
 * - Lumos / Nox Theme Toggle (#lumos-toggle) returning shared toggleTheme()
 * - Background MP3 Audio Controller (#audio-toggle, #audio-unlock-pill, assets/sounds/main%20sound.mp3 at 30% volume)
 * - Occasional Owl Flyby (#owl-flyby-layer / #owl-flyby)
 * - Sticky Navbar Active Highlighting & Mobile Scroll Drawer
 * - Back-to-Top Broomstick (#broom-top-btn)
 */

import { isWizardingAudioMuted, setWizardingAudioMuted } from './three-common.js';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const THEME_STORAGE_KEY = 'sanjai-theme';
const MAIN_AUDIO_SRC = 'assets/sounds/harry_potter.mp3';
const MAIN_AUDIO_VOLUME = 0.30;

let owlResetTimer = null;

function isReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Trigger a single Owl Post silhouette flyby across the sky.
 */
export function triggerOwlFlyby() {
  if (isReducedMotion()) return;
  const owlEl = document.getElementById('owl-flyby');
  if (!owlEl) return;

  owlEl.classList.remove('is-flying');
  void owlEl.offsetWidth;
  owlEl.classList.add('is-flying');

  if (owlResetTimer !== null) {
    window.clearTimeout(owlResetTimer);
  }
  owlResetTimer = window.setTimeout(() => {
    owlEl.classList.remove('is-flying');
    owlResetTimer = null;
  }, 3000);
}

/**
 * Populate lightweight margin-only CSS floating candles inside #candles-layer.
 */
function initFloatingCandles() {
  const layer = document.getElementById('candles-layer');
  if (!layer || isReducedMotion()) return;

  layer.textContent = '';
  const marginSpots = [
    { left: 4.5, top: 14, scale: 0.72, opacity: 0.34, duration: 5.2, delay: -0.6 },
    { left: 8.5, top: 44, scale: 0.64, opacity: 0.28, duration: 6.1, delay: -2.1 },
    { left: 91.5, top: 16, scale: 0.74, opacity: 0.34, duration: 5.5, delay: -1.3 },
    { left: 95.5, top: 48, scale: 0.66, opacity: 0.28, duration: 6.4, delay: -3.0 },
  ];

  const fragment = document.createDocumentFragment();
  for (const spot of marginSpots) {
    const candle = document.createElement('div');
    candle.className = 'candle';
    candle.setAttribute('aria-hidden', 'true');

    const flame = document.createElement('span');
    flame.className = 'candle-flame';

    const body = document.createElement('span');
    body.className = 'candle-body';

    candle.style.left = `${spot.left}%`;
    candle.style.top = `${spot.top}%`;
    candle.style.opacity = String(spot.opacity);
    candle.style.transform = `scale(${spot.scale})`;
    candle.style.animationDuration = `${spot.duration}s`;
    candle.style.animationDelay = `${spot.delay}s`;
    flame.style.animationDelay = `${(spot.delay * 0.5).toFixed(2)}s`;

    candle.appendChild(flame);
    candle.appendChild(body);
    fragment.appendChild(candle);
  }

  layer.appendChild(fragment);
}

/**
 * Bind Lumos / Nox theme toggle (#lumos-toggle) with localStorage persistence.
 * Returns a shared toggleTheme() function so 3D rope pull and button stay synced.
 * @returns {() => string}
 */
function initThemeToggle() {
  const toggleBtn = document.getElementById('lumos-toggle');
  const root = document.documentElement;

  function applyTheme(theme) {
    const normalized = theme === 'lumos' ? 'lumos' : 'nox';
    const isLumos = normalized === 'lumos';

    root.setAttribute('data-theme', normalized);
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', String(isLumos));
      toggleBtn.classList.toggle('is-active', isLumos);
      toggleBtn.setAttribute(
        'aria-label',
        isLumos ? 'Switch to Nox dark mode' : 'Switch to Lumos light parchment mode'
      );

      const labelSpan = toggleBtn.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = isLumos ? 'Nox' : 'Lumos';
      }
    }
    return normalized;
  }

  let savedTheme = root.getAttribute('data-theme') || 'nox';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'lumos' || stored === 'nox') {
      savedTheme = stored;
    }
  } catch {
    // Ignore storage read restrictions
  }
  applyTheme(savedTheme);

  function toggleTheme() {
    const current = root.getAttribute('data-theme') === 'lumos' ? 'lumos' : 'nox';
    const next = current === 'lumos' ? 'nox' : 'lumos';
    applyTheme(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage write restrictions
    }
    return next;
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', toggleTheme);
  }

  return toggleTheme;
}

/**
 * Background MP3 controller for assets/sounds/main%20sound.mp3 (30% volume, loop).
 * Respects isWizardingAudioMuted() from three-common.js and handles autoplay policies
 * via #audio-unlock-pill.
 * @returns {{ startMainSound: () => Promise<void> }}
 */
function initBackgroundAudio() {
  const audioBtn = document.getElementById('audio-toggle');
  const unlockPill = document.getElementById('audio-unlock-pill');

  let mainAudio = null;
  let mainStarted = false;
  let unlockHandler = null;

  function ensureAudio() {
    if (mainAudio) return mainAudio;
    mainAudio = new Audio(MAIN_AUDIO_SRC);
    mainAudio.loop = true;
    mainAudio.preload = 'auto';
    mainAudio.volume = MAIN_AUDIO_VOLUME;
    return mainAudio;
  }

  function showUnlockPill(visible) {
    if (!unlockPill) return;
    unlockPill.hidden = !visible;
    unlockPill.classList.toggle('is-visible', visible);
    unlockPill.setAttribute('aria-hidden', String(!visible));
  }

  function syncButtonUI() {
    if (!audioBtn) return;
    const isPlaying = !isWizardingAudioMuted();
    audioBtn.setAttribute('aria-pressed', String(isPlaying));
    audioBtn.classList.toggle('is-active', isPlaying);
    audioBtn.setAttribute(
      'aria-label',
      isPlaying ? 'Mute background wizarding audio' : 'Play background wizarding audio'
    );
    const labelSpan = audioBtn.querySelector('span');
    if (labelSpan) {
      labelSpan.textContent = isPlaying ? 'Sound: On' : 'Sound: Off';
    }
  }

  function removeUnlockListeners() {
    if (!unlockHandler) return;
    window.removeEventListener('pointerdown', unlockHandler, { capture: true });
    window.removeEventListener('keydown', unlockHandler, { capture: true });
    window.removeEventListener('touchstart', unlockHandler, { capture: true });
    window.removeEventListener('click', unlockHandler, { capture: true });
    unlockHandler = null;
  }

  function bindUnlockListeners() {
    if (unlockHandler) return;
    unlockHandler = (event) => {
      if (audioBtn && event.target instanceof Element && audioBtn.contains(event.target)) {
        return;
      }
      removeUnlockListeners();
      showUnlockPill(false);
      if (!isWizardingAudioMuted()) {
        const audio = ensureAudio();
        audio.volume = MAIN_AUDIO_VOLUME;
        if (audio.paused) {
          audio.play().catch(() => {});
        }
      }
    };
    window.addEventListener('pointerdown', unlockHandler, { capture: true, passive: true });
    window.addEventListener('keydown', unlockHandler, { capture: true, passive: true });
    window.addEventListener('touchstart', unlockHandler, { capture: true, passive: true });
    window.addEventListener('click', unlockHandler, { capture: true, passive: true });
  }

  async function tryPlayMain() {
    if (isWizardingAudioMuted()) {
      showUnlockPill(false);
      return;
    }

    const audio = ensureAudio();
    audio.volume = MAIN_AUDIO_VOLUME;
    if (!audio.paused) {
      showUnlockPill(false);
      removeUnlockListeners();
      return;
    }

    try {
      await audio.play();
      showUnlockPill(false);
      removeUnlockListeners();
    } catch (err) {
      if (err && (err.name === 'NotAllowedError' || String(err).includes('NotAllowed'))) {
        showUnlockPill(true);
        bindUnlockListeners();
      }
    }
  }

  async function startMainSound() {
    mainStarted = true;
    syncButtonUI();
    await tryPlayMain();
  }

  syncButtonUI();

  if (unlockPill) {
    unlockPill.addEventListener('click', () => {
      setWizardingAudioMuted(false);
      syncButtonUI();
      showUnlockPill(false);
      removeUnlockListeners();
      tryPlayMain();
    });
  }

  if (audioBtn) {
    audioBtn.addEventListener('click', () => {
      const nextMuted = !isWizardingAudioMuted();
      setWizardingAudioMuted(nextMuted);
      syncButtonUI();

      if (nextMuted) {
        removeUnlockListeners();
        showUnlockPill(false);
        if (mainAudio) {
          mainAudio.pause();
        }
      } else {
        mainStarted = true;
        tryPlayMain();
      }
    });
  }

  window.addEventListener(
    'pagehide',
    () => {
      removeUnlockListeners();
      if (mainAudio) {
        mainAudio.pause();
        mainAudio.src = '';
        mainAudio = null;
      }
    },
    { once: true }
  );

  // Keep button state accurate if loader mute button changed shared state before loader finished
  window.addEventListener('pointerdown', () => {
    if (!mainStarted) syncButtonUI();
  }, { passive: true });

  return { startMainSound };
}

/**
 * Schedule periodic subtle Owl flyby animation when motion is allowed.
 */
function initPeriodicOwlFlyby() {
  if (isReducedMotion()) return () => {};

  const initialTimer = window.setTimeout(() => {
    if (!document.hidden) triggerOwlFlyby();
  }, 16000);

  const recurringTimer = window.setInterval(() => {
    if (!document.hidden) triggerOwlFlyby();
  }, 48000);

  return () => {
    window.clearTimeout(initialTimer);
    window.clearInterval(recurringTimer);
  };
}

/**
 * Sticky navbar scrolled styling, active section highlighting, and mobile scroll drawer.
 */
function initNavigation() {
  const navbar = document.getElementById('navbar');
  const menuBtn = document.getElementById('scroll-menu-btn');
  const drawer = document.getElementById('mobile-drawer');
  const backdrop = document.getElementById('drawer-backdrop');
  const closeBtn = document.getElementById('drawer-close');
  const navLinks = Array.from(document.querySelectorAll('#nav-links .nav-link, #drawer-links .nav-link'));
  const sections = Array.from(document.querySelectorAll('main section[id]'));

  function updateScrolledState() {
    if (!navbar) return;
    navbar.classList.toggle('is-scrolled', window.scrollY > 24);
  }

  updateScrolledState();
  window.addEventListener('scroll', updateScrolledState, { passive: true });

  if (sections.length > 0 && navLinks.length > 0 && 'IntersectionObserver' in window) {
    const setActiveLink = (sectionId) => {
      for (const link of navLinks) {
        const href = link.getAttribute('href') || '';
        const matches = href === `#${sectionId}`;
        link.classList.toggle('is-active', matches);
        if (matches) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          setActiveLink(visible[0].target.id);
        }
      },
      {
        rootMargin: '-28% 0px -52% 0px',
        threshold: [0.05, 0.25, 0.5],
      }
    );

    for (const section of sections) {
      observer.observe(section);
    }
  }

  if (!menuBtn || !drawer || !backdrop) return;

  let isDrawerOpen = false;

  function openDrawer() {
    isDrawerOpen = true;
    drawer.classList.add('is-open');
    backdrop.classList.add('is-open');
    drawer.removeAttribute('aria-hidden');
    menuBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('is-locked');
    if (closeBtn) {
      closeBtn.focus();
    }
  }

  function closeDrawer(restoreFocus = true) {
    if (!isDrawerOpen) return;
    isDrawerOpen = false;
    drawer.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    menuBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('is-locked');
    if (restoreFocus) {
      menuBtn.focus();
    }
  }

  menuBtn.addEventListener('click', () => {
    if (isDrawerOpen) {
      closeDrawer(true);
    } else {
      openDrawer();
    }
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeDrawer(true));
  }
  backdrop.addEventListener('click', () => closeDrawer(true));

  const drawerLinks = drawer.querySelectorAll('.nav-link');
  for (const link of drawerLinks) {
    link.addEventListener('click', () => closeDrawer(false));
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isDrawerOpen) {
      closeDrawer(true);
    }
  });
}

/**
 * Back-to-top broomstick button (#broom-top-btn).
 */
function initBroomTopButton() {
  const broomBtn = document.getElementById('broom-top-btn');
  if (!broomBtn) return;

  broomBtn.addEventListener('click', () => {
    window.scrollTo({
      top: 0,
      behavior: isReducedMotion() ? 'auto' : 'smooth',
    });
  });
}

/**
 * Initialize atmospheric effects, navigation, theme toggle, and background audio.
 * @returns {{ toggleTheme: () => string, startMainSound: () => Promise<void> }}
 */
export function initEffects() {
  const toggleTheme = initThemeToggle();
  const { startMainSound } = initBackgroundAudio();
  initNavigation();
  initFloatingCandles();
  initBroomTopButton();
  initPeriodicOwlFlyby();
  return { toggleTheme, startMainSound };
}
