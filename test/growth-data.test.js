import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function collect(status, token = 'private-sentinel', refresh = 200, scope = 'webmasters.readonly') {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'growth-'));
  const out = path.join(tmp, 'data.json');
  try {
    const result = spawnSync(process.execPath, ['--input-type=module','-e', `
      global.fetch = async (url, opts) => {
        if (url === 'https://oauth2.googleapis.com/token') {
          if (opts.body.get('grant_type') !== 'refresh_token' || opts.body.get('refresh_token') !== 'private-sentinel') throw Error();
          return new Response(JSON.stringify({access_token:'fake-token',scope:'https://www.googleapis.com/auth/${scope}'}), {status:${refresh}});
        }
        if (!url.startsWith('https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Asecuritycertprep.com/') ||
            opts.headers.Authorization !== 'Bearer fake-token') throw Error('unexpected request');
        const status = ${status};
        return new Response(JSON.stringify(status === 200 ? {} : {error:'private-sentinel'}), {status});
      };
      await import('./scripts/growth-data.mjs');
    `, 'collector', out], { encoding:'utf8', env: { ...process.env, GSC_OAUTH:token && JSON.stringify({client_id:'client',client_secret:'private-sentinel',refresh_token:token}) } });
    const data = JSON.parse(fs.readFileSync(out));
    assert.doesNotMatch(result.stdout + result.stderr + JSON.stringify(data), /private-sentinel|fake-token/);
    assert.equal(data.umami.connected,false);
    return { data:data.searchConsole, status:result.status, log:result.stderr };
  } finally { fs.rmSync(tmp, {recursive:true,force:true}); }
}

test('absent or rejected credentials cannot produce a successful report', () => {
  for (const result of [collect(200,''),collect(401),collect(403),collect(200,'private-sentinel',400),collect(200,'private-sentinel',200,'webmasters')]) {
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

import { report } from '../scripts/growth-report.mjs';

test('daily report uses aggregate metrics and never prints raw query or page values', () => {
  const searchConsole = {range:{startDate:'2026-11-17',endDate:'2026-12-14'},
    totals:[{clicks:2,impressions:100,ctr:0.02,position:12.3}],
    queries:[{keys:['private-query']}],pages:[{keys:['private-url'],impressions:1,position:14}],sitemaps:{}};
  const text = report({searchConsole},[{number:78,author:{login:'app/claude'}}]);
  assert.match(text,/2 clicks.*100 impressions.*2.00%.*12.3/);
  assert.match(text,/#78/);
  assert.doesNotMatch(text,/private-/);
});
