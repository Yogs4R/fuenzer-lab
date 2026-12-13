import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fixRequest,
  matchesStats,
  numbersInText,
  reviewLine,
  statNumbers,
  unmatchedNumbers,
} from '../src/agents/reviewer.js';
import type { Reference } from '../src/tools/crossref.js';

const stats = {
  method: 'Pearson correlation',
  n: 120,
  results: { r: -0.412, p: 0.0001, mean_hours: 3.27, share_daily: 0.825, groups: [{ n: 64 }] },
};

test('statNumbers flattens nested values', () => {
  assert.deepEqual(
    statNumbers(stats).sort((a, b) => a - b),
    [-0.412, 0.0001, 0.825, 3.27, 64, 120],
  );
});

test('numbersInText skips years, labels, citations, headings and small integers', () => {
  const md = [
    '# Hasil 2024',
    'Sebanyak 120 mahasiswa (2023) mengisi survei [@smith2020; @lee2019].',
    'Korelasi r = -0,412 dengan p < 0,001 dan 82,5% responden aktif setiap hari.',
    'Lihat Gambar 3 dan Tabel 2; ada 4 kelompok.',
    '![Gambar 1. Grafik](analysis/charts/a.png)',
  ].join('\n');
  assert.deepEqual(numbersInText(md), ['120', '-0,412', '82,5%']);
});

test('matchesStats handles rounding, decimal commas, percentages and signs', () => {
  const v = statNumbers(stats);
  assert.ok(matchesStats('-0,412', v));
  assert.ok(matchesStats('-0.41', v));
  assert.ok(matchesStats('0.41', v)); // sign dropped in prose ("a correlation of 0.41")
  assert.ok(matchesStats('3,3', v));
  assert.ok(matchesStats('82,5%', v));
  assert.ok(matchesStats('82.5', v)); // share written as a percent without the sign
  assert.ok(matchesStats('120', v));
  assert.ok(!matchesStats('0.52', v));
  assert.ok(!matchesStats('150', v));
  assert.ok(!matchesStats('45%', v));
});

test('unmatchedNumbers accepts numbers quoted from a reference abstract', () => {
  const refs = [
    { key: 'a', title: 'Study', abstract: 'About 67% of students use it daily.' },
  ] as Reference[];
  const md =
    'Studi lain menemukan 67% pengguna harian [@a], sedangkan kami menemukan r = 0,52 dan n = 120.';
  assert.deepEqual(unmatchedNumbers(md, stats, refs), ['0,52']);
  assert.deepEqual(unmatchedNumbers('Rata-rata 3,27 jam.', null, []), ['3,27']);
});

test('fixRequest and reviewLine', () => {
  const req = fixRequest([
    { type: 'number', quote: 'r = 0,52', problem: 'not in stats.json', fix: 'use -0,412' },
  ]);
  assert.match(req, /1\. \[number\] "r = 0,52"/);
  assert.equal(reviewLine({ fixed: 2, unmatched: [] }, 'id'), '🧐 Reviewer: 2 masalah diperbaiki');
  assert.match(reviewLine({ fixed: 0, unmatched: ['0,52'] }, 'en'), /check these numbers .*0,52/);
});
