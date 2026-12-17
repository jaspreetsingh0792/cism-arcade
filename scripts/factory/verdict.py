"""Subscription review gate. Keep identical in the public relay and private coordinator."""
import re

BOT = (199175422, 'chatgpt-codex-connector[bot]', 'Bot')


def decision(get, repo, name, sha):
    if not re.fullmatch('[a-f0-9]{40}', sha):
        return 'hold'
    prs = get(f'pulls?state=open&base=main&head={repo.split("/")[0]}:{name}&per_page=2')
    if len(prs) != 1:
        return 'hold'
    pr = prs[0]
    if (pr['draft'] or pr['head']['sha'] != sha or pr['head']['ref'] != name
            or pr['head']['repo']['full_name'] != repo or pr['base']['ref'] != 'main'):
        return 'hold'
    prefix = 'pulls/'+str(pr['number'])
    reviews = get(prefix+'/reviews?per_page=100')
    if len(reviews) >= 100:
        return 'hold'
    votes = []
    for r in reviews:
        if r['commit_id'] != sha:
            continue
        if r['state'] == 'CHANGES_REQUESTED':
            return 'hold'
        if tuple(r['user'].get(k) for k in ('id','login','type')) != BOT:
            continue
        body = r.get('body') or ''
        verdict = re.fullmatch(r'FACTORY-V4 (MINOR|MAJOR) '+sha, body.strip())
        if not verdict or r['state'] not in ('APPROVED','COMMENTED'):
            return 'hold'
        votes.append(verdict[1].lower())
    if len(votes) != 1:
        return 'hold'
    comments = get(prefix+'/comments?per_page=100')
    if len(comments) >= 100 or any(c['commit_id']==sha for c in comments):
        return 'hold'
    return votes[0]
