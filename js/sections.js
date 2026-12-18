/**
 * Dynamic Portfolio Section Renderers & Accessible Interactive Dialogs
 * Renders Hero, Sorting Hat, Potions Classroom, Marauder's Map,
 * Room of Requirement (projects + modal), Upahaar, Hall of Diplomas (+ lightbox),
 * Daily Prophet, and Owl Post contact form from portfolio-data.json.
 */

import { refreshScrollReveals } from './animations.js';
import { triggerOwlFlyby } from './effects.js';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function isReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Create a DOM element safely with optional className and textContent.
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function createEl(tag, className = '', text = '') {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

/**
 * Guard against injecting unreplaced TODO or [X] placeholders into visible UI.
 * @param {unknown} value
 * @returns {boolean}
 */
function isVerifiedText(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return !/\bTODO\b/i.test(trimmed) && !/\[X\]/i.test(trimmed);
}

/**
 * Validate external URLs before rendering action links.
 * @param {unknown} url
 * @returns {boolean}
 */
function isValidUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || /\bTODO\b/i.test(trimmed)) return false;
  return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed);
}

/**
 * Collect focusable elements within a container for modal/lightbox focus trapping.
 * @param {HTMLElement} container
 * @returns {HTMLElement[]}
 */
function getFocusableElements(container) {
  const selector =
    'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(container.querySelectorAll(selector)).filter(
    (el) => !el.hasAttribute('hidden') && el.offsetParent !== null
  );
}

/**
 * Keep Tab / Shift+Tab cycling within an active dialog container.
 * @param {KeyboardEvent} event
 * @param {HTMLElement} container
 */
function trapFocus(event, container) {
  if (event.key !== 'Tab') return;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) return;

  const first = focusables[0];
  const last = focusables[focusables.length - 1];

  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/* --------------------------------------------------------------------------
   1. Hero Section
   -------------------------------------------------------------------------- */
function renderHero(data) {
  const hero = data.hero || {};

  const roleEl = document.getElementById('hero-role');
  if (roleEl && hero.role) {
    roleEl.textContent = '';
    roleEl.appendChild(createEl('span', 'hero-tagline-line', hero.role));
    if (hero.currentPosition) {
      roleEl.appendChild(createEl('span', 'hero-tagline-line', hero.currentPosition));
    }
  }
}

/* --------------------------------------------------------------------------
   2. Sorting Hat / About Section
   -------------------------------------------------------------------------- */
function renderSortingHat(data, options = {}) {
  const sortingHat = data.sortingHat || {};
  const bioEl = document.getElementById('about-bio');
  const chessEl = document.getElementById('chess-note');
  const traitsEl = document.getElementById('house-traits');
  const sortBtn = document.getElementById('hat-sort-btn');
  const hatWrap = document.getElementById('hat-svg-wrap');
  const hatSpeech = document.getElementById('hat-speech');

  if (bioEl && Array.isArray(sortingHat.bio)) {
    bioEl.textContent = '';
    const fragment = document.createDocumentFragment();
    sortingHat.bio.forEach((paragraph, idx) => {
      if (!isVerifiedText(paragraph)) return;
      const p = createEl('p', idx === 0 ? 'drop-cap' : '', paragraph);
      if (idx > 0) p.style.marginTop = '0.85rem';
      fragment.appendChild(p);
    });
    bioEl.appendChild(fragment);
  }

  if (chessEl && isVerifiedText(sortingHat.chessStory)) {
    chessEl.textContent = sortingHat.chessStory;
  }

  if (traitsEl && Array.isArray(sortingHat.traits)) {
    traitsEl.textContent = '';
    const fragment = document.createDocumentFragment();
    for (const trait of sortingHat.traits) {
      if (!isVerifiedText(trait?.title)) continue;
      const chip = createEl('li', 'house-trait', trait.title);
      if (isVerifiedText(trait.detail)) {
        chip.title = trait.detail;
        chip.setAttribute('aria-label', `${trait.title}: ${trait.detail}`);
      }
      fragment.appendChild(chip);
    }
    traitsEl.appendChild(fragment);
  }

  if (sortBtn && hatSpeech) {
    let thinkTimer = null;
    sortBtn.addEventListener('click', () => {
      if (thinkTimer !== null) return;

      const verdict =
        sortingHat.hatQuote ||
        'Better be... SLYTHERIN! High-impact ambition meets production-grade systems.';

      if (typeof options.onHatConsult === 'function') {
        options.onHatConsult(1750);
      }

      if (isReducedMotion()) {
        hatSpeech.textContent = verdict;
        return;
      }

      if (hatWrap) hatWrap.classList.add('is-thinking');
      sortBtn.disabled = true;
      hatSpeech.textContent =
        'Hmm... sharp tactical foresight, resourceful automation, and calm under on-call fire...';

      thinkTimer = window.setTimeout(() => {
        if (hatWrap) hatWrap.classList.remove('is-thinking');
        hatSpeech.textContent = verdict;
        sortBtn.disabled = false;
        sortBtn.textContent = 'Consult Hat Again';
        thinkTimer = null;
      }, 1100);
    });
  }
}

/* --------------------------------------------------------------------------
   3. Potions Classroom / Skills
   -------------------------------------------------------------------------- */
const POTION_COLOR_CLASS = {
  emerald: '',
  gold: 'potion-liquid--gold',
  sapphire: 'potion-liquid--cobalt',
  ruby: 'potion-liquid--amber',
  amethyst: 'potion-liquid--amethyst',
};

const POTION_FILL_LEVELS = ['94%', '92%', '86%', '88%', '84%'];

