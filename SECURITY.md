# Security Policy

## Zero-Egress Architecture
`bfsg-wcag22-ci-action` runs **100% locally** on Node.js 20+ with:
- **Zero** runtime or dev dependencies (`dependencies: {}`).
- **Zero** outbound HTTP/HTTPS/DNS/socket calls or subprocess spawning (`asserted in tests/bfsg.test.mjs`).
- **Strict workspace path confinement** rejecting `..` path traversal and symlinks escaping the repository root.
- **CWE-1236 formula neutralization** in generated summaries and reports.

## Reporting a Vulnerability
Please report security issues privately to `security@liebreichsoftware.com` (reference `bfsg-wcag22-ci-action`). See https://liebreichsoftware.com/security.html for our disclosure policy and CSA CAIQ-Lite v4.0.3 documentation.
