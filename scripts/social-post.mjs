// Brand posts for X, Bluesky, Mastodon and a Telegram channel (.github/workflows/social.yml): approved by the
// owner on a GitHub issue, or posted at once when the repository variable SOCIAL_AUTOPOST is 'true'.
//   node scripts/social-post.mjs draft            print today's post (JSON: title, body) for a GitHub issue
//   node scripts/social-post.mjs publish <file>   post the text in <file> to every platform with secrets set
// The post is that day's daily question (question 1 of /daily/<exam>/, the same as the daily email),
// for one exam in a weekly rotation. Secrets (GitHub, created by the owner):
//   Bluesky: BLUESKY_HANDLE, BLUESKY_APP_PASSWORD
//   X:       X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET
//   Mastodon: MASTODON_URL (e.g. https://infosec.exchange), MASTODON_TOKEN (scope write:statuses)
//   Telegram: TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL (@name; the bot must be an admin of the channel)
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXAMS } from '../js/domains.js';
import { dayNumber } from '../js/daily-pick.js';
import { loadBanks, questionFor } from './daily-email.mjs';

const SITE = 'https://securitycertprep.com';
const LETTERS = ['A', 'B', 'C', 'D'];
export const ROTATION = ['cissp', 'secplus', 'cism', 'cisa', 'ccsp', 'cysa', 'crisc'];
export const MARKER = '<!-- social-post: the text above is posted as is when the owner adds the "approved" label -->';

const graphemes = (text) => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(text)].length;
/** X counts every link as 23 characters. */
const xLength = (text) => [...text.replace(/https?:\/\/\S+/g, 'x'.repeat(23))].length;
export const fits = (text) => graphemes(text) <= 300 && xLength(text) <= 280;

/** The post: question, options if they fit, and a link to answer it. Shortens the stem if it must. */
export function postText(exam, q) {
  const link = `${SITE}/daily/${exam.id}/`;
  const head = `${exam.name} question of the day`;
  const options = q.options.map((o, i) => `${LETTERS[i]}) ${o}`).join('\n');
  const tries = [
    `${head}\n\n${q.stem}\n\n${options}\n\nAnswer and why: ${link}`,
    `${head}\n\n${q.stem}\n\nPick your answer: ${link}`
  ];
  for (const text of tries) if (fits(text)) return text;
  let stem = q.stem;
  while (stem.length > 20 && !fits(`${head}\n\n${stem}…\n\nPick your answer: ${link}`)) stem = stem.slice(0, stem.lastIndexOf(' ', stem.length - 2));
  return `${head}\n\n${stem}…\n\nPick your answer: ${link}`;
}

export function draft(now = new Date()) {
  const day = dayNumber(now);
  const examId = ROTATION[((day % ROTATION.length) + ROTATION.length) % ROTATION.length];
  const exam = EXAMS.find((e) => e.id === examId);
  const { bank } = loadBanks([examId]).get(examId);
  const q = questionFor(bank, day);
  const text = postText(exam, q);
  return {
    title: `Social post: ${exam.name} question of the day (${now.toISOString().slice(0, 10)})`,
    body: `${text}\n\n${MARKER}\n\nEdit the text above if you like, then add the \`approved\` label to post it to Bluesky, X, Mastodon and Telegram. Close the issue to skip it.\n\nAnswer: ${LETTERS[q.answer]}. Question \`${q.id}\`.`
  };
}

/** The post text from an issue body: everything before the marker. */
export function textFromIssue(body) {
  const i = body.indexOf(MARKER);
  return (i >= 0 ? body.slice(0, i) : body).replace(/\r\n/g, '\n').trim();
}

/** Bluesky links need facets with UTF-8 byte offsets. */
export function blueskyFacets(text) {
  const facets = [];
  for (const match of text.matchAll(/https?:\/\/\S+/g)) {
    const byteStart = Buffer.byteLength(text.slice(0, match.index));
    facets.push({ index: { byteStart, byteEnd: byteStart + Buffer.byteLength(match[0]) }, features: [{ $type: 'app.bsky.richtext.facet#link', uri: match[0] }] });
  }
  return facets;
}

