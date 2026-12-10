/**
 * GSAP + ScrollTrigger Animations with IntersectionObserver Fallback
 * Handles:
 * - Hero entrance & subtle candle drift
 * - Scroll-triggered .animate-reveal sections & cards
 * - Marauder's Map stop reveals & footstep progression
 * - Potion liquid fill levels (--fill-level)
 * Automatically skips motion when prefers-reduced-motion: reduce is active.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

let fallbackObserver = null;

function isReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Ensure all animated reveals & potion fills are immediately visible (for reduced motion).
 */
function revealEverythingImmediately() {
  const revealNodes = document.querySelectorAll('.animate-reveal, .map-stop');
  for (const node of revealNodes) {
    node.classList.add('is-visible');
  }

  const liquids = document.querySelectorAll('.potion-liquid');
  for (const liquid of liquids) {
    const targetFill = liquid.dataset.fill || '85%';
    liquid.style.setProperty('--fill-level', targetFill);
    liquid.style.height = targetFill;
  }
}

/**
 * Reveal elements using native IntersectionObserver when GSAP is unavailable.
 * @param {ParentNode} [root]
 */
function observeWithFallback(root = document) {
  const targets = Array.from(root.querySelectorAll('.animate-reveal, .map-stop'));
  if (targets.length === 0) return;

  if (!('IntersectionObserver' in window)) {
    for (const target of targets) {
      target.classList.add('is-visible');
    }
    return;
  }

  if (!fallbackObserver) {
    fallbackObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      {
        rootMargin: '0px 0px -8% 0px',
        threshold: 0.1,
      }
    );
  }

  const viewportH = window.innerHeight || 800;
  for (const target of targets) {
    if (target.classList.contains('is-visible')) continue;
    const rect = target.getBoundingClientRect();
    if (rect.top < viewportH * 0.94) {
      target.classList.add('is-visible');
    } else {
      fallbackObserver.observe(target);
    }
  }
}

/**
 * Animate newly rendered dynamic elements (e.g. after project category filtering).
 * @param {ParentNode} [container]
 */
export function refreshScrollReveals(container = document) {
  if (isReducedMotion()) {
    revealEverythingImmediately();
    return;
  }

  const cards = Array.from(container.querySelectorAll('.animate-reveal:not(.is-visible)'));
  if (cards.length === 0) return;

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (gsap && ScrollTrigger) {
    for (const card of cards) {
      card.classList.add('is-visible');
    }
    gsap.fromTo(
      cards,
      { opacity: 0, y: 18 },
      {
        opacity: 1,
        y: 0,
        duration: 0.45,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      }
    );
    ScrollTrigger.refresh();
  } else {
    observeWithFallback(container);
  }
}

/**
 * Initialize GSAP + ScrollTrigger choreography or graceful fallback.
 */
export function initAnimations() {
  if (isReducedMotion()) {
    revealEverythingImmediately();
    return;
  }

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  if (!gsap) {
    observeWithFallback(document);
    return;
  }

  if (ScrollTrigger) {
    gsap.registerPlugin(ScrollTrigger);
  }

  // Hero entrance choreography
  const heroTargets = document.querySelectorAll(
    '.hero-eyebrow, .hero-title, #hero-role, .hero-cta, .portrait-frame'
  );
  if (heroTargets.length > 0) {
    gsap.fromTo(
      heroTargets,
      { opacity: 0, y: 22 },
      {
        opacity: 1,
        y: 0,
        duration: 0.72,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      }
    );
  }

  // Gentle candle horizontal drift
  const candles = document.querySelectorAll('#candles-layer .candle');
  if (candles.length > 0) {
    candles.forEach((candle, idx) => {
      gsap.to(candle, {
        x: idx % 2 === 0 ? 8 : -8,
        duration: 3.4 + (idx % 4) * 0.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });
  }

  if (!ScrollTrigger) {
    observeWithFallback(document);
    return;
  }

  // Scroll-triggered reveals for .animate-reveal
  const revealItems = Array.from(document.querySelectorAll('.animate-reveal'));
  revealItems.forEach((el) => {
    ScrollTrigger.create({
      trigger: el,
      start: 'top 88%',
      once: true,
      onEnter: () => {
        el.classList.add('is-visible');
        gsap.fromTo(
          el,
          { opacity: 0, y: 22 },
          { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out', clearProps: 'transform,opacity' }
        );
      },
    });
  });

  // Marauder's Map stop reveals & footstep progression
  const mapStops = Array.from(document.querySelectorAll('#map-timeline .map-stop'));
  mapStops.forEach((stop, index) => {
    ScrollTrigger.create({
      trigger: stop,
      start: 'top 86%',
      once: true,
      onEnter: () => {
        stop.classList.add('is-visible');
        const card = stop.querySelector('.map-stop-card');
        if (card) {
          gsap.fromTo(
            card,
            { opacity: 0, x: index % 2 === 0 ? -18 : 18 },
            { opacity: 1, x: 0, duration: 0.55, ease: 'power2.out', clearProps: 'transform,opacity' }
          );
        }
      },
    });
  });

  // Potion liquid fill levels on scroll
  const potionSection = document.getElementById('potions');
  const liquids = Array.from(document.querySelectorAll('#skills-grid .potion-liquid'));
  if (potionSection && liquids.length > 0) {
    liquids.forEach((liquid) => {
      const targetHeight = liquid.dataset.fill || '85%';
      gsap.fromTo(
        liquid,
        { height: '0%' },
        {
          height: targetHeight,
          duration: 1.05,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: potionSection,
            start: 'top 78%',
            once: true,
          },
        }
      );
    });
  }
}
