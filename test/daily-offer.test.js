import test from 'node:test';
import assert from 'node:assert/strict';
import { createDailyOffer, offerEligible } from '../js/daily-offer.js';
import { dailyOfferPanel } from '../js/views.js';
import { createMemoryStorage } from '../js/store.js';

function learner(n = 10, size = 20) {
  return { user: { id: 'a' }, memoryKey: 'a', dailyEmail: [],
    session: { id:'session', mode:'practice', phase:'feedback', index:n-1,
      meta:{owner:'a', exam:'cism'}, log:Array(n), questions:Array(size) }};
}

test('offer only on the tenth answer or the last answer of a shorter set', () => {
  for (const n of [1,9,11,20]) assert.equal(offerEligible(learner(n),0),false);
  assert.equal(offerEligible(learner(),0),true);
  const state = learner(5,5);
  state.session.mode = 'daily';
  assert.equal(offerEligible(state,0),true);
  for (const mode of ['mock','srs','review']) {
    assert.equal(offerEligible({...state, session:{...state.session,mode}},0),false);
  }
  state.session.phase='ask';
  assert.equal(offerEligible(state,0),false);
});

test('guests, switched accounts, unknown status and any subscriber are excluded', () => {
  for (const patch of [{user:null},{user:{id:'b'}},{dailyEmail:null},{dailyEmail:'busy'},
    {dailyEmail:['cism']},{dailyEmail:['cisa']}]) {
    assert.equal(offerEligible({...learner(),...patch},0),false);
  }
});

test('dismissal lasts seven days for this account, without an enrollment call', async () => {
  const state=learner(), storage=createMemoryStorage(), events=[];
  const offer=createDailyOffer(state,storage,{},name=>events.push(name),()=>{});
  const now=Date.now();
  await offer.act('daily-later');
  const until=Number(storage.getItem('a.daily-offer'));
  assert.ok(until>=now+7*86400000 && until<=Date.now()+7*86400000);
  assert.equal(offerEligible(state,until,until-1),false);
  assert.equal(offerEligible(state,until,until),true);
  assert.equal(offer.status(),'');
  assert.deepEqual(events,['daily-offer-dismiss']);
  assert.equal(createDailyOffer(learner(),storage).status(),'');
  assert.equal(createDailyOffer({...learner(),memoryKey:'b'},storage).status(),'ready');
});

test('only explicit enrollment saves, prevents duplicates, retries and counts a later practice day once', async () => {
  const state=learner(), storage=createMemoryStorage(), events=[];
  let calls=0;
  const account={async setDailyEmail(on) {
    assert.equal(on,true);
    if (++calls===1) return false;
    state.dailyEmail=['cism'];
    return true;
  }};
  const offer=createDailyOffer(state,storage,account,(name,data)=>events.push([name,data]),()=>{});
  assert.equal(offer.status(),'ready');
  assert.equal(calls,0);
  await Promise.all([offer.act('daily-enroll'),offer.act('daily-enroll')]);
  assert.equal(calls,1);
  assert.equal(offer.status(),'error');
  await offer.act('daily-enroll');
  assert.equal(offer.status(),'saved');
  state.session.index++;
  assert.equal(offer.status(),'');
  offer.answered('cism');
  storage.setItem('a.daily-offer.cism','2020-01-01');
  offer.answered('cism');
  offer.answered('cism');
  assert.deepEqual(events,['error','enroll','return'].map(x=>['daily-offer-'+x,{exam:'cism'}]));
});

test('offer names the exam and explains timing, consent and withdrawal', () => {
  const html=dailyOfferPanel('ready',{name:'CISM'});
  assert.match(html,/CISM/);
  assert.match(html,/07:00 Amsterdam/);
  assert.match(html,/Unsubscribe anytime/);
  assert.match(html,/Maybe later/);
  assert.doesNotMatch(html,/checked|autofocus/);
});

test('aggregate counter allows only offer events and ignores analytics failures', async () => {
  const { countDailyOffer } = await import('../js/daily-offer.js');
  const calls = [];
  const client = { rpc(name, payload) {
    calls.push([name,payload]);
    if (calls.length === 1) throw Error('unavailable');
    return Promise.reject(Error('offline'));
  }};
  const events = ['view','dismiss','enroll','error','return'];
  for (const event of [...events,'other','view-extra','view@example.com']) {
    countDailyOffer(client,'daily-offer-'+event);
  }
  countDailyOffer(null,'daily-offer-view');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls,events.map(p_event => ['count_daily_offer',{p_event}]));
});
