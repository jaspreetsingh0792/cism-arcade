"""Private, local editor. Changes neither repository until --apply and successful checks."""
import argparse, concurrent.futures, fcntl, hashlib, json, os, shutil, subprocess, tempfile
from pathlib import Path
from worker import root, topics, tasks, run, cache
from report import publish

SITE = Path(__file__).resolve().parents[2]
BANK = SITE.parent/'cism-arcade-banks'
FIELDS = {'stem','options','answer','explanation','rationales','trap','hook'}

def require(ok, message):
    if not ok:
        raise ValueError(message)

def validate(q):
    require(set(q)==FIELDS, 'schema')
    a=q['answer']
    require(type(a)==int and 0<=a<4, 'key')
    opts=q['options']
    reasons=q['rationales']
    require(isinstance(opts,list) and isinstance(reasons,list) and len(opts)==len(reasons)==4, 'choices')
    texts=[q[k] for k in ('stem','hook','trap','explanation')]+opts+[v for i,v in enumerate(reasons) if i!=a]
    require(all(isinstance(x,str) and x.strip() and len(x)<2000 and '<script' not in x.lower() for x in texts), 'text')
    require(len({x.strip().casefold() for x in opts})==4, 'duplicate')
    require(reasons[a] is None, 'key rationale')


def replacement(job):
    return (job[0]+'-retry',job[1]+' Replace this batch entirely. Check that the zero-based answer always points to the one null rationale.')

def accepted(job, count, generate):
    for attempt in (job,replacement(job)):
        if not cache(attempt).exists() and generate:
            run(attempt)
        if not cache(attempt).exists():
            continue
        rows=json.loads(cache(attempt).read_text())['items']
        try:
            require(len(rows)==count,'batch size')
            for q in rows:
                validate(q)
            return rows
        except (ValueError,TypeError,KeyError):
            continue
    raise ValueError(job[0]+' needs review')

def balance(job, rows, generate):
    # Only the three pilot topics flagged by the private dashboard.
    quotas={'cc-security-awareness-and-operational-controls-for-endpoints-and-data':2,
            'ccsp-communication-with-stakeholders-and-managing-cloud-security-operations':1,
            'cgeit-succession-planning':1}
    if job[0] not in quotas:
        return
    alt=(job[0]+'-balanced',job[1]+' For this set use short correct options (roughly 30 characters) and more detailed plausible distractors (45-65 characters). Correct answers should never be longest. Check that the zero-based answer always points to the one null rationale.')
    if generate:
        run(alt)
    candidates=json.loads(cache(alt).read_text())['items']
    for q in candidates:
        validate(q)
    def ratio(q):
        return len(q['options'][q['answer']])/max(len(v) for i,v in enumerate(q['options']) if i!=q['answer'])
    for i in sorted(range(len(rows)),key=lambda i:ratio(rows[i]),reverse=True)[:quotas[job[0]]]:
        # Keep the option lengths closest to one another.
        best=min(candidates,key=lambda q:abs(1-ratio(q)))
        candidates.remove(best)
        rows[i]=best

