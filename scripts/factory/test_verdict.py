import unittest
import verdict


class Gate(unittest.TestCase):
    def setUp(self):
        self.sha = 'a'*40
        self.pr = dict(number=1,draft=False,head=dict(sha=self.sha,ref='branch',repo=dict(full_name='a/b')),base=dict(ref='main'))
        self.review = dict(user=dict(zip(('id','login','type'),verdict.BOT)),commit_id=self.sha,
                           state='COMMENTED',body='FACTORY-V4 MINOR '+self.sha)

    def vote(self, rows, comments=None):
        data = iter([[self.pr],rows,comments or []])
        return verdict.decision(lambda _:next(data),'a/b','branch',self.sha)

    def test_explicit_decision(self):
        self.assertEqual(self.vote([self.review]),'minor')
        self.assertEqual(self.vote([dict(self.review,body='FACTORY-V4 MAJOR '+self.sha)]),'major')

    def test_fail_closed(self):
        for change in (dict(state='DISMISSED'),dict(state='CHANGES_REQUESTED'),dict(commit_id='old'),
                       dict(body='👍'),dict(body='FACTORY-V4 MINOR '+'b'*40),dict(body='No findings'),
                       dict(body='> '+self.review['body']),dict(user=dict(self.review['user'],id=1)),
                       dict(user=dict(self.review['user'],login='github-actions[bot]'))):
            self.assertEqual(self.vote([dict(self.review,**change)]),'hold')
        self.assertEqual(self.vote([]),'hold')
        self.assertEqual(self.vote([self.review]*2),'hold')
        self.assertEqual(self.vote([self.review],[dict(commit_id=self.sha)]),'hold')
        self.pr['head']['repo']['full_name']='fork/b'
        self.assertEqual(self.vote([self.review]),'hold')
