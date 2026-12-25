import json
import subprocess
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from demo import classify

SCRIPT = Path(__file__).with_name('demo.py')
EXPECTED = [
    {'id': 'dummy-001', 'result': 'dummy_spam'},
    {'id': 'dummy-002', 'result': 'dummy_message'},
    {'id': 'dummy-003', 'result': 'dummy_transaction_alert'},
    {'id': 'dummy-004', 'result': 'dummy_transaction'},
]


class DemoTest(unittest.TestCase):
    def invoke(self, path, *args, code=0):
        result = subprocess.run([sys.executable, str(SCRIPT), '--database', str(path), *args],
                                capture_output=True, text=True, timeout=10)
        self.assertEqual(result.returncode, code, result.stderr)
        return json.loads(result.stdout) if code == 0 else None

    def test_idempotency_and_rules(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'test.sqlite'
            self.assertEqual(self.invoke(path), EXPECTED)
            self.assertEqual(self.invoke(path), EXPECTED)

    def test_resume_after_crash(self):
        for phase in ('before-commit', 'after-commit'):
            with self.subTest(phase=phase), tempfile.TemporaryDirectory() as tmp:
                path = Path(tmp) / 'test.sqlite'
                self.invoke(path, '--simulate-crash', phase, code=75)
                self.assertEqual(self.invoke(path), EXPECTED)
                self.assertEqual(self.invoke(path), EXPECTED)

    def test_concurrent_replay(self):
        with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(max_workers=4) as pool:
            path = Path(tmp) / 'test.sqlite'
            self.assertEqual(list(pool.map(self.invoke, [path] * 4)), [EXPECTED] * 4)

    def test_rejects_unsupported_event(self):
        with self.assertRaises(ValueError):
            classify({'id': 'not-a-demo', 'kind': 'message', 'text': 'Example'})


if __name__ == '__main__':
    unittest.main()
