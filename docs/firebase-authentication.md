# Authentication decision for OneStopShop

## Current implementation

The React web client initializes Firebase Auth and a Google provider in `src/firebase.ts`. The auth observer in `src/App.tsx` restores workspace data. Sign-in uses a Google account chooser and a popup. The ledger verifies Firebase ID tokens and requires verified email. Firestore also uses verified email and separate role and ownership checks. Console configuration and production sign-in have not been independently verified.

## Recommended next provider

Keep Google and add passwordless email links for customers who cannot use a Google popup. This is a proposed provider, not enabled by this document. Maintain the existing Firebase web SDK and brand-specific controls. A replacement identity store or an additional CRM login would split booking ownership.

- Allow signed-out browsing. Before requesting sign-in, retain a short-lived draft of listing IDs, dates, party allocation and destination. On return, reload the current inventory and total. Ask the customer to review any change. Never auto-submit a reservation.
- Use the existing project. Inspect [sign-in methods](https://console.firebase.google.com/project/gen-lang-client-0840393886/authentication/providers) and [authorized domains](https://console.firebase.google.com/project/gen-lang-client-0840393886/authentication/settings). Confirm Google is enabled. For the proposed option, enable email/password and email link in Firebase, review sender configuration and quotas, and authorize the actual app hostname. Review password enrollment exposure before rollout.
- Follow the [web email-link guide](https://firebase.google.com/docs/auth/web/email-link-auth). Use an allowlisted HTTPS callback and handleCodeInApp. Never put email, tokens, booking data or arbitrary redirect destinations in continuation state. Exclude callback query strings from logs and analytics. Ask users opening a different device to re-enter their email. Clear temporary state after use.
- Use Firebase UID as the ownership key. Require reauthentication before linking identities. For existing Google users use explicit credential linking while signed in. Never merge CRM records based only on a typed email or display name. Test provider collisions against the current one-account-per-email setting.
- Preserve server token checks, verified email and role-specific authorization. Test restricted staff access separately. Consider MFA for privileged users after reviewing Identity Platform requirements. Anonymous and phone-only identities cannot satisfy the current verified-email checks.

## Acceptance before enabling email links

Test Google sign-in, popup cancellation, expired links, replay, wrong email, device handoff, sign-out, duplicate accounts, recovery of stay selections, changed inventory and role isolation. Verify one customer, one request and no marketing consent change. Confirm deliverability on real devices in staging. Emulator authentication does not prove provider delivery.

## Codex setup

On a machine with a writable Codex home, follow the [official Firebase installation instructions](https://github.com/firebase/agent-skills#option-4-codex-plugin).

```sh
codex plugin marketplace add firebase/skills
codex plugin add firebase@firebase
codex plugin list
```

For an existing Git marketplace, refresh it with `codex plugin marketplace upgrade firebase` and check the installed plugin version before use. This workspace verified version 1.2.0 and 15 skills against official source revision 2b37ae267308d9d608b61ee04de775442c6e6560 in a temporary Codex home. A repository sync alone does not install plugins on another machine or authorize Cloud access.
