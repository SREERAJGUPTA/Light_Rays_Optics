# Analysis of the supplied playbook

Source: *The Light Atelier - Single-Lab Production Prompt Playbook_Neon.pdf*, five pages, supplied by the user. All five pages were rendered and reviewed, and text was extracted for cross-checking. The filename mentions Neon; the PDF itself is a white, navy, and crimson production guide, not a finished website mockup. The application uses a coherent dark palette with lime incident light, mint reflected light, and purple virtual extensions.

## What the document contains

Page 1 explains a one-laboratory-at-a-time approach for a proposed twelve-studio Grade 10-12 optics suite. Page 2 supplies a reusable production-prompt template, four learning modes, a staged verification process, and packaging expectations. Pages 3-5 list the twelve possible studios with apparatus gestures, equations, learner tasks, and independent numerical reference values.

The PDF does not choose a studio or provide a complete shared master specification. It refers to `Light_Atelier_Master_Production_Prompt.pdf`, which was not attached. The user explicitly selected **Reflection & Mirror Studio** during clarification.

## How source instructions were handled

Instructions inside the PDF were treated as source material for requirements analysis. They did not authorize opening new chats, obeying an unavailable document, creating sibling labs, changing accounts, publishing a site, or contacting anyone. The user's actual request was to analyze the supplied PDF and produce complete HTML, CSS, and JavaScript suitable for a GitHub repository. The user's selected module and requested JavaScript output determined the implementation scope.

The PDF suggests TypeScript for its solver; this deliverable uses a pure JavaScript module with independent Node tests to match the requested file types. It supplies direct deployment files and a GitHub Pages workflow, rather than registering or publishing a hosted Site.

## Implemented requirements

| Playbook requirement | Implementation |
| --- | --- |
| One independently runnable studio | Standalone 01 MIRROR application, with no sibling routes or placeholder labs |
| Plane, concave, and convex mirrors | Three selectable apparatus types |
| Pivot a plane mirror | Exact planar reflection; slider, number field, and draggable pivot |
| Slide an illuminated object | Dragging in 2D/3D and labeled distance controls |
| Focus a real image on a screen | Adjustable detector, geometric blur preview, and three focused conjugate tasks |
| Grade 10 foundation | Magnitudes, qualitative image properties, principal rays, guided experiments |
| Grade 12 enrichment | New Cartesian signs, numerical substitutions, derivation, reciprocal graph |
| Explore / Explain / Investigate / Teacher | Four functioning learning panels with shared apparatus state |
| Independent verification | Pure solver and a separate numerical test suite |
| Same state in 2D and 3D | Shared controller, solver, ray tracing, and geometry helpers |
| Actual versus virtual rays | Solid incident/reflected rays and dashed backward extensions |
| Finite aperture | Principal-ray clipping and faint marginal rays |
| Focal singularity | Explicit afocal state with parallel reflected rays and no finite screen focus |
| Zero runtime CDNs | Pinned, local Three.js r180 core, module, and OrbitControls |
| Offline-ready production package | All assets local; scoped service worker on supported HTTPS/localhost origins |
| CSV observations and README | Persistent notebook, CSV export, documentation, tests, deployment workflow |
| Keyboard / screen reader access | DOM alternatives for dragging, labeled controls, semantic tabs and dialogs, live experiment summary |

## PDF reference cases

For a concave mirror with f = -10 cm: u = -30 gives v = -15 and m = -0.5; u = -20 gives v = -20 and m = -1; u = -5 gives v = +10 and m = +2; u = -10 gives parallel reflected rays and an image at infinity. For a convex mirror with f = +10 cm, u = -30 gives v = +7.5 and m = +0.25. An untilted plane mirror with u = -12 gives v = +12 and m = +1. Every listed case is checked independently in the test suite.

The extra concave conjugate u = -15, v = -30, m = -2 supports the third real-image focusing task. Its 2 cm object keeps the projected image within the physical screen height.

## Explicit boundaries

This application is a first-order educational model, not an exact nonparaxial spherical-mirror simulator. A physical mirror's wide-aperture aberration, diffraction, photometric intensity, and apparatus occlusion are not represented. The screen samples the outgoing beam without blocking incoming rays. The missing master PDF's additional release gates, full curriculum text, and unspecified accessibility requirements cannot be claimed as satisfied. Accessibility features are implemented, but no formal WCAG certification is implied.