function renderPotions(data) {
  const grid = document.getElementById('skills-grid');
  const categories = data.skills?.categories;
  if (!grid || !Array.isArray(categories)) return;

  grid.textContent = '';
  const fragment = document.createDocumentFragment();

  categories.forEach((cat, idx) => {
    const card = createEl('article', 'potion-card animate-reveal');

    const header = createEl('div', 'potion-header');
    const bottle = createEl('div', 'potion-bottle');
    bottle.setAttribute('aria-hidden', 'true');

    const neck = createEl('div', 'potion-neck');
    const flask = createEl('div', 'potion-flask');
    const colorMod = POTION_COLOR_CLASS[cat.color] || '';
    const liquid = createEl('div', `potion-liquid ${colorMod}`.trim());
    const fillLevel = POTION_FILL_LEVELS[idx % POTION_FILL_LEVELS.length];
    liquid.style.setProperty('--fill-level', fillLevel);
    liquid.dataset.fill = fillLevel;

    const bubbles = createEl('div', 'potion-bubbles');
    for (let b = 0; b < 3; b += 1) {
      bubbles.appendChild(createEl('span'));
    }

    flask.appendChild(liquid);
    flask.appendChild(bubbles);
    bottle.appendChild(neck);
    bottle.appendChild(flask);

    const titleWrap = createEl('div');
    const heading = createEl('h3', 'potion-category', cat.name);
    titleWrap.appendChild(heading);
    if (isVerifiedText(cat.potionLabel)) {
      const label = createEl('p', '', cat.potionLabel);
      label.style.fontSize = 'var(--text-sm)';
      label.style.color = 'var(--text-muted)';
      titleWrap.appendChild(label);
    }

    header.appendChild(bottle);
    header.appendChild(titleWrap);
    card.appendChild(header);

    const list = createEl('ul', 'potion-skill-list');
    for (const item of cat.items || []) {
      if (!isVerifiedText(item)) continue;
      list.appendChild(createEl('li', 'potion-skill-item', item));
    }
    card.appendChild(list);

    fragment.appendChild(card);
  });

  grid.appendChild(fragment);
}

/* --------------------------------------------------------------------------
   4. Marauder's Map / Experience & Education (Black Hole Dial + Dotted Line + King Footprints)
   -------------------------------------------------------------------------- */
const SVG_NS = 'http://www.w3.org/2000/svg';

function createKingFootprintSvg(side) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 28 48');
  svg.setAttribute(
    'class',
    `king-footprint ${side === 'left' ? 'king-footprint--left' : 'king-footprint--right'}`
  );
  svg.setAttribute('aria-hidden', 'true');

  // Forefoot sole silhouette
  const sole = document.createElementNS(SVG_NS, 'path');
  sole.setAttribute(
    'd',
    'M14 4 C20.5 4, 24 9.5, 23 17.5 C22.2 23.5, 19.5 27.5, 14.5 27.5 C9.5 27.5, 6.2 23, 5.6 17 C4.8 9.5, 8.2 4, 14 4 Z'
  );
  sole.setAttribute('fill', 'currentColor');

  // Royal heel silhouette
  const heel = document.createElementNS(SVG_NS, 'path');
  heel.setAttribute(
    'd',
    'M8.2 31.5 C8.2 30.2, 19.8 30.2, 19.8 31.5 L20.4 39.5 C20.4 43.2, 17.5 45.5, 14 45.5 C10.5 45.5, 7.6 43.2, 7.6 39.5 Z'
  );
  heel.setAttribute('fill', 'currentColor');

  // Tiny King crown crest inlaid on the sole
  const crown = document.createElementNS(SVG_NS, 'path');
  crown.setAttribute('d', 'M9.5 18 L10.8 12.5 L14 15.8 L17.2 12.5 L18.5 18 Z');
  crown.setAttribute('fill', '#070b14');
  crown.setAttribute('opacity', '0.78');

  svg.append(sole, heel, crown);
  return svg;
}

function createKingWalker() {
  const walker = createEl('div', 'king-walker');
  walker.setAttribute('aria-hidden', 'true');
  walker.appendChild(createKingFootprintSvg('left'));
  walker.appendChild(createKingFootprintSvg('right'));
  return walker;
}

