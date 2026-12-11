# Reflection & Mirror Studio - Model card

## Coordinate system and units

The mirror pole is P = (0, 0). The horizontal principal axis is x, vertical height is y, and the illustrative 3D bench adds z for hardware depth. All solver lengths are centimetres; angles in the controls are degrees. Incident light travels towards +x. A real on-axis object has u = -distance.

The UI accepts positive distance magnitudes for the object, screen, and focal-length sliders. Grade 12 outputs show their signed optical values. Grade 10 outputs show magnitudes and specify whether the image is in front of or behind the mirror. Switching grade or view preserves the experiment.

## Spherical mirrors: paraxial approximation

Concave mirrors use f = -|f| and R = 2f. Convex mirrors use f = +|f| and R = 2f.

```text
1/v + 1/u = 1/f
v = fu/(u - f)
m = -v/u
image height = m * object height
```

A finite v < 0 is a real image on the incident-light side; v > 0 is virtual behind the mirror. A negative m indicates inversion. When 1/f - 1/u is zero within 1e-9 inverse centimetres, the solver returns an explicit afocal classification, v = -Infinity, and undefined finite magnification. No arbitrary large finite distance is substituted.

For a mirror intercept (0, y), all paraxial outgoing rays share the direction:

```text
d = (-1, h/u + y * (1/f - 1/u))
```

The parallel ray uses y = h; the pole ray uses y = 0; the focus-directed ray uses y = fh/(f-u) when finite. A ray is omitted if its intercept lies outside the selected aperture. Two faint marginal rays identify the accepted aperture boundary. The outgoing rays converge to the same analytical conjugate, or their backward extensions meet at a virtual image. This is verified independently against explicit known intersections.

Curvature in the drawings and 3D apparatus is schematic: the optical interaction surface is the mirror's pole plane. The 3D disc is an apparatus representation, not a photorealistic environment-reflection shader. High object heights and apertures intentionally remain explorable, but the numerical model does not become an exact spherical tracer at large angles.

## Plane mirrors and pivoting

For a plane mirror whose normal has rotated through alpha:

```text
n = (cos(alpha), sin(alpha))
reflected direction = d - 2 * dot(d, n) * n
reflected point = p - 2 * dot(p, n) * n
```

Both object endpoints are reflected exactly across the mirror line. The image preserves length but rotates with the mirror. The displayed u and v are perpendicular distances from the object base and its image to the mirror, not their x coordinates when the mirror is tilted. m = +1 denotes equal size. At zero tilt, u = -distance and v = +distance.

Incidence and reflection angles are measured between the pole ray and the normal. With the incident ray held fixed, rotating the mirror by alpha rotates the reflected ray by 2*alpha. Rotation is bounded by +/-20 degrees and, for a tall object very close to the plane, further limited to keep its tip on the reflecting side. Values for reflected rotation are relative to the same object's zero-tilt pole ray.

## Detector and defocus

The screen sits at x = -screen distance and spans y = +/-7 cm. It is an ideal sampling detector: it intercepts outgoing visible rays but does not occlude the incident beam or apparatus. Other hardware occlusion is ignored, as in a textbook longitudinal projection.

For a real image at v < 0:

```text
geometrical blur diameter = aperture * |1 - screen distance / |v||
centre of object-tip bundle = screen distance * h/u
```

The preview draws a schematic arrow with this defocus. It is not a photometric radiance model, and its display blur is capped for performance. "Sharp image found" requires a blur no greater than 0.16 cm and a fully contained image-tip bundle. A virtual or afocal image cannot produce a focused projected arrow. "Find focus" moves the screen to a real conjugate only when it lies in the screen's 2-80 cm travel range; it is unavailable in Investigate mode and while answers are hidden.

## Domain

| Quantity | Range |
| --- | --- |
| Object distance magnitude | 2-80 cm |
| Focal length magnitude | 5-20 cm |
| Object height | 1-6 cm |
| Screen distance in front | 2-80 cm |
| Circular mirror aperture diameter | 4-12 cm |
| Plane mirror rotation | -20 to +20 degrees |

The solver can return image distances beyond the visible bench or screen travel. Such values remain in numerical outputs, while the renderer clips the rays and avoids drawing an off-frame image. The 2D view explicitly labels an image beyond its view. A focused result beyond the detector's travel range cannot be captured by that detector. Input state is validated and clamped at load and on every adjustment.

## Learning and accessibility

Explore, Explain, Investigate, and Teacher modes share one optical state. Investigate supplies six tasks: three real-image conjugates, convex virtual-image projection, plane-mirror twice-angle rotation, and the concave inside-focus virtual image. Grade 12 adds quantitative inquiry prompts.

Range inputs and numeric fields provide keyboard alternatives to direct manipulation. Tabs support Left/Right, Home, and End. An accessible experiment summary updates without narrating every frame. Modals use native dialog focus handling. Reduced-motion preferences stop the light markers. WebGL failure switches to a fully functional SVG laboratory. The 3D canvas itself is illustrative and does not provide separate keyboard camera navigation; all experiment settings and results have DOM equivalents.

Teacher answer concealment is a display control, not secure access control. Hidden values are replaced in visible readouts and notebook tables, the computed image and virtual extensions are suppressed, numerical feedback is withheld, and CSV export is disabled. Physical rays and the detector preview remain visible for observation.

## Reproducibility and limitations

The optical model has no random inputs, external APIs, or account dependencies. Tests run independently of Three.js and the DOM. Animation speed represents ray direction only, not travel time or the speed of light. Missing effects include exact spherical aberration, diffraction, polarization, absorption, chromatic effects, surface roughness, mirror thickness, and finite source depth. See `tests/physics.test.mjs` for independent numerical oracles.
