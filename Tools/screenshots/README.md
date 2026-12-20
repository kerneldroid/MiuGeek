# Rebuild the MiuGeek documentation screenshots

The capture builds the actual standalone app from the checkout. Chrome for
Testing renders it in Desktop (1440 px) and Mobile (390 px, touch viewport)
layouts across dark/light themes, settings, and edit layout mode. These are
browser views, not illustrations of the interface and not screenshots of
Android system chrome.

The browser uses fresh, temporary storage and a fixed clock, locale, color
mode and viewport. The weather, public-feed cards, custom widget fixture, and
Markdown notes are fictional local samples. The pinned hero image comes from
the original `hero.svg` fixture in this directory. The script does not read
anyone's browser profile or your repository credentials, and the app makes no
live requests during capture. Chromium encodes all screenshots as WebP.

## GitHub Actions

After the workflow is on the repository's default branch, open **Actions →
MiuGeek screenshots → Run workflow**. The default run does not write anything
to the repo. Download `miugeek-screenshot-preview` to review the files.

To propose updating the documentation, rerun from the default branch and turn
on **Open a pull request**. The workflow stages only these five owned files:

- `docs/media/miugeek-desktop.webp`
- `docs/media/miugeek-desktop-light.webp`
- `docs/media/miugeek-settings.webp`
- `docs/media/miugeek-edit-layout.webp`
- `docs/media/miugeek-mobile.webp`

It skips the PR when the images are unchanged, refuses a stale render if the
default branch moved, and never pushes directly to that branch or auto-merges.
The repository or organization must allow [GitHub Actions to create pull
requests](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository);
if not, use the preview artifact and commit the files yourself. No PAT,
extra secret, or permission change is required for preview mode.

## Local capture

Run from the repository root with Node.js 24.24.0:

```sh
npm ci --prefix Tools --no-audit --no-fund
npm ci --prefix Tools/screenshots --ignore-scripts --no-audit --no-fund
node Tools/screenshots/node_modules/playwright/cli.js install --only-shell chromium
node Tools/screenshots/capture.mjs
```

Use `--with-deps` with Playwright's install command if a Linux host is missing
Chromium system libraries. Pass a path after `capture.mjs` to save a preview
elsewhere. Only the five named files in the output directory are replaced, and
all captures are checked before writing. For pixel comparisons use the same
OS, Playwright browser revision and Node version as CI. An optional
`MIUGEEK_CHROMIUM` executable override is for local debugging only.
