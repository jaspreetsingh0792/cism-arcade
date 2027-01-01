"""Release small agent pull requests without the owner. Deterministic part: scope, checks, exact commit.

pick              choose one pull request and write number, head and kind to $GITHUB_OUTPUT
finish N SHA      read the reviewer's verdict from $VERDICT, then merge and deploy, or send it back to its agent.
                  After MAX_HOLDS rejections the pull request is closed
"""
import json
import os
import re
import subprocess
import sys

SITE = 'jaspreetsingh0792/cism-arcade'
HOLD = 'needs-owner'
KINDS = {
    'ui': (r'agent/ui-[\d-]+', r'css/[\w-]+\.css|js/views\.js|test/[\w-]+\.test\.js'),
    'factory': (r'agent/factory-\d+', r'scripts/seo-content/[\w-]+\.mjs|scripts/factory/topics\.json|docs/experiments\.md|test/[\w-]+\.test\.js'),
}
# Money, accounts, data and code that can reach outside the page stay with the owner.
BLOCKED = re.compile(r'payment|checkout|stripe|billing|pricing|€|\bprice|password|secret|token|supabase|sitemap|noindex|canonical'
                     r'|\bimport\b|\brequire\(|\beval\b|\bfetch\(|\bprocess\.|child_process|innerHTML|<script|javascript:|https?:|@import|url\(', re.I)
MAX_LINES = 250
MAX_HOLDS = 3
HELD = 'Not released automatically: the reviewer did not approve it.'


def gh(*args):
    done = subprocess.run(['gh', *args], capture_output=True, text=True, timeout=60)
    if done.returncode:
        raise RuntimeError('gh ' + ' '.join(args[:3]) + ' failed: ' + done.stderr.strip()[:200])
    return done.stdout.strip()


def api(path):
    return json.loads(gh('api', f'repos/{SITE}/{path}'))


def kind_of(pr):
    if pr['draft'] or pr['base']['ref'] != 'main' or pr['user']['login'] != 'claude[bot]':
        return None
    if not pr['head']['repo'] or pr['head']['repo']['full_name'] != SITE or HOLD in {x['name'] for x in pr['labels']}:
        return None
    return next((k for k, (branch, _) in KINDS.items() if re.fullmatch(branch, pr['head']['ref'])), None)


def out_of_scope(kind, files):
    """'' when the change may be released automatically, otherwise the reason it may not."""
    if not files or len(files) >= 100:
        return 'the number of files'
    for f in files:
        if f['status'] not in ('modified', 'added') or not f.get('patch') or not re.fullmatch(KINDS[kind][1], f['filename']):
            return f['filename']
        if any(BLOCKED.search(line) for line in f['patch'].splitlines() if line[:1] in '+-'):
            return f"protected wording or code in {f['filename']}"
    if sum(f['changes'] for f in files) > MAX_LINES:
        return f'more than {MAX_LINES} changed lines'
    return ''


def checks(sha):
    """'pass', 'fail' or 'wait' for this exact commit."""
    result = 'pass'
    for workflow in ('test', 'site-checks'):
        runs = [r for r in api(f'actions/workflows/{workflow}.yml/runs?head_sha={sha}&per_page=30')['workflow_runs']
                if r['conclusion'] != 'action_required']
        if any(r['status'] == 'completed' and r['conclusion'] != 'success' for r in runs):
            return 'fail'
        if not runs or any(r['status'] != 'completed' for r in runs):
            result = 'wait'
    return result


def hand_over(number, reason):
    gh('label', 'create', HOLD, '-R', SITE, '--force', '--color', 'D93F0B', '--description', 'The automatic release left this to the owner')
    gh('pr', 'edit', str(number), '-R', SITE, '--add-label', HOLD)
    gh('pr', 'comment', str(number), '-R', SITE, '--body', 'Not released automatically: ' + reason.replace('@', '')[:1500])


def verify(pr):
    """(kind, state) where state is 'pass', 'wait' or a reason to hand over."""
    kind = kind_of(pr)
    if not kind:
        return None, 'wait'
    reason = out_of_scope(kind, api(f"pulls/{pr['number']}/files?per_page=100"))
    if reason:
        return kind, f'outside the automatic scope ({reason}).'
    state = checks(pr['head']['sha'])
    return kind, 'a check failed.' if state == 'fail' else state


def pick():
    for pr in api('pulls?state=open&base=main&sort=created&direction=asc&per_page=100'):
        kind, state = verify(pr)
        if not kind or state == 'wait':
            continue
        if state != 'pass':
            hand_over(pr['number'], state)
            continue
        return {'number': pr['number'], 'head': pr['head']['sha'], 'kind': kind}
    return None


def send_back(number, notes):
    """Post the reviewer's notes. True when the agent should try again; the last rejection closes the pull request."""
    before = sum(c['body'].startswith(HELD) and c['user']['login'] == 'github-actions[bot]'
                 for c in api(f'issues/{number}/comments?per_page=100'))
    gh('pr', 'comment', str(number), '-R', SITE, '--body', HELD + '\n\n' + notes.replace('@', '')[:1500])
    if before + 1 < MAX_HOLDS:
        return True
    gh('pr', 'close', str(number), '-R', SITE, '--comment', f'Dropped after {MAX_HOLDS} rejected reviews. The branch is kept.')
    return False


def finish(number, sha, verdict):
    lines = verdict.strip().splitlines()
    if not lines or lines[0].strip() != 'APPROVE':
        return send_back(number, '\n'.join(lines[1:]))
    pr = api(f'pulls/{number}')
    if pr['state'] != 'open' or pr['head']['sha'] != sha or verify(pr)[1] != 'pass':
        raise RuntimeError('The pull request changed after the review')
    gh('pr', 'merge', str(number), '-R', SITE, '--merge', '--match-head-commit', sha)
    gh('pr', 'comment', str(number), '-R', SITE, '--body', 'Released automatically after an independent review.\n\n' + '\n'.join(lines[1:]).replace('@', '')[:1500])
    # A merge made with the workflow token does not start the deploy by itself.
    gh('workflow', 'run', 'deploy.yml', '-R', SITE, '--ref', 'main')


if __name__ == '__main__':
    if sys.argv[1] == 'pick':
        found = pick()
        print(found or 'Nothing to release')
        with open(os.environ['GITHUB_OUTPUT'], 'a') as out:
            out.writelines(f'{k}={v}\n' for k, v in (found or {'number': ''}).items())
    else:
        again = finish(int(sys.argv[2]), sys.argv[3], os.environ['VERDICT'])
        with open(os.environ['GITHUB_OUTPUT'], 'a') as out:
            out.write(f"revise={'yes' if again else 'no'}\n")
