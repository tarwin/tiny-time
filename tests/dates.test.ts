import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, financialYear, fmtDate, fmtHM, parseDuration, period, weekOf } from '../src/shared/dates.ts';

test('parseDuration takes the ways people type time', () => {
  assert.equal(parseDuration('1:30'), 5400);
  assert.equal(parseDuration('1.5'), 5400);
  assert.equal(parseDuration('90m'), 5400);
  assert.equal(parseDuration('1h 30m'), 5400);
  assert.equal(parseDuration('2h'), 7200);
  assert.equal(parseDuration(''), 0);
  assert.equal(parseDuration('soon'), null);
});

test('weeks start Monday or Sunday', () => {
  assert.deepEqual(weekOf('2026-12-05', 1)[0], '2026-11-30');
  assert.deepEqual(weekOf('2026-12-05', 0)[0], '2026-11-29');
  assert.equal(weekOf('2026-12-05', 1).length, 7);
});

test('dates', () => {
  assert.equal(addDays('2026-02-27', 2), '2026-03-01');
  assert.equal(fmtDate('2026-07-04'), '4 Jul 2026');
  assert.equal(fmtDate('2026-07-04', true), 'Jul 4, 2026');
  assert.equal(period('2026-06-18', '2026-09-09'), '18 Jun – 9 Sep 2026');
  assert.equal(period('2025-12-30', '2026-01-02'), '30 Dec 2025 – 2 Jan 2026');
  assert.equal(period('2026-06-17', '2026-06-17'), '17 Jun 2026');
  assert.equal(fmtHM(5400), '1:30');
});

test("India's financial year turns over in April", () => {
  assert.equal(financialYear('2026-03-31'), '2025-26');
  assert.equal(financialYear('2026-04-01'), '2026-27');
});