async function postBluesky(text, env) {
  const session = await fetch('https://bsky.social/xrpc/com.atproto.server.createSession', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: env.BLUESKY_HANDLE, password: env.BLUESKY_APP_PASSWORD })
  }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Bluesky sign-in: HTTP ${r.status}`))));
  const res = await fetch('https://bsky.social/xrpc/com.atproto.repo.createRecord', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${session.accessJwt}` },
    body: JSON.stringify({ repo: session.did, collection: 'app.bsky.feed.post', record: { $type: 'app.bsky.feed.post', text, facets: blueskyFacets(text), createdAt: new Date().toISOString(), langs: ['en'] } })
  });
  if (!res.ok) throw new Error(`Bluesky post: HTTP ${res.status} ${await res.text()}`);
  const { uri } = await res.json();
  return `https://bsky.app/profile/${session.handle}/post/${uri.split('/').pop()}`;
}

/** OAuth 1.0a header for X (user context). The JSON body is not part of the signature. */
export function oauthHeader(method, url, keys, nonce = crypto.randomBytes(16).toString('hex'), timestamp = Math.floor(Date.now() / 1000).toString()) {
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const params = { oauth_consumer_key: keys.X_API_KEY, oauth_nonce: nonce, oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: timestamp, oauth_token: keys.X_ACCESS_TOKEN, oauth_version: '1.0' };
  const paramString = Object.keys(params).sort().map((k) => `${enc(k)}=${enc(params[k])}`).join('&');
  const base = [method.toUpperCase(), enc(url), enc(paramString)].join('&');
  const signature = crypto.createHmac('sha1', `${enc(keys.X_API_SECRET)}&${enc(keys.X_ACCESS_SECRET)}`).update(base).digest('base64');
  return 'OAuth ' + Object.entries({ ...params, oauth_signature: signature }).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${enc(k)}="${enc(v)}"`).join(', ');
}

async function postX(text, env) {
  const url = 'https://api.x.com/2/tweets';
  const res = await fetch(url, { method: 'POST', headers: { authorization: oauthHeader('POST', url, env), 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
  if (!res.ok) throw new Error(`X post: HTTP ${res.status} ${await res.text()}`);
  const { data } = await res.json();
  return `https://x.com/i/web/status/${data.id}`;
}

async function postMastodon(text, env) {
  const res = await fetch(`${env.MASTODON_URL.replace(/\/+$/, '')}/api/v1/statuses`, {
    method: 'POST', headers: { authorization: `Bearer ${env.MASTODON_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ status: text, language: 'en' })
  });
  if (!res.ok) throw new Error(`Mastodon post: HTTP ${res.status} ${await res.text()}`);
  return (await res.json()).url;
}

async function postTelegram(text, env) {
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TELEGRAM_CHANNEL, text })
  });
  // The token is part of the URL: never echo the request, only the API's own description.
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.ok) throw new Error(`Telegram post: HTTP ${res.status} ${body.description || ''}`.trim());
  const { chat, message_id: id } = body.result;
  return chat.username ? `https://t.me/${chat.username}/${id}` : `Telegram message ${id}`;
}

export async function publish(text, env = process.env) {
  if (!fits(text)) throw new Error('The post is longer than X (280) or Bluesky (300) allows. Shorten it and add the label again.');
  const targets = [
    ['Bluesky', ['BLUESKY_HANDLE', 'BLUESKY_APP_PASSWORD'], postBluesky],
    ['X', ['X_API_KEY', 'X_API_SECRET', 'X_ACCESS_TOKEN', 'X_ACCESS_SECRET'], postX],
    ['Mastodon', ['MASTODON_URL', 'MASTODON_TOKEN'], postMastodon],
    ['Telegram', ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHANNEL'], postTelegram]
  ];
  const lines = [];
  for (const [name, keys, post] of targets) {
    if (!keys.every((k) => env[k])) { lines.push(`- ${name}: skipped (secrets not set)`); continue; }
    try { lines.push(`- ${name}: ${await post(text, env)}`); }
    catch (error) { lines.push(`- ${name}: failed, ${error.message}`); }
  }
  return lines.join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, file] = process.argv.slice(2);
  if (mode === 'draft') console.log(JSON.stringify(draft()));
  else if (mode === 'publish') console.log(await publish(textFromIssue(fs.readFileSync(file, 'utf8'))));
  else { console.error('Use: draft | publish <file>'); process.exit(1); }
}