function initMarauderTimeTravel(timeline) {
  const yearValueEl = document.getElementById('map-current-year');
  const travelGrid = document.querySelector('.marauder-travel-grid') || timeline;
  const walkerEl = timeline.querySelector('.king-walker');
  const leftFoot = walkerEl?.querySelector('.king-footprint--left');
  const rightFoot = walkerEl?.querySelector('.king-footprint--right');
  const stops = Array.from(timeline.querySelectorAll('.map-stop'));

  if (stops.length === 0) return;

  if (leftFoot && rightFoot && !isReducedMotion()) {
    leftFoot.style.animation = 'none';
    rightFoot.style.animation = 'none';
  }

  let currentProgress = 0;
  let boostValue = 0;
  let rafId = null;

  const updateYearFromStops = () => {
    const viewportH = window.innerHeight || 800;
    const focusY = viewportH * 0.45;

    let activeStop = stops[0];
    let minDistance = Infinity;

    for (const stop of stops) {
      const rect = stop.getBoundingClientRect();
      const center = rect.top + Math.min(rect.height * 0.35, 110);
      const dist = Math.abs(center - focusY);
      if (dist < minDistance) {
        minDistance = dist;
        activeStop = stop;
      }
    }

    if (yearValueEl && activeStop?.dataset.year) {
      yearValueEl.textContent = activeStop.dataset.year;
    }
  };

  const stickyEl = travelGrid.querySelector('.map-year-sticky');

  const getTargetProgress = () => {
    const gridRect = travelGrid.getBoundingClientRect();
    const stickyTop = stickyEl ? parseFloat(window.getComputedStyle(stickyEl).top) || 88 : 88;
    const stickyHeight = stickyEl ? stickyEl.offsetHeight : 360;
    const stickyTravel = Math.max(1, gridRect.height - stickyHeight);
    const effectiveTravel = Math.max(1, stickyTravel * 0.85);
    return Math.min(1, Math.max(0, (stickyTop - gridRect.top) / effectiveTravel));
  };

  const applyWalkerPose = (progress) => {
    if (!walkerEl) return;
    const firstStop = stops[0];
    const lastStop = stops[stops.length - 1];
    if (firstStop && lastStop) {
      const timelineRect = timeline.getBoundingClientRect();
      const firstRect = firstStop.getBoundingClientRect();
      const lastRect = lastStop.getBoundingClientRect();
      const startY = Math.max(16, firstRect.top - timelineRect.top + Math.min(firstRect.height * 0.25, 36));
      const endY = Math.max(startY + 1, lastRect.top - timelineRect.top + Math.min(lastRect.height * 0.5, 64));
      const walkerY = startY + progress * (endY - startY);
      walkerEl.style.setProperty('--walker-y', `${walkerY.toFixed(1)}px`);
    } else {
      const walkerPct = (2 + progress * 90).toFixed(2);
      walkerEl.style.setProperty('--walker-y', `${walkerPct}%`);
    }

    if (!leftFoot || !rightFoot || isReducedMotion()) return;

    // Realistic alternating left/right stride gait as walker advances
    const strideWave = Math.sin(progress * Math.PI * 22);
    const leftY = (strideWave * 8).toFixed(1);
    const rightY = (-strideWave * 8).toFixed(1);
    const leftScale = strideWave >= 0 ? 1.14 : 0.9;
    const rightScale = strideWave < 0 ? 1.14 : 0.9;
    const leftOpacity = strideWave >= 0 ? '1' : '0.46';
    const rightOpacity = strideWave < 0 ? '1' : '0.46';

    walkerEl.style.setProperty('--left-step', `${leftY}px`);
    walkerEl.style.setProperty('--right-step', `${rightY}px`);
    leftFoot.style.transform = `translateY(${leftY}px) rotate(-6deg) scale(${leftScale})`;
    leftFoot.style.opacity = leftOpacity;
    rightFoot.style.transform = `translateY(${rightY}px) rotate(6deg) scale(${rightScale})`;
    rightFoot.style.opacity = rightOpacity;
  };

  const tick = () => {
    rafId = null;
    const targetProgress = getTargetProgress();
    const walkerDiff = targetProgress - currentProgress;

    if (isReducedMotion()) {
      currentProgress = targetProgress;
    } else if (Math.abs(walkerDiff) > 0.0004) {
      currentProgress += walkerDiff * 0.085;
    } else {
      currentProgress = targetProgress;
    }

    applyWalkerPose(currentProgress);
    updateYearFromStops();

    // Expose eased scroll progress (0..1) for 3D Circular Black Serpent scaling
    window.__marauderScrollProgress = currentProgress;

    // Decay black hole rotational boost smoothly when scrolling stops
    boostValue *= 0.9;
    if (boostValue < 0.01) boostValue = 0;
    window.__blackHoleScrollBoost = Math.min(1.6, boostValue + Math.abs(walkerDiff) * 7);

    if (Math.abs(targetProgress - currentProgress) > 0.0004 || boostValue > 0.01) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      window.__blackHoleScrollBoost = 0;
    }
  };

  const onWindowScroll = () => {
    boostValue = Math.min(1.3, boostValue + 0.38);
    if (rafId === null) {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  currentProgress = getTargetProgress();
  window.__marauderScrollProgress = currentProgress;
  applyWalkerPose(currentProgress);
  updateYearFromStops();

  window.addEventListener('scroll', onWindowScroll, { passive: true });
  window.addEventListener('resize', onWindowScroll, { passive: true });
  window.addEventListener(
    'pagehide',
    () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onWindowScroll);
      window.removeEventListener('resize', onWindowScroll);
      window.__blackHoleScrollBoost = 0;
      window.__marauderScrollProgress = 0;
    },
    { once: true }
  );
}

function renderMaraudersMap(data) {
  const timeline = document.getElementById('map-timeline');
  const toggleBtn = document.getElementById('map-toggle-btn');
  const secretEl = document.getElementById('map-secret');

  if (timeline) {
    timeline.textContent = '';
    const inner = createEl('div', 'map-timeline-inner');

    const dottedLine = createEl('div', 'map-dotted-line');
    dottedLine.setAttribute('aria-hidden', 'true');
    inner.appendChild(dottedLine);
    inner.appendChild(createKingWalker());

    const experiences = Array.isArray(data.experience) ? data.experience : [];
    for (const exp of experiences) {
      const stop = createEl('article', 'map-stop is-visible');
      stop.dataset.year = String(exp.year || exp.endYear || exp.startYear || '2026');

      const card = createEl('div', 'map-stop-card');
      card.appendChild(createEl('span', 'map-stop-date', exp.period || ''));
      card.appendChild(createEl('h3', 'map-stop-role', exp.role || ''));

      const orgParts = [exp.company];
      if (isVerifiedText(exp.location)) orgParts.push(exp.location);
      card.appendChild(createEl('p', 'map-stop-org', orgParts.filter(Boolean).join(' • ')));

      const list = createEl('ul', 'map-stop-highlights');
      for (const bullet of exp.highlights || []) {
        if (!isVerifiedText(bullet)) continue;
        list.appendChild(createEl('li', '', bullet));
      }
      card.appendChild(list);

      stop.appendChild(card);
      inner.appendChild(stop);
    }

    const educationList = Array.isArray(data.education) ? data.education : [];
    for (const edu of educationList) {
      const stop = createEl('article', 'map-stop map-stop--edu is-visible');
      stop.dataset.year = String(edu.year || edu.endYear || edu.startYear || '2022');

      const card = createEl('div', 'map-stop-card');
      card.appendChild(createEl('span', 'map-stop-date', edu.period || ''));
      card.appendChild(createEl('h3', 'map-stop-role', edu.degree || ''));

      const orgParts = [edu.institution];
      if (isVerifiedText(edu.minor)) orgParts.push(edu.minor);
      if (isVerifiedText(edu.grade)) orgParts.push(edu.grade);
      card.appendChild(createEl('p', 'map-stop-org', orgParts.filter(Boolean).join(' • ')));

      const list = createEl('ul', 'map-stop-highlights');
      for (const bullet of edu.highlights || []) {
        if (!isVerifiedText(bullet)) continue;
        list.appendChild(createEl('li', '', bullet));
      }
      card.appendChild(list);

      stop.appendChild(card);
      inner.appendChild(stop);
    }

    timeline.appendChild(inner);
    initMarauderTimeTravel(timeline);
  }

  if (toggleBtn && secretEl) {
    secretEl.textContent =
      'Secret Ink Revealed: 620+ DSA Trials Solved • 11 Production AI Workflows Automated • $65,000 RCA Cost Savings & 78% → 93% SLA Lift.';

    let revealed = false;
    toggleBtn.textContent = 'I solemnly swear that I am up to no good';
    toggleBtn.setAttribute('aria-expanded', 'false');
    secretEl.setAttribute('aria-hidden', 'true');
    toggleBtn.addEventListener('click', () => {
      revealed = !revealed;
      secretEl.classList.toggle('is-revealed', revealed);
      secretEl.setAttribute('aria-hidden', String(!revealed));
      toggleBtn.setAttribute('aria-expanded', String(revealed));
      toggleBtn.textContent = revealed
        ? 'Mischief Managed'
        : 'I solemnly swear that I am up to no good';
    });
  }
}

