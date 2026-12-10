# Sanjai S — Wizarding World Engineering Portfolio

A static, zero-build-step portfolio website for **Sanjai S** (Software Engineer | Backend & Agentic AI), themed as an interactive Hogwarts / Slytherin engineering grimoire with Three.js WebGL stages, Nox (dark) and Lumos (parchment light) modes, real MP3 soundscapes, and full reduced-motion fallbacks.

## Project Structure

```text
.
├── index.html                    # Semantic HTML5 document, Three.js importmap & 3D/2D mounts
├── README.md                     # Setup, customization, and deployment guide
├── Sanjai S.pdf                  # Downloadable resume PDF
├── assets/
│   ├── certificates/             # 10 certificate PNGs + WebP gallery thumbnails
│   ├── icons/                    # Original SVG icons (crest, seal, owl, broomstick, favicon)
│   ├── images/                   # Portrait, Daily Prophet photo (sanjai-potrait2.jpeg/.webp), KS Upahaar & theme backdrops (bg-black.webp / bg-white.webp)
│   ├── models/                   # GLB 3D models (broomstick, emberwood-wand, floating-candle, slytherin-serpent, wizard-hat)
│   └── sounds/                   # MP3 audio tracks ("train sound.mp3", "harry_potter.mp3")
├── css/
│   ├── tokens.css                # Nox, Lumos & Slytherin snake theme variables, typography, spacing
│   ├── base.css                  # Reset, typography, parchment surfaces, 3D backdrop layering, reduced-motion
│   ├── components.css            # Section, 3D loader/rope/ghost, Marauder time-travel & interactive styles
│   └── animations.css            # CSS keyframes, snake slither, Daily Prophet motion & scroll-reveal hooks
├── data/
│   └── portfolio-data.json       # Single source of truth for all portfolio content
└── js/
    ├── main.js                   # Application bootstrapper (10s train loader -> main sound -> 3D stages)
    ├── data-loader.js            # Loads data/portfolio-data.json
    ├── sections.js               # Renders dynamic sections, time-travel map, modals, lightbox & Owl Post form
    ├── effects.js                # Candles, Lumos/Nox toggle, main MP3 audio controller, nav drawer, owl flyby
    ├── portrait.js               # Interactive Great Hall enchanted mirror portrait tilt & lighting
    ├── cursor.js                 # Desktop luminous dot cursor & spark trail (html.has-dot-cursor)
    ├── animations.js             # GSAP + ScrollTrigger choreography & IntersectionObserver fallback
    ├── three-common.js           # Shared Three.js helpers, Draco GLTFLoader, disposal & MP3 TrainAudioController
    ├── three-loader.js           # Platform 9¾ 3D Hogwarts Express loader (~10s run on every reload)
    ├── three-wizard.js           # Free-roaming fixed 3D Ghost Wizard (#wizard-ghost-canvas) & 3D Sorting Hat
    ├── three-atmosphere.js       # Fixed margin 3D candles, broomstick, spellbook, bg-black/bg-white backdrop & particles
    └── three-snakes.js           # 5 Slytherin serpent placements, mirror serpents & hanging 3D knotted rope
```

## 3D Stages, Rope & Import Map

`index.html` maps bare ES module imports directly via `<script type="importmap">` (zero bundler required):

- `"three"` → `https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js`
- `"three/addons/"` → `https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/`

Interactive 3D highlights:

- **Platform 9¾ Loader (`js/three-loader.js`):** Runs a ~10s 3D Hogwarts Express entrance on every browser reload (skipped immediately under `prefers-reduced-motion: reduce`), with `#loader-sound-toggle` and `#loader-skip`.
- **Free-Roaming 3D Ghost Wizard (`#wizard-ghost-canvas`):** Drifts gently across viewport margins, aims `emberwood-wand.glb` toward the cursor, and casts spells on click.
- **Hanging 3D Knotted Theme Rope (`#theme-rope-stage`):** Interactive top-right 3D braided rope with a monkey's-fist knot; pull down, click, or press `Enter`/`Space` to toggle Lumos/Nox theme.
- **Marauder's Map Time-Travel (`#marauders-map`):** Split layout with sticky rotating year dial (`#map-current-year`) and scroll-lit footsteps across experience and education stops.

