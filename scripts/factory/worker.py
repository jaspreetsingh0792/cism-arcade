"""Tool-free Claude bridge. Only the public topic plan is used for prompts."""
import concurrent.futures
import hashlib
import json
import pathlib
import re
import subprocess

HERE = pathlib.Path(__file__).resolve().parent
topics = json.loads((HERE/'topics.json').read_text())
root = pathlib.Path.home()/'Library'/'Application Support'/'SecurityCertPrep'/'factory-v2'

def tasks():
    c=[{k:v for k,v in x.items() if k!='note'} for x in topics if x['group']=='C']
    yield 'overlap',"""Review these topic pairs using their public labels. Return JSON array of objects {url,decision,reason} in order. decision differentiate, retain or review. Give concrete distinct learning objectives and editorial advice for each pair in 2 sentences. No invented performance data. """+json.dumps(c)
    for t in topics:
        if t['group']!='D':continue
        yield t['url'].strip('/').replace('/','-')[:-5],f"""Create {8-t['before']} original multiple choice questions for {t['exam'].upper()} domain {t['domain']}, topic {t['topic']}. Return only a JSON array, each object EXACT keys stem, options (4 distinct plausible similar length strings), answer (integer 0 to 3 varied), explanation (>=70 chars why correct), rationales (4 short explanations of choices in order, null for correct), trap (tempting mistake), hook (memory aid). English, concise varied realistic scenarios, one defensible answer, distinct concepts, no question numbers or letter prefixes. Fit exam level, managerial for CISM/CGEIT/ISSMP. Defensive and conceptual only: no offensive procedures, evasion techniques or tooling. No dumps or copyrighted questions. Each hook and trap at least 12 chars. No other text."""

def cache(item):
    name, prompt = item
    if not re.fullmatch('[a-z0-9-]{1,140}', name):
        raise ValueError('Unsafe job name')
    key = hashlib.sha256(prompt.encode()).hexdigest()[:16]
    return root / (name+'-'+key+'.json')


def run(item):
    name, prompt = item
    dest = cache(item)
    if dest.exists() or (root/'STOP').exists():
        return
    try:
        result = subprocess.run(
            ['claude','-p','--tools','','--disable-slash-commands','--no-session-persistence',
             '--max-budget-usd','0.80','--output-format','json'],
            cwd=root, input=prompt, text=True, capture_output=True, timeout=240, check=True)
        envelope = json.loads(result.stdout)
        if envelope.get('is_error'):
            raise ValueError('Claude error')
        answer = envelope['result'].strip().removeprefix('```json').removeprefix('```').removesuffix('```')
        data = json.loads(answer.strip())
        if not isinstance(data,list):
            raise ValueError('Expected list')
        temp = dest.with_suffix('.tmp')
        temp.write_text(json.dumps(dict(items=data,cost=envelope.get('total_cost_usd')),ensure_ascii=False))
        temp.replace(dest)
        print(name,len(data),flush=True)
    except (OSError,ValueError,TypeError,KeyError,subprocess.SubprocessError) as error:
        print(name,'blocked',type(error).__name__,flush=True)