/* --------------------------------------------------------------------------
   5. Room of Requirement / Projects & Modal
   -------------------------------------------------------------------------- */
function renderProjects(data) {
  const filtersEl = document.getElementById('project-filters');
  const gridEl = document.getElementById('projects-grid');
  const backdrop = document.getElementById('project-modal-backdrop');
  const modal = document.getElementById('project-modal');
  const modalClose = document.getElementById('modal-close');
  const modalHeader = document.getElementById('modal-header');
  const modalBody = document.getElementById('modal-body');

  const projects = Array.isArray(data.projects) ? data.projects : [];
  if (!gridEl) return;

  let activeCategory = 'all';
  let lastTriggerBtn = null;
  let isModalOpen = false;

  function openProjectModal(project, triggerEl) {
    if (!backdrop || !modal || !modalHeader || !modalBody) return;
    lastTriggerBtn = triggerEl || document.activeElement;

    modalHeader.textContent = '';
    modalBody.textContent = '';

    const metaRow = createEl('div', 'door-arch');
    metaRow.style.marginBottom = '0.65rem';
    if (isVerifiedText(project.spellTag)) {
      metaRow.appendChild(createEl('span', 'spell-tag', project.spellTag));
    }
    if (isVerifiedText(project.categoryLabel)) {
      metaRow.appendChild(createEl('span', 'tech-badge', project.categoryLabel));
    }
    modalHeader.appendChild(metaRow);
    const titleEl = createEl('h3', 'project-title', project.title || 'Project');
    titleEl.id = 'modal-title';
    modalHeader.appendChild(titleEl);

    if (isVerifiedText(project.shortDescription)) {
      modalBody.appendChild(createEl('p', '', project.shortDescription));
    }

    const verifiedBullets = (project.bullets || []).filter(isVerifiedText);
    if (verifiedBullets.length > 0) {
      const ul = createEl('ul', 'map-stop-highlights');
      for (const bullet of verifiedBullets) {
        ul.appendChild(createEl('li', '', bullet));
      }
      modalBody.appendChild(ul);
    }

    const verifiedMetrics = (project.metrics || []).filter(isVerifiedText);
    if (verifiedMetrics.length > 0) {
      const metricsRow = createEl('div', 'project-metrics');
      for (const metric of verifiedMetrics) {
        metricsRow.appendChild(createEl('span', 'stat-chip', metric));
      }
      modalBody.appendChild(metricsRow);
    }

    const verifiedStack = (project.techStack || []).filter(isVerifiedText);
    if (verifiedStack.length > 0) {
      const stackRow = createEl('div', 'project-stack');
      for (const tech of verifiedStack) {
        stackRow.appendChild(createEl('span', 'tech-badge', tech));
      }
      modalBody.appendChild(stackRow);
    }

    const linksRow = createEl('div', 'modal-links');
    const links = project.links || {};
    if (isValidUrl(links.github)) {
      const gh = createEl('a', 'btn-spell', 'View Repository');
      gh.href = links.github;
      gh.target = '_blank';
      gh.rel = 'noopener noreferrer';
      linksRow.appendChild(gh);
    }
    const demoUrl = links.live || links.demo;
    if (isValidUrl(demoUrl)) {
      const live = createEl('a', 'btn-ghost', 'Live Artifact');
      live.href = demoUrl;
      live.target = '_blank';
      live.rel = 'noopener noreferrer';
      linksRow.appendChild(live);
    }
    if (linksRow.childElementCount > 0) {
      modalBody.appendChild(linksRow);
    }

    isModalOpen = true;
    backdrop.hidden = false;
    backdrop.classList.add('is-open');
    document.body.classList.add('is-locked');
    if (modalClose) {
      modalClose.focus();
    }
  }

  function closeProjectModal() {
    if (!isModalOpen || !backdrop) return;
    isModalOpen = false;
    backdrop.classList.remove('is-open');
    backdrop.hidden = true;
    document.body.classList.remove('is-locked');
    if (lastTriggerBtn && typeof lastTriggerBtn.focus === 'function') {
      lastTriggerBtn.focus();
    }
  }

  if (modalClose) {
    modalClose.addEventListener('click', closeProjectModal);
  }
  if (backdrop) {
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) {
        closeProjectModal();
      }
    });
  }
  document.addEventListener('keydown', (event) => {
    if (!isModalOpen) return;
    if (event.key === 'Escape') {
      closeProjectModal();
    } else if (modal) {
      trapFocus(event, modal);
    }
  });

  function renderProjectCards() {
    gridEl.textContent = '';
    const filtered =
      activeCategory === 'all'
        ? projects
        : projects.filter((p) => p.category === activeCategory);

    const fragment = document.createDocumentFragment();
    for (const project of filtered) {
      const card = createEl('article', 'project-door-card animate-reveal');

      const arch = createEl('div', 'door-arch');
      if (isVerifiedText(project.spellTag)) {
        arch.appendChild(createEl('span', 'spell-tag', project.spellTag));
      }
      if (isVerifiedText(project.categoryLabel)) {
        arch.appendChild(createEl('span', 'tech-badge', project.categoryLabel));
      }
      card.appendChild(arch);

      card.appendChild(createEl('h3', 'project-title', project.title || ''));
      card.appendChild(createEl('p', 'project-summary', project.shortDescription || ''));

      const verifiedMetrics = (project.metrics || []).filter(isVerifiedText);
      if (verifiedMetrics.length > 0) {
        const metrics = createEl('div', 'project-metrics');
        for (const chip of verifiedMetrics) {
          metrics.appendChild(createEl('span', 'stat-chip', chip));
        }
        card.appendChild(metrics);
      }

      const verifiedStack = (project.techStack || []).filter(isVerifiedText);
      if (verifiedStack.length > 0) {
        const stack = createEl('div', 'project-stack');
        for (const tech of verifiedStack) {
          stack.appendChild(createEl('span', 'tech-badge', tech));
        }
        card.appendChild(stack);
      }

      const actions = createEl('div', 'project-actions');
      const inspectBtn = createEl('button', 'btn-spell', 'Inspect Spell');
      inspectBtn.type = 'button';
      inspectBtn.addEventListener('click', () => openProjectModal(project, inspectBtn));
      actions.appendChild(inspectBtn);

      const links = project.links || {};
      if (isValidUrl(links.github)) {
        const gh = createEl('a', 'btn-ghost', 'Code');
        gh.href = links.github;
        gh.target = '_blank';
        gh.rel = 'noopener noreferrer';
        actions.appendChild(gh);
      }
      const liveUrl = links.live || links.demo;
      if (isValidUrl(liveUrl)) {
        const demo = createEl('a', 'btn-ghost', 'Live');
        demo.href = liveUrl;
        demo.target = '_blank';
        demo.rel = 'noopener noreferrer';
        actions.appendChild(demo);
      }

      card.appendChild(actions);
      fragment.appendChild(card);
    }

    gridEl.appendChild(fragment);
  }

  // Build category filter pills dynamically
  if (filtersEl) {
    filtersEl.textContent = '';
    const categories = [{ id: 'all', label: `All (${projects.length})` }];
    const seen = new Set(['all']);

    for (const project of projects) {
      if (project.category && !seen.has(project.category)) {
        seen.add(project.category);
        const count = projects.filter((p) => p.category === project.category).length;
        categories.push({
          id: project.category,
          label: `${project.categoryLabel || project.category} (${count})`,
        });
      }
    }

    const fragment = document.createDocumentFragment();
    for (const cat of categories) {
      const btn = createEl(
        'button',
        `filter-pill${cat.id === activeCategory ? ' is-active' : ''}`,
        cat.label
      );
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(cat.id === activeCategory));
      btn.addEventListener('click', () => {
        activeCategory = cat.id;
        for (const sibling of filtersEl.querySelectorAll('.filter-pill')) {
          sibling.classList.remove('is-active');
          sibling.setAttribute('aria-pressed', 'false');
        }
        btn.classList.add('is-active');
        btn.setAttribute('aria-pressed', 'true');
        renderProjectCards();
        refreshScrollReveals(gridEl);
      });
      fragment.appendChild(btn);
    }
    filtersEl.appendChild(fragment);
  }

  renderProjectCards();
}

