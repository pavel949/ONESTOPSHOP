# ONESTOPSHOP in Google AI Studio

ONESTOPSHOP is a React and Vite app served by Node.js and Express. The same server handles the browser app and its API. The repository includes a read-only preview for reviewing the marketplace in Google AI Studio without a live Firebase project.

## Import and run the preview

1. Open [Google AI Studio Build](https://aistudio.google.com/apps). In the prompt area, choose **Add files (+) → Import from GitHub**. Use [`pavel949/ONESTOPSHOP` on `prep/ai-studio`](https://github.com/pavel949/ONESTOPSHOP/tree/prep/ai-studio) for this handoff. If the importer opens the default branch, check **Settings → GitHub** for the branch selection before reviewing the code. Confirm that `README.md` and the `dev:studio` script are present.
2. Set `AI_STUDIO_PREVIEW=true` in the app's **Settings → Secrets** so the regular `npm run dev` entry point starts in read-only mode. Use `NODE_ENV=development` if the Studio copy already defines `NODE_ENV`. Restart the preview process after changing settings. The preview uses the host's `PORT` and needs no Firebase, payment, Maps, or Gemini credentials.
3. Confirm the home page shows **AI Studio preview · Sample data**. Review the catalog, navigation, Phuket Lifestyle (`/lifestyle/phuket?lang=en`), and Safety (`/phuket/safety?lang=en`) from the preview origin. If Studio changes the Vite settings during an edit, restart the preview server before testing the edited version.

When updating an existing Studio app, save any Studio-only edits before pulling. Use the same review branch when syncing changes. [Google AI Studio Build documentation](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)

To start the same preview locally, use Node.js 24 and run

```sh
npm ci
npm run dev:studio
```

The local preview defaults to `http://localhost:3000`. `GET /healthz` checks startup. `GET /readyz` is the live settlement check and returns an unavailable status in the preview.

## Test integrations in staging

The preview uses bundled sample listings and guides. It keeps the production Firebase database out of the browser session, leaves the server ledger and jobs off, and blocks payment, publishing, and Gemini API calls. Use it to review the interface and navigation.

To test sign-in, checkout, editorial publishing, or Gemini calls, configure a separate staging project and start it with `AI_STUDIO_PREVIEW=false`. Check that the web Firebase config and the server identity point to that same staging project and named database. Authorize the staging origin for Firebase Auth and use test payment credentials. [Firebase and service configuration](SETUP.md)

The repository's [release runbook](docs/RELEASE104.md) covers production publishing. A working Studio preview verifies the review environment.
