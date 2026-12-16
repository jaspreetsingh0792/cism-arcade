import assert from 'node:assert/strict';
import test from 'node:test';
import { viewChooseExam } from '../js/views.js';

test('the landing shows a question straight after the hero and links today’s quiz', () => {
  const returning = viewChooseExam('cissp', false, null);
  assert.ok(returning.indexOf('id="try"') < returning.indexOf('class="stat-band'), 'sample question comes before the stats');
  assert.match(returning, /href="daily\/cissp\/" data-track="home-daily" data-exam="cissp"/);
  assert.match(returning, /<a class="btn small primary" href="#\/practice">Practise more CISSP questions<\/a>/);

  const first = viewChooseExam('cism', true, null);
  assert.match(first, /data-act="scroll" data-to="try">Try a question now</);
  assert.match(first, /href="daily\/" data-track="home-daily"/);
  assert.match(first, /data-to="certs">Choose your exam and keep going</);
});