/* --------------------------------------------------------------------------
   6. Upahaar: The Gift of the Hallows
   -------------------------------------------------------------------------- */
function renderUpahaar(data) {
  const detailsEl = document.getElementById('upahaar-details');
  const upahaar = data.upahaar;
  if (!detailsEl || !upahaar) return;

  detailsEl.textContent = '';

  const badgeText = [upahaar.organization, upahaar.totalTenure, upahaar.period]
    .filter(isVerifiedText)
    .join(' • ');
  if (badgeText) {
    detailsEl.appendChild(createEl('span', 'upahaar-badge', badgeText));
  }

  const roleHeading =
    Array.isArray(upahaar.roles) && upahaar.roles.length > 0
      ? upahaar.roles.map((r) => r.title).filter(isVerifiedText).join(' & ')
      : 'Lead & Core Team Member';
  detailsEl.appendChild(createEl('h3', '', roleHeading));

  if (isVerifiedText(upahaar.mission)) {
    detailsEl.appendChild(createEl('p', 'about-bio drop-cap', upahaar.mission));
  }

  if (Array.isArray(upahaar.roles) && upahaar.roles.length > 0) {
    const rolesWrap = createEl('div', 'upahaar-roles');
    for (const role of upahaar.roles) {
      const item = createEl('article', 'upahaar-role-item');
      item.appendChild(createEl('h4', '', role.title || ''));
      if (isVerifiedText(role.period)) {
        item.appendChild(createEl('span', 'map-stop-date', role.period));
      }
      if (isVerifiedText(role.description)) {
        item.appendChild(createEl('p', '', role.description));
      }
      rolesWrap.appendChild(item);
    }
    detailsEl.appendChild(rolesWrap);
  }
}

/* --------------------------------------------------------------------------
   7. Hall of Diplomas & Accessible Lightbox
   -------------------------------------------------------------------------- */
