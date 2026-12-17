import json
import unittest
import verdict


class Gate(unittest.TestCase):
    def setUp(self):
        self.sha = 'a'*40
        self.pr = dict(number=1,draft=False,head=dict(sha=self.sha,ref='branch',repo=dict(full_name='a/b')),base=dict(ref='main'))
        self.status = dict(commit_sha=self.sha,status='completed',has_any_findings=False,has_unresolved_findings=False)
        self.bot = dict(zip(('id','login','type'),verdict.BOT))

    def result(self, change=None, comments=None, reviews=None, merged=False, app=verdict.APP, user=None):
        data = dict(code_review=dict(self.status,**(change or {})),security_review=dict(status=None))
        body = '<!-- codex-pull-request-review-summary -->\n<!-- codex-review-state:v1 '+json.dumps(data)+' -->'
        row = dict(user=user or self.bot,performed_via_github_app=dict(id=app),body=body)
        api = iter([[self.pr], [row] if comments is None else comments, reviews or []])
        return verdict.clean(lambda _:next(api),'a/b','branch',self.sha,merged)

    def test_explicit_decision_and_recovery(self):
        self.assertTrue(self.result())
        self.assertFalse(self.result(merged=True))
        self.pr['merged_at']='today'
        self.assertTrue(self.result(merged=True))
        self.assertFalse(self.result())

    def test_fail_closed(self):
        for change in (dict(status='running'),dict(status='failed'),dict(commit_sha='old'),
                       dict(has_any_findings=True),dict(has_any_findings=None),dict(has_unresolved_findings=True)):
            self.assertFalse(self.result(change))
        self.assertFalse(self.result(comments=[]))
        self.assertFalse(self.result(app=0))
        self.assertFalse(self.result(user=dict(self.bot,id=1)))
        self.assertFalse(self.result(user=dict(self.bot,login='github-actions[bot]')))
        self.assertFalse(self.result(reviews=[dict(state='CHANGES_REQUESTED')]))
        self.pr['head']['repo']['full_name']='fork/b'
        self.assertFalse(self.result())
