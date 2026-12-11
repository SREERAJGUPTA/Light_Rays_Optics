# Verification

## Reproduce the automated checks

From the repository root, with Node.js 20 or newer:

```sh
node --test tests/physics.test.mjs tests/notebook.test.mjs
node scripts/check.mjs
node scripts/build.mjs
```

The numerical suite uses explicit reference values and analytical intersections, without depending on the renderer. The checker validates syntax and local references; the production copy is a static package.

## Browser checks

The optional `tests/browser-smoke.mjs` uses Playwright and an installed Chromium-based browser. It is not required by the app or its GitHub Pages build. To reproduce it, install Playwright as a local development tool, start the built server at the repository subpath, and run the script:

```sh
npm install --no-save playwright
node scripts/serve.mjs --dir dist --port 4174 --base /mirror-studio/
```

In a second terminal:

```sh
node tests/browser-smoke.mjs
```

The browser script defaults to Google Chrome and the URL above. `TEST_URL` can override the URL; `CHROME_PATH` can choose another Chromium executable. `PLAYWRIGHT_MODULE` can point to an existing absolute Playwright `index.mjs` when the tool is already installed elsewhere.

## Results for this build

Validated on 2026-12-11 with Node.js 24.22.3 and installed Google Chrome controlled by Playwright 1.62.1 on Windows. Browser rendering used a software WebGL backend for repeatability.

- **19 numerical/data tests passed.** These include every MIRROR oracle in the supplied PDF; real and virtual ray intersections; focal behavior; screen conjugates and geometric blur; normal incidence; equal angles; twice-angle rotation; finite aperture; object-side constraints when pivoting; state validation; and CSV preservation and formula safety.
- **Source checks passed.** Twelve application/utility JavaScript files passed syntax checks; 111 HTML identifiers, accessible ID references, local imports/assets, the complete offline shell, and all vendored SHA-256 hashes were verified.
- **18 browser checks passed.** The application loaded at `/mirror-studio/` with no remote runtime requests or primary-run browser errors. The checks covered 3D and SVG dragging, view-state preservation, signed results, reciprocal graph, screen focus, focal and aperture boundaries, plane pivot angles, answer concealment, all six completed inquiry tasks, notebook text safety and CSV download, setup-sharing isolation, persistence, keyboard controls and dialogs, offline reload with Three.js, a 390 px mobile layout without horizontal overflow, reduced motion, and automatic functional fallback with WebGL deliberately unavailable.
- **Visual review completed.** Desktop 3D, desktop 2D, and mobile layouts were captured and inspected. Narrow-screen ray labels use pixel spacing and shorter labels to reduce crowding. A static `dist/` package was generated successfully.

The local browser checks exercised the production files under a simulated GitHub repository path. No remote repository was created and no live GitHub deployment was performed. Firefox, Safari, assistive technology combinations, and a formal WCAG audit were not tested. The repository's GitHub Actions workflow will repeat the numerical and source checks when pushed.
