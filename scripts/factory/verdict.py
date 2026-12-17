"""Read the Codex GitHub app's explicit, commit-specific review result. Fail closed."""
import json
import re

BOT = (199175422, 'chatgpt-codex-connector[bot]', 'Bot')
APP = 1144995


def clean(get, repo, name, sha, merged=False):
    if not re.fullmatch('[a-f0-9]{40}', sha):
        return False
    state = 'closed' if merged else 'open'
    prs = get(f'pulls?state={state}&base=main&head={repo.split("/")[0]}:{name}&per_page=100')
    matches = [p for p in prs if p['head']['sha'] == sha and p['head']['ref'] == name
               and p['head']['repo'] and p['head']['repo']['full_name'] == repo
               and p['base']['ref'] == 'main' and bool(p.get('merged_at')) == merged and not p['draft']]
    if len(matches) != 1 or len(prs) >= 100:
        return False
    number = matches[0]['number']
    comments = get(f'issues/{number}/comments?per_page=100')
    summaries = [c['body'] for c in comments
                 if tuple(c['user'].get(k) for k in ('id','login','type')) == BOT
                 and (c.get('performed_via_github_app') or {}).get('id') == APP
                 and c['body'].startswith('<!-- codex-pull-request-review-summary -->')]
    if len(comments) >= 100 or len(summaries) != 1:
        return False
    try:
        line = summaries[0].splitlines()[1]
        match = re.fullmatch(r'<!-- codex-review-state:v1 (.+) -->',line)
        if not match:
            return False
        state = json.loads(match[1])
        code, security = state['code_review'], state['security_review']
        for result in [code,security] if security['status'] is not None else [code]:
            if (result['commit_sha'] != sha or result['status'] != 'completed'
                    or result['has_any_findings'] is not False or result['has_unresolved_findings'] is not False):
                return False
    except (ValueError,TypeError,KeyError,IndexError):
        return False
    reviews = get(f'pulls/{number}/reviews?per_page=100')
    return len(reviews) < 100 and not any(r['state']=='CHANGES_REQUESTED' for r in reviews)
