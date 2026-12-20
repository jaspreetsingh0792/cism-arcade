"""Public side of the weekly release. Never execute files from the private repository."""
import base64
import datetime as dt
import json
import os
import re
import subprocess
import sys
import verdict

SITE = 'jaspreetsingh0792/cism-arcade'
BANK = SITE + '-banks'


def require(ok):
    if not ok:
        raise RuntimeError('Weekly relay validation failed')


def call(*args, token=None):
    env = os.environ.copy()
    if token:
        env['GH_TOKEN'] = token
    result = subprocess.run(['gh',*args],capture_output=True,env=env,text=True,timeout=60)
    require(result.returncode == 0)
    return result.stdout.strip()


def api(path, *args):
    return json.loads(call('api','repos/'+SITE+'/'+path,*args))


def runs(workflow, query):
    return api('actions/workflows/'+workflow+'.yml/runs?per_page=50&'+query)['workflow_runs']


def dispatch(workflow, branch, *args):
    call('workflow','run',workflow+'.yml','-R',SITE,'--ref',branch,*args)


def scoped(files):
    return bool(files) and all(f['status']=='modified' and f['filename'] in
        ('scripts/factory/topics.json','scripts/seo-content/cism.mjs') and f.get('patch')
        and not re.search(r'(?im)^[+-].*(payment|checkout|sitemap|stripe|pricing|billing|batch 2)',f['patch'])
        for f in files)


def check(name, base, expected=None):
    sha=api('git/ref/heads/'+name)['object']['sha']
    require(not expected or sha==expected)
    diff=api('compare/'+base+'...'+sha)
    require(diff['ahead_by'] and scoped(diff['files']))
    for wf in ('test','site-checks'):
        relevant=[r for r in runs(wf,'head_sha='+sha) if r['event'] in ('pull_request','workflow_dispatch')]
        if expected:
            require(relevant and all(r['conclusion']=='success' for r in relevant))
        elif not relevant:
            dispatch(wf,name)


def relay(s,now):
    if s.get('week')!=now.strftime('%G-W%V') or s.get('blocked'):
        return
    req=s.get('request')
    today=now.date().isoformat()
    task=s.get('task') if req else s.get('daily_task')
    require(task is None or type(task) is int)
    name='agent/factory-'+str(task)
    if req and s.get('done'):
        return
    if not req:
        if not task or s.get('task_day')!=today:
            return
        branches=api('git/matching-refs/heads/'+name)
        if any(b['ref']=='refs/heads/'+name for b in branches):
            if not api('pulls?state=all&base=main&head='+SITE.split('/')[0]+':'+name+'&per_page=1'):
                check(name,'main')
                api('pulls','-X','POST','-f','base=main','-f','head='+name,
                    '-f','title=Review site content for #'+str(task),'-f','body=Closes #'+str(task))
            return
        issue=api('issues/'+str(task))
        cutoff=(now-dt.timedelta(days=7)).date().isoformat()
        if (issue['state']=='open' and issue['user']['login']=='claude[bot]' and not issue['comments']
                and issue['created_at'][:10]>=cutoff and 'growth' in {x['name'] for x in issue['labels']}
                and not re.search('payment|checkout|pass|sitemap|pricing|billing|batch 2',issue['title'],re.I)
                and not any(r['created_at'][:10]>=today for r in runs('agent-factory','event=workflow_dispatch'))):
            dispatch('agent-factory','main','-f','issue='+str(task))
        return
    key=req['id']
    require(re.fullmatch('[a-f0-9]{24}',key) and req['phase'] in ('public','banks'))
    if any(r['display_title']=='Factory '+key for r in runs('deploy','event=workflow_dispatch')):
        return
    current=api('branches/main')['commit']['sha']
    base=req['base']
    if req['phase']=='public':
        head=req['head']
        require(task and re.fullmatch('[a-f0-9]{40}',head))
        require(s.get('v4') and [SITE,name,head] in s.get('items',[]))
        require(verdict.clean(api,SITE,name,head,merged=current!=base))
        if current==base:
            check(name,base,head)
            current=api('merges','-X','POST','-f','base=main','-f','head='+head)['sha']
        require(current==head or [p['sha'] for p in api('commits/'+current)['parents']]==[base,head])
    else:
        require(current==base)
    dispatch('deploy','main','-f','release_id='+key)


if __name__=='__main__':
    token=os.environ.pop('BANK_READER')
    require(token)
    raw=call('api','repos/'+BANK+'/contents/weekly.json?ref=factory-state','--jq','.content',token=token)
    state=json.loads(base64.b64decode(raw))
    if '--probe' in sys.argv:
        require(state['week'] and api('branches/main')['commit']['sha'] and runs('deploy','branch=main'))
        print('Read-only handoff and deployment history verified')
    else:
        relay(state,dt.datetime.now(dt.timezone.utc))
