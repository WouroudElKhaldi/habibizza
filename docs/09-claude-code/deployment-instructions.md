# Deployment instructions

Read: [deployment guide](../08-infrastructure/deployment-guide.md), [CI and CD](../08-infrastructure/ci-cd-pipeline.md), [backup](../08-infrastructure/backup-and-recovery.md).

1. Put the files from `docs/08-infrastructure` into `infra/` and `.github/workflows/`. Replace `latest` and version tags by exact versions, images by digest, actions by commit hash.
2. The Dockerfiles were not built here because there was no app yet. Build and run both, fix, and check the user is not root.
3. Claude Code prepares and explains. **The owner** runs the first production deployment, makes accounts, and types secrets.
4. Never run a command against production without showing it and getting a yes.
5. After each release: health, one test order, error tracker, 15 minutes of watching.
