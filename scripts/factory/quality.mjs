// Local-only adapter to the private repository's existing question PR gate.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { EXAMS } from '../../js/domains.js';

const bank = process.argv[2];
const { measure, regression } = await import(pathToFileURL(path.resolve(bank,'quality/dashboard.mjs')));
const failures = [];
for (const {data,id} of EXAMS) {
  const prior = JSON.parse(execFileSync('git',['show','HEAD:'+data],{cwd:bank,maxBuffer:32*1024*1024})).questions;
  const next = JSON.parse(fs.readFileSync(data)).questions;
  // Never print private questions, including in an assertion diff.
  assert(JSON.stringify(next.slice(0,prior.length))===JSON.stringify(prior),id+' baseline mismatch');
  const added = next.slice(prior.length);
  assert(added.every(q=>q.id.startsWith('fv2-')),id+' unrelated edit');
  if (regression(measure(next),measure(prior))) failures.push(id);
}
if (failures.length) {
  console.error('Length bias review required:',failures.join(', '));
  process.exitCode = 1;
}
