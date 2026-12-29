# CI and CD

[`ci.yml`](ci.yml) runs on every pull request. Then:

| Step | Trigger | What |
|---|---|---|
| Build | Merge to `main` | Images tagged with the commit, scanned by Trivy, signed |
| Staging | Automatic | Migrate, deploy, end-to-end tests, ZAP weekly |
| Production | Person presses approve | Same images, migrate, deploy, check, watch 15 min |
| App | Tag `mobile-v*` | Signed builds to TestFlight and Play internal test, then a staged release: 5, 20, 50, 100 % |

- A production image is never built again; it is the one tested in staging.
- Signing keys for iOS and Android are only in the CI secret store, with a second copy kept offline by the owner. Losing the Android upload key is painful.
- The app asks `GET /restaurant` for the lowest supported version from Phase 14 on, so a very old app can say "please update".