function renderCertificates(data, options = {}) {
  const gridEl = document.getElementById('diploma-grid');
  const otherListEl = document.getElementById('other-certs-list');
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');
  const lightboxPrev = document.getElementById('lightbox-prev');
  const lightboxNext = document.getElementById('lightbox-next');

  const visualCerts = Array.isArray(data.certificates?.visual) ? data.certificates.visual : [];
  const otherCerts = Array.isArray(data.certificates?.other) ? data.certificates.other : [];

  let currentIdx = 0;
  let isLightboxOpen = false;
  let lastTriggerEl = null;

  function showLightboxSlide(index) {
    if (visualCerts.length === 0 || !lightboxImg || !lightboxCaption) return;
    currentIdx = (index + visualCerts.length) % visualCerts.length;
    const cert = visualCerts[currentIdx];

    lightboxImg.src = cert.image || cert.webp;
    lightboxImg.alt = `${cert.title} certificate from ${cert.issuer}`;

    const parts = [
      cert.title,
      cert.issuer,
      cert.date,
      isVerifiedText(cert.score) ? cert.score : '',
      isVerifiedText(cert.credentialId) ? `ID: ${cert.credentialId}` : '',
    ];
    lightboxCaption.textContent = `${parts.filter(Boolean).join(' • ')} (${currentIdx + 1}/${visualCerts.length})`;
  }

  function openLightbox(index, triggerEl) {
    if (!lightbox) return;
    lastTriggerEl = triggerEl || document.activeElement;
    showLightboxSlide(index);
    isLightboxOpen = true;
    lightbox.hidden = false;
    lightbox.classList.add('is-open');
    document.body.classList.add('is-locked');
    if (lightboxClose) {
      lightboxClose.focus();
    }
  }

  function closeLightbox() {
    if (!isLightboxOpen || !lightbox) return;
    isLightboxOpen = false;
    lightbox.classList.remove('is-open');
    lightbox.hidden = true;
    document.body.classList.remove('is-locked');
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxPrev) {
    lightboxPrev.addEventListener('click', () => showLightboxSlide(currentIdx - 1));
  }
  if (lightboxNext) {
    lightboxNext.addEventListener('click', () => showLightboxSlide(currentIdx + 1));
  }
  if (lightbox) {
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) {
        closeLightbox();
      }
    });
  }

  document.addEventListener('keydown', (event) => {
    if (!isLightboxOpen) return;
    if (event.key === 'Escape') {
      closeLightbox();
    } else if (event.key === 'ArrowLeft') {
      showLightboxSlide(currentIdx - 1);
    } else if (event.key === 'ArrowRight') {
      showLightboxSlide(currentIdx + 1);
    } else if (lightbox) {
      trapFocus(event, lightbox);
    }
  });

  function createScrollRod(modClass) {
    const rod = createEl('div', `scroll-rod ${modClass}`);
    rod.setAttribute('aria-hidden', 'true');
    rod.appendChild(createEl('span', 'scroll-cap scroll-cap--left'));
    rod.appendChild(createEl('span', 'scroll-cap scroll-cap--right'));
    return rod;
  }

  function bindAncientScrollInteraction(scrollEl) {
    if (!scrollEl) return;

    let tiltRaf = null;
    let targetRotX = 0;
    let targetRotY = 0;

    const applyTilt = () => {
      tiltRaf = null;
      if (!scrollEl.classList.contains('is-unrolled') || isReducedMotion()) {
        scrollEl.style.transform = '';
        return;
      }
      scrollEl.style.transform = `perspective(900px) rotateX(${targetRotX.toFixed(2)}deg) rotateY(${targetRotY.toFixed(2)}deg)`;
    };

    const resetScroll = () => {
      scrollEl.classList.remove('is-unrolled');
      targetRotX = 0;
      targetRotY = 0;
      if (tiltRaf !== null) {
        window.cancelAnimationFrame(tiltRaf);
        tiltRaf = null;
      }
      scrollEl.style.transform = '';
    };

    scrollEl.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'touch') return;
      scrollEl.classList.add('is-unrolled');
    });

    scrollEl.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'touch' || isReducedMotion()) return;
        scrollEl.classList.add('is-unrolled');
        const rect = scrollEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
        const ny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
        targetRotY = nx * 3.2;
        targetRotX = -ny * 2.6;
        if (tiltRaf === null) {
          tiltRaf = window.requestAnimationFrame(applyTilt);
        }
      },
      { passive: true }
    );

    scrollEl.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'touch') return;
      resetScroll();
    });

    scrollEl.addEventListener('focusin', () => {
      scrollEl.classList.add('is-unrolled');
    });

    scrollEl.addEventListener('focusout', () => {
      window.setTimeout(() => {
        if (!scrollEl.contains(document.activeElement)) {
          resetScroll();
        }
      }, 0);
    });

    const peekHeader = scrollEl.querySelector('.scroll-peek');
    if (peekHeader) {
      peekHeader.addEventListener('click', (event) => {
        if (event.target instanceof Element && event.target.closest('button, a')) {
          return;
        }
        const isTouchLike =
          window.matchMedia('(hover: none), (pointer: coarse)').matches ||
          event.pointerType === 'touch';
        if (isTouchLike) {
          scrollEl.classList.toggle('is-unrolled');
        }
      });
    }
  }

  const waxSealIcon = data.site?.icons?.waxSeal || 'assets/icons/wax-seal.svg';

  if (gridEl) {
    gridEl.textContent = '';
    const fragment = document.createDocumentFragment();

    const wrapCardWithSnakeFrame = (card) => {
      const wrap = createEl('div', 'snake-frame-wrap');
      wrap.style.display = 'flex';
      wrap.style.flexDirection = 'column';
      card.style.flex = '1';
      wrap.appendChild(card);
      return wrap;
    };

    visualCerts.forEach((cert, idx) => {
      const card = createEl('article', 'diploma-scroll diploma-card ancient-scroll animate-reveal');
      card.tabIndex = 0;

      const stage = createEl('div', 'astral-scroll-stage');

      const scrollCanvas = document.createElement('canvas');
      scrollCanvas.className = 'astral-scroll-canvas';
      scrollCanvas.setAttribute('data-astral-scroll-canvas', '');
      scrollCanvas.setAttribute('aria-hidden', 'true');
      stage.appendChild(scrollCanvas);

      const sheet = createEl('div', 'scroll-parchment-sheet scroll-overlay-sheet');

      const peek = createEl('div', 'scroll-peek');
      peek.appendChild(createEl('p', 'diploma-issuer', cert.issuer || ''));
      sheet.appendChild(peek);

      const body = createEl('div', 'scroll-body');
      const thumbWrap = createEl('div', 'diploma-thumb-wrap');
      const img = document.createElement('img');
      img.className = 'diploma-thumb';
      img.src = cert.webp || cert.image;
      img.alt = `${cert.title} — ${cert.issuer}`;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => {
        if (cert.image && img.src !== cert.image) {
          img.src = cert.image;
        }
      });
      thumbWrap.appendChild(img);
      body.appendChild(thumbWrap);

      const meta = createEl('div', 'diploma-meta');
      const detailsLine = [
        cert.date,
        isVerifiedText(cert.score) ? cert.score : '',
        isVerifiedText(cert.credentialId) ? `ID: ${cert.credentialId}` : '',
      ]
        .filter(Boolean)
        .join(' • ');
      if (detailsLine) {
        meta.appendChild(createEl('p', 'diploma-issuer', detailsLine));
      }

      const openBtn = createEl('button', 'btn-ghost diploma-open-btn', 'Examine Scroll');
      openBtn.type = 'button';
      openBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        openLightbox(idx, openBtn);
      });
      meta.appendChild(openBtn);
      body.appendChild(meta);

      sheet.appendChild(body);
      stage.appendChild(sheet);
      card.appendChild(stage);

      const captionBelow = createEl('div', 'diploma-caption-below');
      captionBelow.appendChild(createEl('h3', 'diploma-title', cert.title || ''));
      card.appendChild(captionBelow);

      fragment.appendChild(wrapCardWithSnakeFrame(card));
    });

    gridEl.appendChild(fragment);

    if (typeof options.onGalleryRendered === 'function') {
      options.onGalleryRendered();
    }
  }

  if (otherListEl) {
    otherListEl.textContent = '';
    const fragment = document.createDocumentFragment();
    for (const item of otherCerts) {
      if (!isVerifiedText(item)) continue;
      fragment.appendChild(createEl('li', 'other-cert-item', item));
    }
    otherListEl.appendChild(fragment);
  }
}

