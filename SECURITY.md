# Security

If you find a security problem in `pawplacer-sdk`, email contact@pawplacer.com instead of opening a GitHub issue. Tell us the version you used, what you found, and how to reproduce it. We'll reply to confirm we have it and fix it before it's made public. Fixes ship in the latest version.

The SDK runs only on a server. Keep your API key in `PAWPLACER_API_KEY` on that server, and never commit it or put it in a browser bundle or mobile app. If a key leaks, revoke it in **Settings > SDK/API** and create a new one.
