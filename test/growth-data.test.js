import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function collect(status, token = 'fake-token') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'growth-'));
  const out = path.join(tmp, 'data.json');
  try {
    const result = spawnSync(process.execPath, ['--input-type=module','-e', `
      global.fetch = async (url, opts) => {
        if (!url.startsWith('https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Asecuritycertprep.com/') ||
            opts.headers.Authorization !== 'Bearer fake-token') throw Error('unexpected request');
        const status = ${status};
        return new Response(JSON.stringify(status === 200 ? {} : {error:'private-sentinel'}), {status});
      };
      await import('./scripts/growth-data.mjs');
    `, 'collector', out], { encoding:'utf8', env: { ...process.env, GSC_ACCESS_TOKEN:token } });
    const data = JSON.parse(fs.readFileSync(out));
    assert.doesNotMatch(result.stdout + result.stderr + JSON.stringify(data), /private-sentinel|fake-token/);
    assert.equal(data.umami.connected,false);
    return { data:data.searchConsole, status:result.status, log:result.stderr };
  } finally { fs.rmSync(tmp, {recursive:true,force:true}); }
}

test('absent or rejected credentials cannot produce a successful report', () => {
  for (const result of [collect(200,''),collect(401),collect(403)]) {
    assert.equal(result.status,1);
    assert.equal(result.data.connected,false);
  }
  assert.match(collect(403).log,/403/);
});

test('zero search traffic is a valid response for a 28-day inclusive range', () => {
  const {data,status} = collect(200);
  assert.equal(status,0);
  assert.equal(data.connected,true);
  assert.deepEqual(data.totals,[]);
  assert.equal((Date.parse(data.range.endDate)-Date.parse(data.range.startDate))/86400000,27);
});