## Running Locally

Because the site loads `data/portfolio-data.json`, `assets/models/*.glb`, and `assets/sounds/*.mp3` via `fetch()` / browser media requests and uses native ES Modules (`<script type="module">`), serve it over HTTP rather than opening `index.html` via `file://`:

```bash
python3 -m http.server 8080
```

Then open [http://localhost:8080](http://localhost:8080) in your browser.

## Customizing Content, Audio, 3D Models & Images

### 1. Editing Content & Owl Post Form (`data/portfolio-data.json`)

All text, experience entries, education, projects, certificates, Daily Prophet articles, and social links live in `data/portfolio-data.json`.

- **Owl Post Contact Form (`contact.formsubmitEndpoint`):** Configured to POST JSON to `https://formsubmit.co/ajax/sanjaisk83@gmail.com` (with fallback `mailto:`, Gmail compose, and Copy Message controls in `#form-status`). Note: FormSubmit sends a one-time activation email to `sanjaisk83@gmail.com` on the very first submission—click the activation link in that email once to enable live delivery.
- **Project Details (`_meta.todos`):** Add `githubUrl` / `liveUrl` / `demoUrl` inside a project's `links` object and fill in any remaining optional technical metrics once confirmed.

### 2. Customizing Audio (`assets/sounds/`)

- `assets/sounds/train sound.mp3` — Plays during the Platform 9¾ 3D loader (`TrainAudioController` in `js/three-common.js`).
- `assets/sounds/harry_potter.mp3` — Main theme looping at 30% volume (`initBackgroundAudio` in `js/effects.js`), attempting immediate autoplay and synced with `#audio-toggle` and `#audio-unlock-pill` if browser autoplay requires a click.

### 3. Swapping Custom 3D Models & Images

- **3D Models (`assets/models/`):** `emberwood-wand.glb`, `wizard-hat.glb`, `floating-candle.glb`, `broomstick.glb`, `slytherin-serpent.glb` (normalized automatically via `loadNormalizedGLB()`).
- **Photography (`assets/images/`):** `sanjai-portrait.jpg` / `.webp` (Hero mirror), `sanjai-potrait2.jpeg` / `.webp` (Daily Prophet moving photograph), `upahaar-sanjai.jpg` / `.webp` (KS Upahaar Polaroid), and theme backdrops `bg-black.webp` / `bg-white.webp` (optimized from `bg black.png` / `bg white.png` for Nox & Lumos).

## Deploying to GitHub Pages (Zero Build Step)

This project requires no bundler, package manager, or build step:

1. Push the repository to GitHub (ensuring `index.html`, `css/`, `js/`, `data/`, `assets/`, and `Sanjai S.pdf` are committed).
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **Deploy from a branch**.
4. Select your main branch (e.g., `main`) and the `/ (root)` folder, then click **Save**.

## Accessibility & Performance Notes

- Respects `prefers-reduced-motion: reduce` across CSS animations, GSAP ScrollTrigger, Platform 9¾ 3D loader (skipped immediately with zero WebGL allocation), 3D atmosphere/ghost wizard/Sorting Hat/rope fallbacks, and dot cursor sparks.
- Pauses offscreen 3D canvases via `IntersectionObserver` and disposes WebGL geometries, materials, textures, and contexts on `pagehide` / loader exit.
- Supports keyboard navigation (`Skip to Great Hall` link, keyboard-accessible `#theme-rope-stage`, Escape to close modals/lightbox/drawer, Arrow keys in the certificate lightbox).

## Credits & Legal Disclaimer

- **Portfolio & Engineering Content:** Sanjai S (`sanjaisk83@gmail.com`).
- **Typography, 3D & Animation:** Google Fonts (`Cinzel Decorative`, `Cinzel`, `EB Garamond`, `Caveat`), Three.js (`three@0.170.0` via jsDelivr CDN), and GSAP (`gsap` + `ScrollTrigger` via jsDelivr CDN).
- **Legal / IP Disclaimer:** Fan-made tribute. Not affiliated with or endorsed by J.K. Rowling, Warner Bros. or Wizarding World.
