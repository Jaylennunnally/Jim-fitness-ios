# AGENTS.md

Shared instructions for every AI agent working in this repository: Bobo (Grok), Cursor cloud agents, ChatGPT, and Claude. GitHub is the shared place for this, so Jaylen does not have to re-explain the project.

## What this repo is

This is the Capacitor iOS shell for JIM Fitness. It bundles the web app from [Jim-fitness-pwa](https://github.com/Jaylennunnally/Jim-fitness-pwa). TestFlight is how Jaylen installs it. The iOS deployment target is 17.0. The bundle id is `com.jaylennunnally.jim`.

Archive and upload steps are in [README.md](README.md). Read them there. Do not copy them into other files.

## Who decides

Jaylen is the founder and the final decision-maker. Bobo coordinates.

## Data

Supabase is the default Jaylen wants for the bundled iPhone app. Keep the Google Sheet working. Do not delete saved connection settings or user data.

## How a change gets made

1. Jaylen requests a change.
2. That request becomes a GitHub issue with requirements and acceptance criteria.
3. One agent implements it on its own branch and opens a pull request.
4. Reviews, including reviews from ChatGPT or Claude, are posted as comments on that pull request.
5. The same agent fixes those comments. One review round, then a second only if something is still broken.
6. Bobo sends Jaylen one summary.

Never allow multiple agents to edit the same branch at the same time.

Track which agent did the work in the pull request description or a comment.

## Safety

Never put API keys, tokens, passwords, or credentials in repository files.

Do not merge, deploy, publish, archive, or upload to TestFlight without Jaylen's approval.

Current status is in [HANDOFF.md](HANDOFF.md).
