import datetime as dt
import unittest
from unittest.mock import patch
import relay


class Relay(unittest.TestCase):
    @patch('relay.dispatch')
    @patch('relay.api')
    def test_receipt(self,api,dispatch):
        now=dt.datetime(2026,12,23)
        key='1'*24
        state=dict(week='2026-W52',request=dict(id=key,phase='banks',base='abc'))
        api.side_effect=[dict(workflow_runs=[]),dict(commit=dict(sha='abc')),
                         dict(workflow_runs=[dict(display_title='Factory '+key)])]
        relay.relay(state,now)
        relay.relay(state,now)
        relay.relay(state,now+dt.timedelta(days=7))
        relay.relay(dict(state,blocked=True),now)
        dispatch.assert_called_once_with('deploy','main','-f','release_id='+key)

    @patch('relay.dispatch')
    @patch('relay.api')
    def test_stale(self,api,dispatch):
        api.side_effect=[dict(workflow_runs=[]),dict(commit=dict(sha='changed'))]
        with self.assertRaises(RuntimeError):
            relay.relay(dict(week='2026-W52',request=dict(id='a'*24,phase='banks',base='abc')),dt.datetime(2026,12,23))
        dispatch.assert_not_called()

    def test_scope(self):
        file=dict(status='modified',filename='scripts/factory/topics.json',patch='+note')
        self.assertTrue(relay.scoped([file]))
        for delta in [dict(patch='+payments'),dict(filename='scripts/seo-content/sitemap-batches.mjs'),dict(status='removed')]:
            self.assertFalse(relay.scoped([dict(file,**delta)]))

    @patch('relay.dispatch')
    @patch('relay.api')
    def test_daily_work_after_approval(self,api,dispatch):
        now=dt.datetime(2026,12,23)
        state=dict(week='2026-W52',issue=42,done=True,daily_task=9,task_day='2026-12-23')
        issue=dict(state='open',user=dict(login='claude[bot]'),comments=0,labels=[dict(name='growth')],
                   title='Improve CISM notes',created_at='2026-12-22')
        api.side_effect=[[],issue,dict(workflow_runs=[dict(created_at='2026-12-22')]),
                         [],issue,dict(workflow_runs=[dict(created_at='2026-12-23')])]
        relay.relay(state,now)
        relay.relay(state,now)
        dispatch.assert_called_once_with('agent-factory','main','-f','issue=9')

    @patch('relay.dispatch')
    @patch('relay.verdict.clean', return_value=False)
    @patch('relay.api')
    def test_already_merged_requires_current_review(self,api,clean,dispatch):
        head = 'a'*40
        state = dict(week='2026-W52',task=9,v4=True,items=[[relay.SITE,'agent/factory-9',head]],
                     request=dict(id='b'*24,phase='public',head=head,base='base'))
        api.side_effect=[dict(workflow_runs=[]),dict(commit=dict(sha=head))]
        with self.assertRaises(RuntimeError):
            relay.relay(state,dt.datetime(2026,12,23))
        clean.assert_called_once_with(relay.api,relay.SITE,'agent/factory-9',head,merged=True)
        dispatch.assert_not_called()

    @patch('relay.check')
    @patch('relay.api')
    def test_existing_pull_needs_no_creation_checks(self,api,check):
        state=dict(week='2026-W52',daily_task=84,task_day='2026-12-23')
        api.side_effect=[[dict(ref='refs/heads/agent/factory-84')],[dict(number=121)]]
        relay.relay(state,dt.datetime(2026,12,23))
        check.assert_not_called()
        self.assertEqual(api.call_count,2)

    @patch('relay.check',side_effect=RuntimeError('out of scope'))
    @patch('relay.api')
    def test_new_pull_still_requires_scope_check(self,api,check):
        state=dict(week='2026-W52',daily_task=84,task_day='2026-12-23')
        api.side_effect=[[dict(ref='refs/heads/agent/factory-84')],[]]
        with self.assertRaises(RuntimeError):
            relay.relay(state,dt.datetime(2026,12,23))
        check.assert_called_once_with('agent/factory-84','main')
        self.assertEqual(api.call_count,2)