def prepare(generate=False):
    jobs=list(tasks())
    require(len(jobs)==28 and len(topics)==34 and len({t['url'] for t in topics})==34,'pilot scope')
    require(all(cache(j).exists() for j in jobs),'incomplete queue')
    overlap=json.loads(cache(jobs[0]).read_text())['items']
    require({x['url'] for x in overlap}=={t['url'] for t in topics if t['group']=='C'} and len(overlap)==7,'review scope')
    results={}
    for t,job in zip([t for t in topics if t['group']=='D'], jobs[1:]):
        exam=t['exam']
        rel='data/questions.json' if exam=='cism' else f'data/exams/{exam}.json'
        require(exam.isalnum() and t['group']=='D','exam')
        if rel not in results:
            source=(BANK/rel).read_bytes()
            require(source==(SITE/rel).read_bytes(),'local copies differ')
            results[rel]=(source,json.loads(source))
        bank=results[rel][1]['questions']
        rows=accepted(job,8-t['before'],generate)
        require(len(rows)==8-t['before'],job[0]+' size')
        balance(job,rows,generate)
        prefix='fv2-'+hashlib.sha256(t['url'].encode()).hexdigest()[:12]+'-'
        additions=[]
        for i,q in enumerate(rows):
            additions.append(dict(id=prefix+str(i+1),domain=t['domain'],topic=t['topic'],tags=[t['topic']],style='Judgment',source='generated',**q))
        existing=[x for x in bank if x['topic']==t['topic']]
        if [x for x in existing if x['id'].startswith(prefix)]==additions:
            continue
        require(len(existing)==t['before'] and any(x['domain']==t['domain'] for x in existing),job[0]+' drift')
        bank.extend(additions)
    return results

def execute(*args,cwd=SITE):
    return subprocess.check_output(args,cwd=cwd,text=True).strip()

def pilot(args):
    require(not (root/'STOP').exists(),'local stop active')
    if args.generate:
        require(len(list(tasks()))==28,'limit')
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            list(pool.map(run,tasks()))
    changes=prepare(args.generate)
    changed={}
    with tempfile.TemporaryDirectory(dir=root) as tmp:
        stage=Path(tmp)/'site'
        # Tests need a real HEAD. The clone has no production remote or credentials.
        execute('git','clone','--quiet','--local','--no-checkout',str(SITE),str(stage))
        execute('git','read-tree','HEAD',cwd=stage)
        shutil.copytree(SITE,stage,dirs_exist_ok=True,ignore=shutil.ignore_patterns('.git','.seo-audit','node_modules','.banks','__pycache__'))
        for rel,(source,doc) in changes.items():
            raw=json.dumps(doc,ensure_ascii=False,indent=1).encode()
            if json.loads(source)==doc: continue
            require(json.dumps(json.loads(source),ensure_ascii=False,indent=1).encode()==source,'unexpected format '+rel)
            changed[rel]=raw
            (stage/rel).write_bytes(raw)
        for i,cmd in enumerate([['node','scripts/check-questions.mjs'],['npm','test'],['node','scripts/factory/check.mjs','--complete'],['node','scripts/factory/quality.mjs',str(BANK)]]):
            with (root/f'gate-{i}.log').open('w') as log:
                subprocess.run(cmd,cwd=stage,check=True,stdout=log,stderr=subprocess.STDOUT,timeout=240)
        print('Checks passed. Files with changes:',len(changed))
        if not args.apply or not changed: return
        require(not (root/'STOP').exists(),'local stop active')
        for repo,branch in [(SITE,'factory-v2'),(BANK,'factory-v2-topics')]:
            require(execute('git','branch','--show-current',cwd=repo)==branch,'wrong branch')
        for rel in changed:
            execute('git','check-ignore',rel)
            require(execute('git','status','--porcelain','--',rel,cwd=BANK)=='','bank edits')
            for repo in [BANK,SITE]:
                require((repo/rel).read_bytes()==changes[rel][0],'concurrent edit')
        for rel,raw in changed.items():
            for repo in [BANK,SITE]:
                dest=repo/rel
                with tempfile.NamedTemporaryFile(dir=dest.parent,delete=False) as f:
                    f.write(raw)
                os.replace(f.name,dest)
        print('Local review only. No commit or publication.')

if __name__=='__main__':
    os.umask(0o077)
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    parser=argparse.ArgumentParser()
    parser.add_argument('--generate',action='store_true')
    parser.add_argument('--apply',action='store_true')
    with (root/'lock').open('w') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        args=parser.parse_args()
        publish('Running')
        try:
            pilot(args)
        except Exception:
            publish('Blocked — inspect local gate logs')
            raise
        publish('Checks passed — owner review required' if args.apply else 'Dry run passed — no files written to repositories')
