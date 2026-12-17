// CVSS v3.1 base scores for well-known vectors (as published by NVD and the FIRST calculator).
import assert from 'node:assert/strict';
import test from 'node:test';
import { baseScore, parseVector, roundup, severity, vectorString } from '../js/cvss.js';

const KNOWN = {
  'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H': 9.8,
  'AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H': 10.0,
  'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N': 7.5,
  'AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H': 7.5,
  'AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H': 7.8,
  'AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N': 6.1,
  'AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H': 8.8,
  'AV:N/AC:L/PR:H/UI:N/S:U/C:H/I:H/A:H': 7.2,
  'AV:N/AC:L/PR:L/UI:N/S:C/C:L/I:L/A:N': 6.4,
  'AV:N/AC:H/PR:N/UI:N/S:U/C:H/I:H/A:H': 8.1,
  'AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H': 8.8,
  'AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N': 5.5,
  'AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N': 5.4,
  'AV:P/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H': 6.8,
  'AV:L/AC:L/PR:L/UI:N/S:C/C:H/I:H/A:H': 8.8,
  'AV:A/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H': 8.8,
  'AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N': 5.3,
  'AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N': 3.1,
  'AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:N': 0
};

test('known vectors score as published', () => {
  for (const [vector, expected] of Object.entries(KNOWN)) {
    assert.equal(baseScore(parseVector(vector)).score, expected, vector);
  }
});

test('severity bands follow v3.1', () => {
  assert.deepEqual([0, 0.1, 3.9, 4, 6.9, 7, 8.9, 9, 10].map(severity),
    ['None', 'Low', 'Low', 'Medium', 'Medium', 'High', 'High', 'Critical', 'Critical']);
});

test('roundup avoids floating point drift (spec Appendix A)', () => {
  assert.equal(roundup(4.000000000000001), 4.0);
  assert.equal(roundup(4.02), 4.1);
  assert.equal(roundup(4.0), 4.0);
});

test('vectors parse with or without the prefix, and round-trip', () => {
  const v = 'CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N';
  assert.equal(vectorString(parseVector(v)), v);
  assert.equal(vectorString(parseVector('AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N')), v);
  assert.ok(parseVector('CVSS:3.0/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H'));
  assert.ok(parseVector('AC:L/AV:N/PR:N/UI:N/S:U/C:H/I:H/A:H'), 'any order');
});

test('incomplete, repeated or unknown metrics are rejected', () => {
  for (const bad of ['', 'AV:N', 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H', 'AV:X/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
    'AV:N/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', 'AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H/E:P', 'CVSS:4.0/AV:N/AC:L/AT:N/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N', null]) {
    assert.equal(parseVector(bad), null, String(bad));
  }
});

test('every one of the 2592 base vectors scores between 0 and 10 with one decimal', () => {
  const lists = [['N','A','L','P'],['L','H'],['N','L','H'],['N','R'],['U','C'],['H','L','N'],['H','L','N'],['H','L','N']];
  let n = 0;
  const walk = (i, acc) => {
    if (i === lists.length) {
      const [AV, AC, PR, UI, S, C, I, A] = acc;
      const { score } = baseScore({ AV, AC, PR, UI, S, C, I, A });
      assert.ok(score >= 0 && score <= 10 && Math.round(score * 10) === score * 10, acc.join());
      if (C === 'N' && I === 'N' && A === 'N') assert.equal(score, 0);
      n++;
      return;
    }
    for (const v of lists[i]) walk(i + 1, [...acc, v]);
  };
  walk(0, []);
  assert.equal(n, 2592);
});

test('the calculator page is built, listed, linked from both CVSS guides and shows correct examples', async () => {
  const { build } = await import('../scripts/build-pages.mjs');
  const files = build({ previous: null, today: '2026-12-17' });
  const html = files.get('tools/cvss-calculator.html');
  assert.match(html, /<link rel="canonical" href="https:\/\/securitycertprep\.com\/tools\/cvss-calculator\.html" \/>/);
  assert.match(files.get('sitemap.xml'), /<loc>https:\/\/securitycertprep\.com\/tools\/cvss-calculator\.html<\/loc>/);
  assert.match(html, /<script type="module" src="\.\.\/js\/cvss-page\.js"><\/script>/);
  for (const [vector, text] of [['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H', '9.8 Critical'], ['AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N', '7.5 High'],
    ['AV:L/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:H', '7.8 High'], ['AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N', '6.1 Medium']]) {
    assert.ok(html.includes(`<code>${vector}</code></a></td><td>${text}</td>`), vector);
  }
  for (const guide of ['pentest/cvss-scoring.html', 'cysa/cvss-scoring.html']) {
    assert.match(files.get(guide), /href="\.\.\/tools\/cvss-calculator\.html"/, guide);
  }
});