/* --------------------------------------------------------------------------
   8. Daily Prophet / Achievements
   -------------------------------------------------------------------------- */
function appendMultiParagraphs(container, text, firstClass = '') {
  if (!isVerifiedText(text)) return;
  const paragraphs = text.split(/\n\n+/).map((p) => p.trim()).filter(Boolean);
  paragraphs.forEach((para, idx) => {
    const p = createEl('p', idx === 0 ? firstClass : '', para);
    if (idx > 0 || !firstClass) p.style.marginTop = '0.55rem';
    container.appendChild(p);
  });
}

function renderDailyProphet(data) {
  const columnsEl = document.getElementById('prophet-columns');
  const achievements = data.achievements;
  if (!columnsEl || !achievements) return;

  const editionMeta = document.querySelector('#prophet-sheet .prophet-meta-bar span');
  if (editionMeta && isVerifiedText(achievements.edition)) {
    editionMeta.textContent = achievements.edition;
  }

  columnsEl.textContent = '';

  const lead = createEl('article', 'prophet-lead');
  const leadStory = achievements.leadStory || {};
  if (isVerifiedText(leadStory.headline)) {
    lead.appendChild(createEl('h3', 'prophet-headline', leadStory.headline));
  }
  if (isVerifiedText(leadStory.subheadline)) {
    lead.appendChild(createEl('p', 'prophet-byline', leadStory.subheadline));
  }

  // Moving wizarding newspaper photograph (sanjai-potrait2)
  const photo = achievements.photo;
  if (photo?.webp || photo?.jpg) {
    const figure = createEl('figure', 'prophet-moving-frame');
    const mediaBox = createEl('div', 'prophet-moving-img');
    const picture = document.createElement('picture');

    if (photo.webp) {
      const source = document.createElement('source');
      source.srcset = photo.webp;
      source.type = 'image/webp';
      picture.appendChild(source);
    }

    const img = document.createElement('img');
    img.src = photo.jpg || photo.webp;
    img.alt = photo.alt || 'Sanjai S speaking at a university event';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
      if (photo.jpg && img.src !== photo.jpg) {
        img.src = photo.jpg;
      }
    });
    picture.appendChild(img);
    mediaBox.appendChild(picture);
    figure.appendChild(mediaBox);

    if (isVerifiedText(photo.caption)) {
      figure.appendChild(createEl('figcaption', 'prophet-moving-caption', photo.caption));
    }
    lead.appendChild(figure);
  }

  appendMultiParagraphs(lead, leadStory.body, 'drop-cap');

  const ledger = createEl('aside', 'prophet-ledger-box');
  ledger.appendChild(createEl('h4', 'prophet-ledger-title', 'Ministry Ledger · Verified Dispatches'));

  const ledgerGrid = createEl('dl', 'prophet-ledger-grid');
  const ledgerMetrics = [
    { value: '$65,000', label: 'Incident root-cause savings at Motorq' },
    { value: '78% → 93%', label: 'On-call SLA lift via 11 AI workflows' },
    { value: '50,000+', label: 'Daily UPI & card txns at Zoho Payments' },
    { value: '620+', label: 'Problems solved on LeetCode & GfG' },
  ];
  for (const item of ledgerMetrics) {
    const row = createEl('div', 'prophet-ledger-stat');
    row.appendChild(createEl('dt', 'prophet-ledger-value', item.value));
    row.appendChild(createEl('dd', 'prophet-ledger-label', item.label));
    ledgerGrid.appendChild(row);
  }
  ledger.appendChild(ledgerGrid);

  ledger.appendChild(
    createEl(
      'p',
      'prophet-ledger-note',
      'Editor’s Dispatch: Across founding engineering at GENEWORKS AI, fintech rails at Zoho Payments, and telemetry systems at Motorq, every architecture is built for deterministic reliability, clean observability, and measurable production impact.'
    )
  );
  lead.appendChild(ledger);

  const articlesWrap = createEl('div', 'prophet-article');
  for (const dispatch of achievements.dispatches || []) {
    if (!isVerifiedText(dispatch?.title)) continue;
    const item = createEl('article', 'prophet-article-item');
    item.appendChild(createEl('h4', '', dispatch.title));
    appendMultiParagraphs(item, dispatch.detail);
    articlesWrap.appendChild(item);
  }

  columnsEl.appendChild(lead);
  columnsEl.appendChild(articlesWrap);
}

