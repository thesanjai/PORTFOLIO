/**
 * Magic Round Dot Cursor & Slytherin Emerald/Gold Star-Trail Sparks
 * Adds html.has-dot-cursor on desktop pointers so the native OS cursor hides
 * and only the luminous round dot (#wand-cursor) is visible.
 * Completely disabled on touch devices and when prefers-reduced-motion: reduce is active.
 */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const TOUCH_DEVICE_QUERY = '(hover: none), (pointer: coarse)';
const INTERACTIVE_SELECTOR =
  'a, button, input, textarea, select, [role="button"], .filter-pill, .project-door-card, .diploma-open-btn, #theme-rope-stage';

const MAX_SPARK_POOL = 14;
const SPARK_INTERVAL_MS = 42;
const MIN_SPARK_DISTANCE = 10;

const SLYTHERIN_SPARK_BACKGROUNDS = [
  'radial-gradient(circle, #eafff5 0%, #10b981 55%, transparent 100%)',
  'radial-gradient(circle, #fff4d1 0%, #e8c86b 55%, transparent 100%)',
  'radial-gradient(circle, #d1fae5 0%, #1a5c3a 60%, transparent 100%)',
];

/**
 * Initialize the custom luminous round-dot cursor and spark trail.
 * @returns {() => void} Cleanup callback
 */
export function initWandCursor() {
  const cursorEl = document.getElementById('wand-cursor');
  if (!cursorEl) {
    return () => {};
  }

  const reducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
  const isTouch = window.matchMedia(TOUCH_DEVICE_QUERY).matches;

  if (reducedMotion || isTouch) {
    document.documentElement.classList.remove('has-dot-cursor');
    cursorEl.classList.remove('is-active');
    return () => {};
  }

  document.documentElement.classList.add('has-dot-cursor');

  // Pre-create a fixed ring buffer of spark elements to avoid GC churn
  const sparkPool = [];
  for (let i = 0; i < MAX_SPARK_POOL; i += 1) {
    const spark = document.createElement('span');
    spark.className = 'wand-spark';
    spark.setAttribute('aria-hidden', 'true');
    spark.style.display = 'none';
    spark.style.background = SLYTHERIN_SPARK_BACKGROUNDS[i % SLYTHERIN_SPARK_BACKGROUNDS.length];
    document.body.appendChild(spark);
    sparkPool.push({ el: spark, timer: null });
  }

  let poolIndex = 0;
  let pointerX = -100;
  let pointerY = -100;
  let lastSparkX = -100;
  let lastSparkY = -100;
  let lastSparkTime = 0;
  let rafId = null;
  let isInteractive = false;
  let isVisible = false;

  function spawnSpark(x, y) {
    const slot = sparkPool[poolIndex];
    poolIndex = (poolIndex + 1) % MAX_SPARK_POOL;

    const { el } = slot;
    if (slot.timer !== null) {
      window.clearTimeout(slot.timer);
    }

    const jitterX = (Math.random() - 0.5) * 10;
    const jitterY = (Math.random() - 0.5) * 10;
    const size = 4 + Math.random() * 3.5;

    el.style.display = 'block';
    el.style.left = `${x + jitterX}px`;
    el.style.top = `${y + jitterY}px`;
    el.style.width = `${size.toFixed(1)}px`;
    el.style.height = `${size.toFixed(1)}px`;
    el.style.animation = 'none';
    // Force animation restart on pooled node
    void el.offsetWidth;
    el.style.animation = '';

    slot.timer = window.setTimeout(() => {
      el.style.display = 'none';
      slot.timer = null;
    }, 680);
  }

  function renderFrame() {
    rafId = null;
    cursorEl.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0) translate(-50%, -50%)`;

    if (!isVisible) {
      isVisible = true;
      cursorEl.classList.add('is-active');
    }
    cursorEl.classList.toggle('is-pointer', isInteractive);

    const now = performance.now();
    const dx = pointerX - lastSparkX;
    const dy = pointerY - lastSparkY;
    const distSq = dx * dx + dy * dy;

    if (now - lastSparkTime >= SPARK_INTERVAL_MS && distSq >= MIN_SPARK_DISTANCE * MIN_SPARK_DISTANCE) {
      lastSparkX = pointerX;
      lastSparkY = pointerY;
      lastSparkTime = now;
      spawnSpark(pointerX, pointerY);
    }
  }

  function handlePointerMove(event) {
    if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') {
      return;
    }

    pointerX = event.clientX;
    pointerY = event.clientY;
    isInteractive = Boolean(event.target && event.target.closest(INTERACTIVE_SELECTOR));

    if (rafId === null) {
      rafId = window.requestAnimationFrame(renderFrame);
    }
  }

  function handlePointerLeave() {
    isVisible = false;
    cursorEl.classList.remove('is-active', 'is-pointer');
  }

  document.addEventListener('pointermove', handlePointerMove, { passive: true });
  document.addEventListener('mouseleave', handlePointerLeave, { passive: true });
  window.addEventListener('blur', handlePointerLeave);

  return () => {
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    document.documentElement.classList.remove('has-dot-cursor');
    document.removeEventListener('pointermove', handlePointerMove);
    document.removeEventListener('mouseleave', handlePointerLeave);
    window.removeEventListener('blur', handlePointerLeave);
    for (const slot of sparkPool) {
      if (slot.timer !== null) window.clearTimeout(slot.timer);
      slot.el.remove();
    }
  };
}
