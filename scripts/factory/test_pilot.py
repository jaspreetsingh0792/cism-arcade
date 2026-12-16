import unittest
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
import pilot, worker

class FactoryTests(unittest.TestCase):
    def test_bad_key_is_stopped(self):
        item=dict(stem='sample',options=list('abcd'),answer=1,rationales=['x','y',None,'z'],
                  explanation='sample',trap='sample',hook='sample')
        with self.assertRaises(ValueError):
            pilot.validate(item)
        item['answer']=2
        pilot.validate(item)
        item['options'][0]='d'
        with self.assertRaises(ValueError):
            pilot.validate(item)

    def test_lockout_and_cache(self):
        with TemporaryDirectory() as tmp, patch.object(worker,'root',Path(tmp)), patch.object(worker.subprocess,'run') as cli:
            task=next(worker.tasks())
            stop=Path(tmp)/'STOP'
            stop.touch()
            worker.run(task)
            stop.unlink()
            worker.cache(task).touch()
            worker.run(task)
            cli.assert_not_called()
            self.assertNotEqual(worker.cache(task),worker.cache((task[0],'different')))
            with self.assertRaises(ValueError):
                worker.cache(('../unsafe','x'))

    def test_plan(self):
        jobs=list(worker.tasks())
        self.assertEqual(len(set(map(worker.cache,jobs))),28)
        self.assertEqual(sum(8-t['before'] for t in worker.topics if t['group']=='D'),148)
