# LAST 961 · Castavo — contributor instructions

## Release and deployment rules

- Production is the free Git-connected Cloudflare Pages project `battleroyalelebanon`, building `main` with `npm run build` into `dist` on Node 24. Keep production automatic deployments enabled; do not enable feature-branch previews or paid products without the owner's approval.
- When the owner asks to skip GitHub Actions, use `[skip actions]` in the final commit or squash-merge message on `main`. This is a GitHub Actions skip directive, not one of the documented Cloudflare Pages skip directives. Run the appropriate local tests and build before publishing a release.
- **Do not put `[skip ci]`, `[ci skip]`, `[skip-ci]`, `[ci-skip]` or `[cf-pages-skip]` (including case variations) in a production commit message unless the owner explicitly wants to skip the public website deployment as well.** Cloudflare Pages interprets those markers as requests to omit the build. Do not use them merely to skip GitHub checks. If a feature-branch commit contains one of those markers, ensure the final production merge message does not carry it into `main`.
- The existing Castavo release workflow handles versioning and recovery for skipped Actions runs. Preserve it and avoid duplicate release notes. GitHub documents that skip directives only suppress `push` and `pull_request` workflows, not the independent `pull_request_target` or scheduled recovery events.
- Verify that the latest intended `main` commit is the successful production deployment before reporting a release as live. If a legacy skip marker leaves the production site stale, do not rewrite Git history; use a normal subsequent release commit with `[skip actions]` after local verification, or a project-scoped Deploy Hook under the owner's authorization. Keep preview branches off to conserve the free build quota.
- The hosted site is presently static; the local room server is not automatically published. Do not enable public backend services or claim physical-device or public multiplayer acceptance without completing the corresponding security and runtime qualification.

References: https://developers.cloudflare.com/pages/configuration/git-integration/github-integration/#skipping-a-build-via-a-commit-message and https://docs.github.com/en/actions/how-tos/manage-workflow-runs/skip-workflow-runs
