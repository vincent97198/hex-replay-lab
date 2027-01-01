# Security and privacy

This project is designed for local analysis of finished matches. It needs no player account, access token, remote recognition service, tracking script, or game-client process. The browser can remember the selected language. The app does not save a board automatically. Copy a board code if you want to keep it.

## Handling a report

Use the repository’s private vulnerability reporting channel when the maintainer enables it. Until a private channel is available, ask the maintainer for one without posting sensitive details. Do not attach credentials, personal screenshots, usernames, absolute paths or private match history. Include the build version, browser, language, expected behavior and a minimal synthetic example.

## Before sharing a build

- Review the staged files and their history. Exclude logs, captured boards, credentials, local settings, bundled third-party checkouts and unreleased game assets.
- Treat every imported board, image and translation as data. Only a validated preview may replace a board. Restrict images and text to the declared formats and bounds. Keep the original board intact on failure.
- Ensure runtime resources load locally. Browser workers must run only the code that shipped with the build. Keep text, JSON, search terms and translations out of executable contexts.
- Review changes to input validation, clipboard access, persistence, network requests, dependencies, worker lifecycle and memory limits. A change to these surfaces needs negative tests and an updated privacy description.
- For local development, bind any server to loopback. Do not expose the workspace, raw match data or administrative endpoints to the internet.

See [release checks](docs/RELEASE.md) and [agent instructions](AGENTS.md).
