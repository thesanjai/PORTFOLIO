/**
 * Living Hogwarts Portrait Controller
 * Adds subtle 3D cursor parallax, shifting candlelight highlight, and occasional
 * subtle "glance" micro-animations to #portrait-frame / #portrait-card / .portrait-img.
 * Automatically disables motion on touch devices or when prefers-reduced-motion: reduce is active.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const TOUCH_DEVICE_QUERY = '(hover: none), (pointer: coarse)';

/**
 * Clamp a number between min and max.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Initialize the living portrait controller.
 * @returns {() => void} Cleanup callback
 */
export function initPortrait() {
  const frame = document.getElementById('portrait-frame');
  const card = document.getElementById('portrait-card');
  const img = card ? card.querySelector('.portrait-img') : document.querySelector('.portrait-img');

  if (!frame || !card || !img) {
    return () => {};
  }

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  const isTouch = window.matchMedia(TOUCH_DEVICE_QUERY).matches;

  if (reducedMotion || isTouch) {
    return () => {};
  }

  // Inject subtle candlelight glint overlay inside #portrait-card
  let glint = card.querySelector('.portrait-candle-glint');
  if (!glint) {
    glint = document.createElement('div');
    glint.className = 'portrait-candle-glint';
    glint.setAttribute('aria-hidden', 'true');
    Object.assign(glint.style, {
      position: 'absolute',
      inset: '0',
      pointerEvents: 'none',
      opacity: '0',
      transition: 'opacity 320ms ease',
      background:
        'radial-gradient(circle at 50% 30%, rgba(255, 224, 150, 0.22), rgba(212, 175, 55, 0.06) 42%, transparent 72%)',
      mixBlendMode: 'screen',
      zIndex: '1',
    });
    card.appendChild(glint);
  }

  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;
  let rafId = null;
  let lastPointerMoveTime = 0;
  let isGlancing = false;
  let glanceTimeoutId = null;

  card.style.willChange = 'transform';
  img.style.willChange = 'transform';

  function applyTransforms() {
    currentX += (targetX - currentX) * 0.14;
    currentY += (targetY - currentY) * 0.14;

    const rotateY = (currentX * 5.5).toFixed(2);
    const rotateX = (-currentY * 4.5).toFixed(2);
    const imgShiftX = (-currentX * 6).toFixed(2);
    const imgShiftY = (-currentY * 5).toFixed(2);

    card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`;
    img.style.transform = `translate3d(${imgShiftX}px, ${imgShiftY}px, 0) scale(1.035)`;

    const glintX = (50 + currentX * 28).toFixed(1);
    const glintY = (32 + currentY * 24).toFixed(1);
    glint.style.background = `radial-gradient(circle at ${glintX}% ${glintY}%, rgba(255, 224, 150, 0.24), rgba(212, 175, 55, 0.06) 42%, transparent 72%)`;

    const settled =
      Math.abs(targetX - currentX) < 0.005 && Math.abs(targetY - currentY) < 0.005;

    if (!settled) {
      rafId = window.requestAnimationFrame(applyTransforms);
    } else {
      rafId = null;
    }
  }

  function scheduleTick() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(applyTransforms);
    }
  }

  function handlePointerMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
      return;
    }

    const rect = frame.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    // Gentle global responsiveness near the hero portrait
    const normX = clamp((event.clientX - centerX) / (rect.width * 1.15), -1, 1);
    const normY = clamp((event.clientY - centerY) / (rect.height * 1.15), -1, 1);

    targetX = normX;
    targetY = normY;
    lastPointerMoveTime = Date.now();
    glint.style.opacity = '1';
    scheduleTick();
  }

  function resetPose() {
    targetX = 0;
    targetY = 0;
    glint.style.opacity = '0';
    scheduleTick();
  }

  // Occasional subtle Hogwarts-portrait glance when idle
  const glanceIntervalId = window.setInterval(() => {
    if (document.hidden || isGlancing) return;
    if (Date.now() - lastPointerMoveTime < 5500) return;

    isGlancing = true;
    const direction = Math.random() > 0.5 ? 1 : -1;
    targetX = 0.26 * direction;
    targetY = -0.1;
    glint.style.opacity = '0.55';
    scheduleTick();

    glanceTimeoutId = window.setTimeout(() => {
      isGlancing = false;
      targetX = 0;
      targetY = 0;
      glint.style.opacity = '0';
      scheduleTick();
    }, 950);
  }, 8500);

  const heroSection = document.getElementById('great-hall') || document;
  heroSection.addEventListener('pointermove', handlePointerMove, { passive: true });
  heroSection.addEventListener('pointerleave', resetPose, { passive: true });
  window.addEventListener('blur', resetPose);

  return () => {
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    window.clearInterval(glanceIntervalId);
    if (glanceTimeoutId !== null) window.clearTimeout(glanceTimeoutId);
    heroSection.removeEventListener('pointermove', handlePointerMove);
    heroSection.removeEventListener('pointerleave', resetPose);
    window.removeEventListener('blur', resetPose);
  };
}
