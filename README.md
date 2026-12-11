# The Light Atelier - Reflection & Mirror Studio

A complete static HTML, CSS, and JavaScript laboratory for plane, concave, and convex mirrors. The 3D bench uses locally bundled **Three.js r180**; the 2D diagram and numerical controls remain functional without WebGL. No runtime CDNs, accounts, API keys, package installation, or build service are required.

## Run locally

Install Node.js 20 or newer, open a terminal in this folder, and run:

```sh
node scripts/serve.mjs
```

Open **http://127.0.0.1:4173/**. Use an HTTP server: opening `index.html` with a `file://` URL prevents browsers from loading ES modules reliably. `npm start` and `npm run dev` are equivalent conveniences if npm is installed.

## Deploy to GitHub Pages

1. Create a GitHub repository and upload **the contents of this folder**, including `.github/`, `assets/`, and all JavaScript files, into its root. Keep `index.html` at the repository root.
2. In the repository, open **Settings > Pages > Build and deployment > Source** and choose **GitHub Actions**.
3. Push to `main` or `master`, or run **Validate and deploy to GitHub Pages** from the Actions tab.
4. The included workflow verifies the optical model and local assets, builds `dist/`, and deploys that directory. Its deployment step reports the published URL.

All application URLs are relative, so both `https://USERNAME.github.io/REPOSITORY/` and a root-level custom domain work. No base-path edits are needed. A repository using a different default branch should update the branch names in `.github/workflows/pages.yml`.

Alternatively, select **Deploy from a branch**, `main`, `/ (root)` in Pages settings; the source folder itself is a deployable static website. Disable the Actions deployment workflow if choosing branch publishing. `.nojekyll` prevents Jekyll processing. Other static hosts can serve the source folder directly or use `dist/` after running the build command.

The project is prepared for deployment; generating this package does not create a remote repository or publish it to an account.

## What works

- Three mirror types, finite aperture, adjustable object height, object position, focal length, and screen position.
- A Three.js optical bench with orbit, zoom, apparatus dragging, plane-mirror pivot dragging, light-flow markers, and camera fitting.
- A precision SVG ray diagram with the same optical state and drag controls. Solid rays are actual light; dashed purple rays are virtual extensions.
- Grade 10 visual explanations and Grade 12 signed calculations, derivation, and reciprocal graph.
- Explore, Explain, Investigate, and Teacher modes, seven numerical reference cases, and six guided experiments with feedback and saved progress.
- A geometric screen preview, real-image focusing, aperture clipping, virtual-image and focal-singularity handling.
- A local notebook, notes, browser persistence, UTF-8 CSV export, confirmed clearing, and apparatus-sharing links.
- Keyboard-adjustable controls, learning-tab keyboard navigation, accessible labels and live summaries, modal dialogs, reduced-motion support, and an automatic 2D fallback when 3D graphics are unavailable.
- A printable guided worksheet and local offline assets. On HTTPS or localhost, a service worker supports offline reopening after a successful first visit.

## Repository layout

```text
.
|-- index.html                 Semantic UI and local Three.js import map
|-- css/styles.css             Responsive neon-dark interface and print styles
|-- js/
|   |-- physics.js             Pure, independent optical solver
|   |-- geometry.js            Shared viewport and ray clipping
|   |-- bench3d.js              Three.js scene, camera, and drag interactions
|   |-- diagram.js              SVG scientific view and drag interactions
|   |-- screen.js               Geometrical screen preview
|   |-- notebook.js             Observations and CSV serialization
|   `-- app.js                  Shared state, controls, learning tasks, persistence
|-- assets/
|   |-- favicon.svg
|   `-- vendor/three/           Pinned runtime, OrbitControls, license, checksums
|-- sw.js                      Repository-scoped offline cache
|-- scripts/                   Local server, checks, static packaging, vendor utility
|-- tests/                     Independent numerical tests and optional browser checks
|-- docs/
|   |-- BRIEF_ANALYSIS.md       Analysis and implementation mapping from the PDF
|   |-- MODEL_CARD.md           Units, signs, equations, scope, limitations
|   `-- VERIFICATION.md         Validation results and reproducible checks
`-- .github/workflows/pages.yml GitHub Pages validation and deployment
```

## Verify and build

```sh
node --test tests/physics.test.mjs tests/notebook.test.mjs
node scripts/check.mjs
node scripts/build.mjs
```

The independent test suite checks the PDF's analytical oracles, ray intersections, virtual-image direction, normal incidence, twice-angle plane rotation, singularities, finite aperture, screen blur, malformed saved data, and CSV handling. The source checker validates JavaScript syntax, HTML identifiers, accessible references, local assets, the offline shell, and vendored SHA-256 hashes. The build copies only runtime files and the model card to `dist/`; it requires no npm dependencies.

To preview deployment under a repository path:

```sh
node scripts/serve.mjs --dir dist --port 4174 --base /mirror-studio/
```

Open `http://127.0.0.1:4174/mirror-studio/`. Optional browser-test instructions and actual verification results are in [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Data and offline use

Experiment settings, up to 200 notebook entries, and task completion are stored under `light-atelier-mirror-v1` in this browser's localStorage. Storage can be unavailable in private or restricted contexts; the experiment still works, and CSV exports remain available. Clearing browser data removes saved work. Share links contain apparatus settings and learning level, without notes or notebook entries.

All runtime dependencies are local, so the lab works on a disconnected computer served over local HTTP. Automatic offline reopening requires a successful initial cache installation, a supported browser, and HTTPS or localhost. A service worker cannot cache a page the user has never visited. Increment the cache version in `sw.js` when releasing a new shell; its network-first strategy also updates cached same-origin files when online.

The teacher's answer concealment is a classroom display aid. It is not authentication or secure assessment. It hides calculated labels and the ideal image, suppresses numerical hints, and disables CSV export while active. Actual rays and the observed projection remain visible for inquiry.

## Scope and sources

The selected module is **01 MIRROR**, as confirmed by the user. This is one complete studio, following the attached single-lab playbook. The eleven other lab descriptions are outside this implementation. The playbook references a master PDF that was not supplied; its unstated requirements cannot be verified. See [the brief analysis](docs/BRIEF_ANALYSIS.md) and [the model card](docs/MODEL_CARD.md).

Three.js is pinned to [the official r180 release](https://github.com/mrdoob/three.js/tree/r180), with its original MIT notice in `assets/vendor/three/LICENSE`. [OrbitControls documentation](https://threejs.org/docs/pages/OrbitControls.html) and [GitHub's Pages workflow documentation](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) informed the camera controls and deployment workflow. The supplied PDF is not redistributed.
