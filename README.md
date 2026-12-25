# WhatsApp for Muse: Connection Guide

Want to talk to Meta Muse in WhatsApp without giving it access to your other chats? This guide walks through the supported connection, explains how to undo it, and gives you an offline harness for testing message rules before using any real data.

## Connect Muse in WhatsApp

1. Open WhatsApp on your phone. From **Chats**, look for Muse or **Try Muse** if it is available to you. If you already use Muse, follow the prompts to connect your existing agent rather than creating another one.
2. Review which Meta account and profiles will have access, then finish the setup in the app. If you are sent to the Muse app, continue there. Keep any setup link or one-time code private.
3. Open the Muse chat and send a harmless test message. Muse sees this conversation and what you choose to share with it, such as forwarded messages or files. It does not read your other chats or contacts by default.

See [WhatsApp's Muse setup instructions](https://faq.whatsapp.com/1135041965850388/?cms_platform=iphone&helpref=platform_switcher) for the exact path for your account. Availability varies. If you do not see the feature, do not substitute an unofficial client. If you need another service, review [Muse's official connector settings](https://www.meta.com/help/superintelligence/1687253048996149/) and grant only the permissions you need.

## Use WhatsApp Web as a linked device

This is a separate setup. Linking your own browser to WhatsApp does **not** grant Muse access to your other chats or install a connector.

1. Open [WhatsApp Web](https://web.whatsapp.com/) in a browser you control. On your phone, open **Linked devices** and choose **Link a device**. Confirm it is your device and scan the QR code. You can also use WhatsApp's [phone-number and one-time-code sign-in](https://faq.whatsapp.com/1324084875126592/?cms_platform=web) if offered.
2. Use a dedicated browser profile on a trusted device if you need to keep the session separate. Treat the profile as signed-in access to your chats. Do not share or export it, put it in a repo, or expose the browser to a remote agent. Closing the browser is not a substitute for signing out.
3. To revoke browser access, remove the device from **Linked devices** on your phone. See [WhatsApp's unlinking instructions](https://faq.whatsapp.com/834124628020911/?cms_platform=iphone&helpref=platform_switcher). If a session is lost, re-link through the official prompt rather than copying session data or bypassing a check.

This is an independent guide, not a Meta or WhatsApp product. Unofficial clients and unauthorized automation can lead to restrictions or suspension. A working browser sign-in is not permission to automate it. See the [WhatsApp Messaging Guidelines](https://www.whatsapp.com/legal/messaging-guidelines) and [WhatsApp's note on unofficial apps](https://faq.whatsapp.com/1217634902127718).

## Test rules offline first

The included Python harness reads fictional events and records the results in a local SQLite file. It does not connect to Muse or WhatsApp, read a live account, or send anything. Use Python 3.10 or later; no extra packages are needed.

```sh
python3 demo.py
python3 -m unittest -v
```

| Fictional input | Local result |
| --- | --- |
| A message containing `claim a prize` | `dummy_spam` |
| A transaction of 150 fictional credits | `dummy_transaction_alert` |
| An event ID repeated in the input | One stored result |

To test recovery after an interrupted run:

```sh
python3 demo.py --database replay.sqlite --simulate-crash before-commit
python3 demo.py --database replay.sqlite
```

The first command deliberately exits with status 75. You can also test `after-commit`. A unique event ID and a single SQLite transaction prevent duplicate local results in either case. This does not guarantee exactly-once delivery in any external system. Do not put real messages, contact details or financial data into the fixture.

For bug reports and patches, see [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md).

## Author

[![Made by ofershap](https://gitshow.dev/api/card/ofershap)](https://gitshow.dev/ofershap)

[Ofer Shapira's blog](https://ofershap.github.io/) · [GitHub](https://github.com/ofershap)

## License

[MIT](LICENSE) © [Ofer Shapira](https://github.com/ofershap)
