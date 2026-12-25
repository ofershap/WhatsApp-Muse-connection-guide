"""Offline synthetic event processor. No network clients or external outputs."""
import argparse
import json
import os
import sqlite3
from pathlib import Path


def classify(event):
    if not isinstance(event.get('id'), str) or not event['id'].startswith('dummy-'):
        raise ValueError('event IDs must start with dummy-')
    if event.get('kind') == 'message' and isinstance(event.get('text'), str):
        text = event['text'].casefold()
        return 'dummy_spam' if any(word in text for word in ('claim a prize', 'urgent giveaway')) else 'dummy_message'
    if event.get('kind') == 'transaction' and type(event.get('amount_demo_credits')) is int:
        return 'dummy_transaction_alert' if event['amount_demo_credits'] >= 100 else 'dummy_transaction'
    raise ValueError('unsupported synthetic event')


def run(source, database, failpoint=None):
    events = json.loads(source.read_text(encoding='utf-8'))
    classified = [(event['id'], classify(event)) for event in events]
    with sqlite3.connect(database) as db:
        db.execute('CREATE TABLE IF NOT EXISTS results (id TEXT PRIMARY KEY, result TEXT NOT NULL)')
        db.execute('BEGIN IMMEDIATE')
        db.executemany('INSERT INTO results VALUES (?, ?) ON CONFLICT(id) DO NOTHING', classified)
        if failpoint == 'before-commit':
            os._exit(75)
        db.commit()
        if failpoint == 'after-commit':
            os._exit(75)
        rows = db.execute('SELECT id, result FROM results ORDER BY id').fetchall()
    return [{'id': key, 'result': value} for key, value in rows]


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--events', type=Path, default=Path(__file__).with_name('dummy-events.json'))
    parser.add_argument('--database', type=Path, default=Path('demo.sqlite'))
    parser.add_argument('--simulate-crash', choices=['before-commit', 'after-commit'], help='Test only; exits with status 75')
    args = parser.parse_args()
    print(json.dumps(run(args.events, args.database, args.simulate_crash), indent=2))
