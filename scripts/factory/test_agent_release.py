import unittest
from unittest.mock import patch
import agent_release as release

SHA = 'a' * 40


def pull(**over):
    return {'number': 7, 'state': 'open', 'draft': False, 'base': {'ref': 'main'}, 'user': {'login': 'claude[bot]'}, 'labels': [],
            'head': {'ref': 'agent/ui-2026-12-25-1', 'sha': SHA, 'repo': {'full_name': release.SITE}}, **over}


def file(name='css/app.css', patch='+.a { gap: 8px; }', **over):
    return {'filename': name, 'status': 'modified', 'patch': patch, 'changes': 2, **over}


class AgentRelease(unittest.TestCase):
    def test_only_our_agents_own_branches(self):
        self.assertEqual(release.kind_of(pull()), 'ui')
        for over in ({'draft': True}, {'user': {'login': 'someone'}}, {'labels': [{'name': 'needs-owner'}]},
                     {'head': {'ref': 'agent/ui-1', 'sha': SHA, 'repo': {'full_name': 'someone/cism-arcade'}}},
                     {'head': {'ref': 'agent/community-2026-W52', 'sha': SHA, 'repo': {'full_name': release.SITE}}}):
            self.assertIsNone(release.kind_of(pull(**over)))

    def test_scope(self):
        self.assertEqual(release.out_of_scope('ui', [file()]), '')
        self.assertEqual(release.out_of_scope('factory', [file('scripts/seo-content/topic-guides.mjs', "+title: 'Phases'")]), '')
        self.assertEqual(release.out_of_scope('factory', [file('docs/experiments.md', '+- **Result:** unclear')]), '')
        self.assertNotEqual(release.out_of_scope('ui', [file('docs/experiments.md', '+- **Result:** unclear')]), '')
        for kind, bad in (('ui', file('js/app.js')), ('ui', file('privacy.html')), ('ui', file('.github/workflows/deploy.yml')),
                          ('ui', file(patch='-<p>Price: 27</p>')), ('ui', file(patch='+a { background: url(//x) }')),
                          ('factory', file('scripts/build-pages.mjs')), ('factory', file('scripts/seo-content/x.mjs', "+import fs from 'node:fs'")),
                          ('ui', file(status='removed')), ('ui', file(changes=900)), ('ui', file(patch=None))):
            self.assertTrue(release.out_of_scope(kind, [bad]), bad)
        self.assertTrue(release.out_of_scope('ui', []))

    @patch('agent_release.api')
    def test_checks_need_real_success(self, api):
        done = lambda c: {'workflow_runs': [{'status': 'completed', 'conclusion': c}]}
        for first, second, want in (('success', 'success', 'pass'), ('success', 'failure', 'fail'), ('success', 'action_required', 'wait')):
            api.side_effect = [done(first), done(second)]
            self.assertEqual(release.checks(SHA), want)

    @patch('agent_release.gh')
    @patch('agent_release.verify', return_value=('ui', 'pass'))
    @patch('agent_release.api')
    def test_finish(self, api, verify, gh):
        api.return_value = pull()
        release.finish(7, SHA, 'APPROVE\nLooks right.')
        self.assertIn(('pr', 'merge', '7', '-R', release.SITE, '--merge', '--match-head-commit', SHA), [c.args for c in gh.call_args_list])
        for verdict in ('', 'HOLD\nWrong.', 'I would APPROVE', 'APPROVED'):
            gh.reset_mock()
            api.return_value = []
            self.assertTrue(release.finish(7, SHA, verdict))
            self.assertNotIn('merge', [c.args[1] for c in gh.call_args_list])
        api.return_value = [{'body': release.HELD, 'user': {'login': 'github-actions[bot]'}}] * 2
        self.assertFalse(release.finish(7, SHA, 'HOLD\nStill wrong.'))
        self.assertIn('close', [c.args[1] for c in gh.call_args_list])
        api.return_value = pull()
        gh.reset_mock()
        with self.assertRaises(RuntimeError):
            release.finish(7, 'b' * 40, 'APPROVE')
        gh.assert_not_called()
