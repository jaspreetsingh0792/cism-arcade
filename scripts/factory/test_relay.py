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