/* --------------------------------------------------------------------------
   9. Owl Post / Contact Form (FormSubmit AJAX + Working Mail/Copy Fallbacks)
   -------------------------------------------------------------------------- */
function renderOwlPost(data) {
  const waxRow = document.getElementById('wax-seals-row');
  const form = document.getElementById('owl-post-form');
  const statusEl = document.getElementById('form-status');
  const contact = data.contact || {};
  const waxIconPath = data.site?.icons?.waxSeal || 'assets/icons/wax-seal.svg';

  if (waxRow) {
    waxRow.textContent = '';
    const fragment = document.createDocumentFragment();

    const links = Array.isArray(contact.socials) ? [...contact.socials] : [];
    if (isVerifiedText(contact.email)) {
      links.push({
        id: 'email',
        label: 'Email',
        url: contact.mailto || `mailto:${contact.email}`,
      });
    }

    for (const social of links) {
      if (!isValidUrl(social?.url) || !isVerifiedText(social?.label)) continue;
      const anchor = createEl('a', 'wax-seal-btn');
      anchor.href = social.url;
      if (!social.url.startsWith('mailto:')) {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      }

      const icon = document.createElement('img');
      icon.src = waxIconPath;
      icon.alt = '';
      icon.width = 18;
      icon.height = 18;
      icon.setAttribute('aria-hidden', 'true');

      anchor.appendChild(icon);
      anchor.appendChild(document.createTextNode(social.label));
      fragment.appendChild(anchor);
    }

    waxRow.appendChild(fragment);
  }

  if (form && statusEl) {
    const submitBtn = form.querySelector('button[type="submit"]');

    function appendFallbackControls(container, recipient, subject, formattedBody) {
      const actions = createEl('div');
      actions.style.display = 'flex';
      actions.style.flexWrap = 'wrap';
      actions.style.gap = '0.5rem';
      actions.style.marginTop = '0.6rem';

      const mailtoLink = createEl('a', 'btn-ghost', 'Open Email App');
      mailtoLink.href = `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(formattedBody)}`;
      mailtoLink.style.padding = '0.35rem 0.75rem';
      mailtoLink.style.minHeight = '36px';

      const gmailLink = createEl('a', 'btn-ghost', 'Open in Gmail');
      gmailLink.href = `https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(
        recipient
      )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(formattedBody)}`;
      gmailLink.target = '_blank';
      gmailLink.rel = 'noopener noreferrer';
      gmailLink.style.padding = '0.35rem 0.75rem';
      gmailLink.style.minHeight = '36px';

      const copyBtn = createEl('button', 'btn-ghost', 'Copy Message');
      copyBtn.type = 'button';
      copyBtn.style.padding = '0.35rem 0.75rem';
      copyBtn.style.minHeight = '36px';
      copyBtn.addEventListener('click', async () => {
        const fullCopy = `To: ${recipient}\nSubject: ${subject}\n\n${formattedBody}`;
        try {
          await navigator.clipboard.writeText(fullCopy);
          copyBtn.textContent = 'Copied!';
        } catch {
          copyBtn.textContent = 'Copy manually';
        }
      });

      actions.append(mailtoLink, gmailLink, copyBtn);
      container.appendChild(actions);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      const nameInput = form.querySelector('[name="name"], #owl-name');
      const emailInput = form.querySelector('[name="email"], #owl-email');
      const subjectInput = form.querySelector('[name="subject"], #owl-subject');
      const messageInput = form.querySelector('[name="message"], #owl-message');

      const name = (nameInput?.value || '').trim();
      const email = (emailInput?.value || '').trim();
      const subject = (subjectInput?.value || '').trim();
      const message = (messageInput?.value || '').trim();

      statusEl.className = 'form-status';
      statusEl.textContent = '';

      if (!name) {
        statusEl.classList.add('is-error');
        statusEl.textContent = 'Please enter your name before dispatching an owl.';
        nameInput?.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        statusEl.classList.add('is-error');
        statusEl.textContent = 'Please provide a valid return email address.';
        emailInput?.focus();
        return;
      }
      if (!subject) {
        statusEl.classList.add('is-error');
        statusEl.textContent = 'Please include a subject for your Owl Post.';
        subjectInput?.focus();
        return;
      }
      if (!message) {
        statusEl.classList.add('is-error');
        statusEl.textContent = 'Please write a short message to dispatch.';
        messageInput?.focus();
        return;
      }

      const recipient = contact.email || 'sanjaisk83@gmail.com';
      const formattedBody = `From: ${name} (${email})\n\n${message}`;
      const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        recipient
      )}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(formattedBody)}`;

      window.open(gmailUrl, '_blank', 'noopener,noreferrer');
      triggerOwlFlyby();
      statusEl.classList.add('is-success');
      statusEl.textContent = `Opening Gmail to dispatch your owl to ${recipient}...`;
      appendFallbackControls(statusEl, recipient, subject, formattedBody);
    });
  }
}

/**
 * Render all dynamic portfolio sections from the loaded JSON data.
 * @param {object} data
 */
export function renderAllSections(data, options = {}) {
  renderHero(data);
  renderSortingHat(data, options);
  renderPotions(data);
  renderMaraudersMap(data);
  renderProjects(data);
  renderUpahaar(data);
  renderCertificates(data, options);
  renderDailyProphet(data);
  renderOwlPost(data);
}
