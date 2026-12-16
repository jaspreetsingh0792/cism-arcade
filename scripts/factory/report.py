"""Private operator dashboard. Only public topic names and counts are rendered."""
from html import escape
from datetime import datetime
import json
from worker import topics, root, tasks, cache

def publish(status):
    stamp=datetime.now().astimezone().isoformat(timespec='seconds')
    with (root/'history.jsonl').open('a') as log:
        log.write(json.dumps({'at':stamp,'state':status})+'\n')
    overlap=cache(next(tasks()))
    decisions={}
    if overlap.exists():
        for row in json.loads(overlap.read_text())['items']:
            if isinstance(row,dict) and row.get('decision') in ('review','retain','differentiate'):
                decisions[row.get('url')]=row['decision']
    html="""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>SecurityCertPrep · Factory v2</title>
<style>body{max-width:980px;margin:4vw auto;padding:12px;color:#142c40;font:16px/1.5 system-ui}
small,h2{color:#106662}table{width:100%;border-collapse:collapse;font-size:14px}
td,th{text-align:left;padding:9px;border-bottom:1px solid #ccd9dc}th{background:#e8f4f2}
tr{break-inside:avoid}h1{margin:8px 0}strong{color:#864016}</style>
<small>SECURITYCERTPREP / SOFTWARE FACTORY V2</small><h1>Topic quality review</h1>"""
    html+=f'<strong>{escape(status)}</strong> · {stamp}<p>Local pilot only. No publishing. The private answer keys still need independent review.</p>'
    for group,label in [('C','Overlapping topics'),('D','Practice coverage')]:
        html+=f'<h2>{label}</h2><table><tr><th>Exam</th><th>Topic</th><th>Before</th><th>Target</th><th>Review</th></tr>'
        for t in topics:
            if t['group']!=group:continue
            action=decisions.get(t['url'],'check answers' if group=='D' else 'pending')
            cells=[t['exam'].upper(),t['topic'],t['before'],8 if group=='D' else t['before'],action]
            html+='<tr>'+''.join('<td>'+escape(str(c))+'</td>' for c in cells)+'</tr>'
        html+='</table>'
    (root/'dashboard.html').write_text(html,encoding='utf8')
