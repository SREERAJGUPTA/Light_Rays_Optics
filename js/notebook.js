export const MAX_RECORDS = 200;

export function makeObservation(state, result, projection, note = '', now = new Date()) {
  return {
    time: now.toISOString(), mirror: state.mirror, grade: state.grade,
    object_cm: -state.distance, normal_u_cm: result.u,
    focal_cm: Number.isFinite(result.f) ? result.f : 'infinity',
    image_cm: Number.isFinite(result.v) ? result.v : 'infinity',
    magnification: result.m ?? 'undefined', classification: result.classification,
    screen_cm: -state.screen, blur_cm: projection.blur ?? '',
    tilt_deg: state.tilt, aperture_cm: state.aperture, height_cm: state.height,
    note: String(note).slice(0, 160),
  };
}

export function sanitizeRecords(records) {
  if (!Array.isArray(records)) return [];
  return records.filter(row => row && typeof row === 'object'
    && ['plane', 'concave', 'convex'].includes(row.mirror)
    && typeof row.time === 'string').slice(-MAX_RECORDS).map(row => {
    const clean = {};
    for (const key of Object.keys(makeObservation({ distance: 1 }, { u: -1 }, {}))) {
      const value = row[key];
      clean[key] = typeof value === 'number' && Number.isFinite(value) ? value
        : typeof value === 'string' ? value.slice(0, 200) : '';
    }
    return clean;
  });
}

export function observationsCSV(records) {
  if (!records.length) return '';
  const keys = Object.keys(records[0]);
  const escape = value => {
    if (typeof value === 'number') return String(value);
    let string = String(value ?? '');
    // Keep user-written notes from becoming spreadsheet formulas on import.
    if (/^[\s]*[=+\-@]/.test(string)) string = "'" + string;
    return '"' + string.replaceAll('"', '""') + '"';
  };
  return '\uFEFF' + [keys.join(','), ...records.map(row => keys.map(key => escape(row[key])).join(','))].join('\r\n') + '\r\n';
}
