import test from 'node:test';
import assert from 'node:assert/strict';
import { makeObservation, observationsCSV, sanitizeRecords } from '../js/notebook.js';
import { DEFAULT_STATE, solveMirror, screenProjection } from '../js/physics.js';

test('Notebook preserves signed measurements, commas, newlines, and UTF-8', () => {
  const row = makeObservation(DEFAULT_STATE, solveMirror(DEFAULT_STATE), screenProjection(DEFAULT_STATE), 'Image, "inverted"\nα');
  const csv = observationsCSV([row]);
  assert.ok(csv.startsWith('\uFEFF')); assert.ok(csv.includes('-30'));
  assert.ok(csv.includes('"Image, ""inverted""\nα"')); assert.ok(csv.endsWith('\r\n'));
});
test('User notes cannot execute as spreadsheet formulas', () => {
  for (const note of ['=1+1', '+SUM(1)', '-cmd', '@SUM(A1)', ' \t=1']) {
    const row = makeObservation(DEFAULT_STATE, solveMirror(DEFAULT_STATE), screenProjection(DEFAULT_STATE), note);
    assert.ok(observationsCSV([row]).includes('"\'' + note));
  }
});
test('Malformed saved notebook entries are discarded and bounded', () => {
  assert.deepEqual(sanitizeRecords(null), []);
  assert.deepEqual(sanitizeRecords([null, { mirror: '<img>', time: 'x' }]), []);
  const row = makeObservation(DEFAULT_STATE, solveMirror(DEFAULT_STATE), screenProjection(DEFAULT_STATE));
  assert.equal(sanitizeRecords(Array(220).fill(row)).length, 200);
  assert.equal(observationsCSV([]), '');
});
