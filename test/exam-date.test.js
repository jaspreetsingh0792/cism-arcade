import test from 'node:test';
import assert from 'node:assert/strict';
import { examCountdown } from '../js/format.js';
import { createMemoryStorage, emptyStore, loadStore, saveStore, mergeStores } from '../js/store.js';
import { examDatePanel } from '../js/views.js';

test('calendar pace counts today but excludes exam day and rejects malformed dates', () => {
  assert.deepEqual(examCountdown('2027-03-27','2027-03-29',13), { days:2, perDay:7 });
  assert.equal(examCountdown('2027-03-27','2027-02-29',13), null);
  assert.equal(examCountdown('2027-03-27','',13), null);
  assert.equal(examCountdown('2027-03-27','2027-03-27',13).perDay,0);
  assert.equal(examCountdown('2027-03-27','2027-03-28',0).perDay,0);
});

test('exam dates stay scoped to the current user, survive sync and clear with the store', () => {
  const local = createMemoryStorage();
  const dates = { cism:'2027-01-11', cisa:'2027-01-15' };
  saveStore(local, {...emptyStore(), examDates:dates}, 'a');
  assert.deepEqual(mergeStores(emptyStore(), loadStore(local,'a')).examDates, dates);
  assert.deepEqual(loadStore(local,'b').examDates, {});
  saveStore(local,emptyStore(),'a');
  assert.deepEqual(loadStore(local,'a').examDates,{});
});

test('countdown gives useful states for past dates, exam day and completed banks', () => {
  const render = (examDate,unseen=15) => examDatePanel({today:'2027-01-01',examDate,unseen});
  assert.match(render('2027-01-03'),/8 new questions a day/);
  assert.match(render('2027-01-01'),/Exam day/);
  assert.match(render('2026-12-31'),/has passed/);
  assert.match(render('2027-01-03',0),/review/i);
  assert.doesNotMatch(render('<script>'),/<script>/);
});
