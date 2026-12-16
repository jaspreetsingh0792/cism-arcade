import test from 'node:test';
import assert from 'node:assert/strict';
import { queue, digest } from '../scripts/factory/check.mjs';
import { samplePick, build } from '../scripts/build-pages.mjs';
import plan from '../scripts/factory/topics.json' with {type:'json'};

test('pilot accounts for the original seven overlaps and 27 expansions',()=>{
  const counts = new Map(plan.map(t=>[t.url,t.before]));
  const jobs = queue(plan,counts);
  assert.equal(jobs.filter(j=>j.action==='draft').length,27);
  assert.equal(jobs.filter(j=>j.action==='review overlap').length,7);
  assert.throws(()=>queue([...plan,plan[0]], counts));
  assert.throws(()=>queue(plan,new Map()));
});
test('drift stops automatic expansion and completed work is not requested again',()=>{
  const t = plan.find(t=>t.group==='D');
  for(const [n,action] of [[4,'reconcile'],[8,'review coverage']])
    assert.equal(queue([t],new Map([[t.url,n]]))[0].action,action);
  assert.equal(digest(['b','a']),digest(['a','b']));
  assert.notEqual(digest(['a']),digest(['a','a']));
});
test('private drafts never rotate into a two-question public sample',()=>{
  const rows = ['fv2-new','old-a','fv2-another','old-b'].map(id=>({id}));
  assert.deepEqual(samplePick(rows).map(q=>q.id),['old-a','old-b']);
});
test('all pilot pages retain educational notes and accurate sample counts',()=>{
  const files = build();
  for(const t of plan) {
    const html = files.get(t.url.slice(1));
    assert.ok(html?.includes(t.note),t.url);
    const shown = (html.match(/<article class="q"/g)||[]).length;
    assert.ok(shown>=2 && shown<=3);
    const count = Number(html.match(/class="lede">(\d+) original/)[1]);
    if (count>shown) assert.ok(html.includes('Here are '+shown+' to try') && html.includes('the other '+(count-shown)+' are'),t.url);
    assert.doesNotMatch(html,/id="fv2-/);
  }
});
