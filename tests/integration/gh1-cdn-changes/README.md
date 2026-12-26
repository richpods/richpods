# CDN URL Change Simulator

Integration test for [richpods/richpods#1](https://github.com/richpods/richpods/issues/1).

Simulates a podcast CDN that rotates audio URLs. Old URLs return 404, but episode GUIDs stay stable so the media check flow can re-resolve via the RSS feed.

## Setup

1. Deploy `index.php` and `.htaccess` to an Apache host with PHP, `mod_rewrite`, and permission to use rewrite rules in `.htaccess`.
2. Ensure PHP can create and update `state.json` in the same directory.
3. If the checkout omits the test audio, place two MP3s named `rp-demo-1.mp3` and `rp-demo-2.mp3` next to `index.php`.
4. Open the deployment URL and check that the dashboard lists both episodes. Rotate the token and confirm the old audio URLs return 404 while the feed lists working URLs with the same episode GUIDs.

## Files

| File | Purpose |
|---|---|
| `index.php` | PHP router for the dashboard, feed, simulated CDN, and controls |
| `.htaccess` | Apache rewrite rules to route through `index.php` |
| `state.json` | Created on the first request to the router to store the current CDN token and history |

## Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/` | Dashboard with documentation, controls, and token history |
| `GET` | `/feed.xml` | RSS feed (enclosure URLs reflect current CDN token) |
| `GET` | `/cdn/<token>/<file>.mp3` | Audio file (only the current token returns 200) |
| `HEAD` | `/cdn/<token>/<file>.mp3` | HEAD check (same token rules) |
| `POST` | `/rotate-cdn` | Generate a new CDN token; old URLs become 404 |
| `POST` | `/reset` | Fresh start with a new token |
| `GET` | `/status` | Current state as JSON |
