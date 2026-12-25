# WhatsApp Workflow Demo with Synthetic Data

Want to test message rules and retries without linking a phone? This offline Python demo turns a small set of made-up events into local results. It does not connect to WhatsApp or any other service.

## Run locally

Use Python 3.10 or newer. No dependencies, network connection, or credentials are needed. Run from the repository directory:

```sh
python3 demo.py
python3 -m unittest -v
```

The demo reads `dummy-events.json`, writes results to `demo.sqlite`, and prints a JSON view. All inputs are fictional. Demo credits have no currency value.

| Example input | Local result |
| --- | --- |
| A made-up message containing `claim a prize` | `dummy_spam` |
| A made-up transaction of 150 demo credits | `dummy_transaction_alert` |
| The same fake event ID appears twice | One stored result |

## Try an interrupted run

```sh
python3 demo.py --database replay.sqlite --simulate-crash before-commit
python3 demo.py --database replay.sqlite
```

The first command deliberately exits with status 75. The second command replays the same input. Use `after-commit` to test failure after the records have reached the local database. A unique event ID and a single SQLite transaction keep the local result set free of duplicates in both cases. This is not an exactly-once guarantee for external systems.

## What it does not do

- No messaging account, phone number, session, or login.
- No real WhatsApp, SMS, banking or card data. Do not add any to the fixture or database.
- No sending, forwarding, email, group notifications, background service, or network call.
- No production spam detection. The rules are intentionally simple and only show how to test a workflow with fake events.
