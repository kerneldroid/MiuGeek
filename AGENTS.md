# Repository guidance

- User-facing documentation, source comments, release notes, and issue templates are written in English. Keep supported runtime translations under `MiuGeek/_locales/` and `MiuGeek/app/i18n/` in sync.
- Edit `MiuGeek/` source files and `Tools/` tests, not the generated standalone HTML. Use the local `mini-material3/` components and semantic color roles; preserve keyboard navigation, visible focus, reduced motion, and narrow layouts.
- Keep storage keys and compatible data shapes stable. Normalize invalid stored values without erasing the rest. Treat rendered external text and imported JSON as untrusted.
- Never bundle, log, export, or persist account credentials or secrets. Keep the optional GitHub token tab-local and restricted to the built-in public-repository feed. Do not add telemetry, executable remote code, wildcard permissions, or arbitrary widget endpoints. Keep the allowlist narrow and custom-widget consent tied to the exact recipe and endpoint. Document privacy changes alongside implementation.
- Run `npm ci && npm test && npm run build` from `Tools/`. Smoke-test the unpacked extension and rebuilt HTML for changes that affect those entry points, and report what was not tested. Add focused regression tests for behavior changes.
- Keep bundled license texts and `MiuGeek/NOTICE.md` intact. Link new docs from the GitHub Wiki `Home` page. Do not publish a release or push to a remote without the owner's instruction.
