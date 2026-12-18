/**
 * Main Entry Point — Sanjai S Wizarding World Portfolio
 * Bootstraps:
 * 1. Platform 9¾ 3D Hogwarts Express Loader (three-loader.js)
 * 2. Portfolio JSON data loading & dynamic section rendering (data-loader.js + sections.js)
 * 3. Atmospheric UI controls, 30% background MP3 audio, living portrait, dot cursor, and GSAP animations
 * 4. Lazy-initialized 3D stages (Ghost Wizard, 3D Sorting Hat, Magical Atmosphere, Slytherin Snakes, Hanging 3D Theme Rope)
 * 5. Clean pagehide WebGL resource disposal
 */

import { loadPortfolioData } from './data-loader.js';
import { initEffects } from './effects.js';
import { renderAllSections } from './sections.js';
import { initPortrait } from './portrait.js';
import { initWandCursor } from './cursor.js';
import { initAnimations } from './animations.js';
import { initTrainLoader } from './three-loader.js';
import { initWizardStage, initSortingHat3D } from './three-wizard.js';
import { initMagicalAtmosphere } from './three-atmosphere.js';
import { initHelicalSolarSystem } from './three-solar-system.js';
import { initAstralScroll3D } from './three-astral-scroll.js';
import { initSectionArtifacts3D } from './three-artifacts.js';
import { initSlytherinSnakes, initThemeRope3D } from './three-snakes.js';

/**
 * Display a polite non-intrusive fallback banner if portfolio JSON cannot be fetched.
 */
function showDataFallbackNotice() {
  const mainEl = document.querySelector('main');
  if (!mainEl || document.getElementById('data-fallback-notice')) return;

  const banner = document.createElement('div');
  banner.id = 'data-fallback-notice';
  banner.setAttribute('role', 'alert');
  Object.assign(banner.style, {
    maxWidth: '720px',
    margin: '1.5rem auto',
    padding: '0.9rem 1.25rem',
    borderRadius: '10px',
    backgroundColor: 'var(--bg-card, #131b2e)',
    border: '1px solid var(--gold-border-strong, rgba(232, 200, 107, 0.62))',
    color: 'var(--text-primary, #f1e3c0)',
    textAlign: 'center',
  });
  banner.textContent =
    'Unable to summon ./data/portfolio-data.json. Please serve this site over HTTP (e.g. python3 -m http.server 8080) or refresh the page.';
  mainEl.prepend(banner);
}

/**
 * Schedule non-critical initialization when the browser is idle (with setTimeout fallback).
 * @param {() => void} fn
 * @param {number} [delayMs]
 */
function scheduleIdle(fn, delayMs = 60) {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(() => fn(), { timeout: Math.max(150, delayMs * 3) });
  } else {
    window.setTimeout(fn, delayMs);
  }
}

async function bootstrap() {
  const controllers = {
    wizard: null,
    hat3d: null,
    atmosphere: null,
    solarSystem: null,
    astralScroll: null,
    sectionArtifacts: null,
    snakes: null,
    themeRope: null,
    portraitCleanup: null,
    cursorCleanup: null,
  };

  let cleanupRegistered = false;
  function registerPageHideCleanup() {
    if (cleanupRegistered) return;
    cleanupRegistered = true;

    window.addEventListener(
      'pagehide',
      () => {
        controllers.wizard?.destroy?.();
        controllers.hat3d?.destroy?.();
        controllers.atmosphere?.destroy?.();
        controllers.solarSystem?.destroy?.();
        controllers.astralScroll?.destroy?.();
        controllers.sectionArtifacts?.destroy?.();
        controllers.snakes?.destroy?.();
        controllers.themeRope?.destroy?.();
        controllers.portraitCleanup?.();
        controllers.cursorCleanup?.();
      },
      { once: true }
    );
  }

  registerPageHideCleanup();

  const effects = initEffects();
  controllers.portraitCleanup = initPortrait();
  controllers.cursorCleanup = initWandCursor();

  let stagesStarted = false;
  function startPostLoaderStages() {
    if (stagesStarted) return;
    stagesStarted = true;

    effects.startMainSound();

    try {
      controllers.wizard = initWizardStage();
    } catch (error) {
      console.warn('3D Ghost Wizard skipped:', error);
    }

    scheduleIdle(() => {
      try {
        controllers.hat3d = initSortingHat3D();
      } catch (error) {
        console.warn('3D Sorting Hat skipped:', error);
      }
    }, 50);

    scheduleIdle(() => {
      try {
        controllers.atmosphere = initMagicalAtmosphere();
      } catch (error) {
        console.warn('3D Atmosphere skipped:', error);
      }
    }, 100);

    scheduleIdle(() => {
      try {
        controllers.solarSystem = initHelicalSolarSystem();
      } catch (error) {
        console.warn('3D Helical Solar System skipped:', error);
      }
    }, 130);

    scheduleIdle(() => {
      try {
        controllers.astralScroll = initAstralScroll3D();
      } catch (error) {
        console.warn('3D Astral Scroll skipped:', error);
      }
    }, 140);

    scheduleIdle(() => {
      try {
        controllers.sectionArtifacts = initSectionArtifacts3D();
      } catch (error) {
        console.warn('3D Section Artifacts skipped:', error);
      }
    }, 145);

    scheduleIdle(() => {
      try {
        controllers.snakes = initSlytherinSnakes();
        controllers.snakes?.refreshFrames?.();
      } catch (error) {
        console.warn('Slytherin Snakes init skipped:', error);
      }
    }, 150);

    scheduleIdle(() => {
      try {
        controllers.themeRope = initThemeRope3D({
          onToggleTheme: effects.toggleTheme,
        });
      } catch (error) {
        console.warn('3D Theme Rope skipped:', error);
      }
    }, 200);
  }

  // Start 10s 3D train loader immediately on boot, while loading JSON data in parallel
  const loaderPromise = initTrainLoader({
    onComplete: startPostLoaderStages,
  });

  const dataPromise = (async () => {
    try {
      const data = await loadPortfolioData();
      renderAllSections(data, {
        onHatConsult: (durationMs) => controllers.hat3d?.think?.(durationMs),
        onGalleryRendered: () => controllers.snakes?.refreshFrames?.(),
      });
    } catch (error) {
      console.warn('Portfolio data load warning:', error);
      showDataFallbackNotice();
    }
  })();

  await Promise.all([loaderPromise, dataPromise]);
  startPostLoaderStages();
  initAnimations();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
