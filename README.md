# BFSG & WCAG 2.2 AA Zero-Egress CI Gate (`@v1`)

[![GitHub Marketplace](https://img.shields.io/badge/GitHub%20Marketplace-Install%20Action-238636.svg)](https://github.com/marketplace/actions/bfsg-wcag-2-2-aa-zero-egress-ci-gate)

**Zero dependencies. Zero network egress. Catch German `BFSG` (*Barrierefreiheitsstärkungsgesetz*) & EU Accessibility Act (`2019/882`, `EN 301 549`, `WCAG 2.2 AA`) violations across HTML, JSX/TSX, Vue, Svelte, Twig, Blade & Shopify Liquid templates in `< 1s` — with native GitHub Code Scanning `SARIF 2.1.0` output.**

- **Live Browser BFSG / WCAG 2.2 AA Checker:** https://liebreichsoftware.com/tools/bfsg-accessibility-check/
- **JetBrains IDE Live Guard (`BFSG & WCAG 2.2 AA` — Catch Issues While Typing):** https://liebreichsoftware.com/apps/jetbrains/
- **Shopify BFSG Compliance & Free Liquid-Diff Tool:** https://liebreichsoftware.com/shopify-bfsg/
- **DACH Compliance Portal & Instant Audit Evidence Packs (Endpreise gemäß `§ 19 UStG`):** https://liebreichsoftware.com/de/ · https://liebreichsoftware.com/pricing/

---

## Why Run a Zero-Egress BFSG CI Gate?

Since **June 28, 2025**, the German **BFSG** and **EU Accessibility Act (`2019/882`)** are active law across e-commerce storefronts, banking, SaaS, and consumer portals (up to **€100,000** regulatory fines plus competitor `UWG` cease-and-desist claims).

`bfsg-wcag22-ci-action@v1` blocks regressions **before merge** without spinning up headless Chrome or sending private source code to third-party APIs:
- **`22` deterministic `WCAG 2.2 AA` / `EN 301 549` / `BFSG` rules** (including WCAG 2.2 criteria `SC 2.5.8` 24×24px Target Size and `SC 3.3.8` Accessible Authentication / paste-blocker detection, plus `§ 14 BFSG` Accessibility Statement check).
- **Native `SARIF 2.1.0`** annotations directly on Pull Requests & GitHub Security Code Scanning.
- **Deterministic `SHA-256` evidence digest** in `bfsg-report.json` + Markdown Job Summary.
- **Strictly `0` npm dependencies, `0` outbound network calls, and workspace-jailed path/symlink traversal protection.**

---

## Quickstart — GitHub Actions (`@v1`)

```yaml
name: BFSG / WCAG 2.2 AA Gate
on: [push, pull_request]

permissions:
  contents: read
  security-events: write # required only for SARIF upload

jobs:
  bfsg-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Run Zero-Egress BFSG & WCAG 2.2 AA Audit
        id: bfsg
        uses: Liebreich-Software/bfsg-wcag22-ci-action@v1
        with:
          path: "src"
          fail-on: "error" # error | warning | none
          sarif-path: "bfsg-results.sarif"
          report-path: "bfsg-report.json"
          check-statement: "true"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: ${{ steps.bfsg.outputs.sarif_path }}
```

## Quickstart — Local CLI (Zero `npm install`, Node 20+)

```bash
node src/cli.mjs ./fixtures/accessible-shop.html --fail-on warning
node src/cli.mjs ./src --sarif bfsg-results.sarif --report bfsg-report.json
```

---

## Rule Reference (`22` Rules · `WCAG 2.2 AA` / `EN 301 549` / `BFSG`)

| Rule ID | Severity | WCAG 2.2 / BFSG | EN 301 549 | Checks |
|---|---|---|---|---|
| `bfsg-doc-lang` | `error` | `3.1.1` (A) | `9.3.1.1` | Valid BCP 47 `lang` on `<html>` |
| `bfsg-doc-title` | `error` | `2.4.2` (A) | `9.2.4.2` | Non-empty `<title>` on full HTML docs |
| `bfsg-viewport-zoom-block` | `error` | `1.4.4 / 1.4.10` (AA) | `9.1.4.4` | Blocks `user-scalable=no` or `maximum-scale < 2` |
| `bfsg-img-alt` | `error` | `1.1.1` (A) | `9.1.1.1` | `<img>` missing `alt` (allows decorative `alt=""`) |
| `bfsg-form-label` | `error` | `1.3.1 / 3.3.2` (A) | `9.3.3.2` | Programmatic `<label>` / ARIA on inputs, selects, textareas |
| `bfsg-button-name` | `error` | `4.1.2` (A) | `9.4.1.2` | Accessible name on `<button>` (catches empty icon buttons) |
| `bfsg-link-name` | `error`/`warn` | `2.4.4 / 4.1.2` (A) | `9.2.4.4` | Empty `<a href>` & generic `"click here"` / `"hier klicken"` |
| `bfsg-iframe-title` | `error` | `4.1.2` (A) | `9.4.1.2` | Descriptive `title` on embedded `<iframe>` |
| `bfsg-duplicate-id` | `error` | `1.3.1 / 4.1.1` (A) | `9.4.1.1` | Duplicate static `id="..."` breaking ARIA/`label[for]` |
| `bfsg-tabindex-positive` | `error` | `2.4.3` (A) | `9.2.4.3` | Positive `tabindex="1+"` breaking keyboard order |
| `bfsg-aria-hidden-focusable` | `error` | `4.1.2 / 2.4.3` (A) | `9.4.1.2` | `aria-hidden="true"` on focusable interactive elements |
| `bfsg-aria-valid-role` | `error` | `4.1.2` (A) | `9.4.1.2` | Invalid or misspelled WAI-ARIA 1.2 `role="..."` |
| `bfsg-autoplay-media` | `error` | `1.4.2` (A) | `9.1.4.2` | Unmuted `<audio>`/`<video autoplay>` without `controls` |
| `bfsg-outline-none` | `error` | `2.4.7 / 2.4.11` (AA) | `9.2.4.7` | `:focus { outline: none/0 }` without visible fallback |
| `bfsg-clickable-div` | `error` | `2.1.1 / 4.1.2` (A) | `9.2.1.1` | Clickable `<div>`/`<span>` missing `role` & `tabindex="0"` |
| `bfsg-heading-order` | `warning` | `1.3.1 / 2.4.6` (AA) | `9.1.3.1` | Skipped heading hierarchy levels (`<h1>` -> `<h3>`) |
| `bfsg-table-headers` | `warning` | `1.3.1` (A) | `9.1.3.1` | Data `<table>` missing `<th>` header cells |
| `bfsg-skip-link` | `warning` | `2.4.1` (A) | `9.2.4.1` | Navigation document missing skip link or `<main>` landmark |
| `bfsg-target-size-inline` | `warning` | `2.5.8` (WCAG 2.2 AA) | `9.2.5.8` | Interactive controls `< 24×24 CSS px` inline size |
| `bfsg-autocomplete-auth` | `warn`/`error` | `1.3.5 / 3.3.8` (2.2 AA) | `9.3.3.8` | Missing `autocomplete` or `onpaste="return false"` on auth inputs |
| `bfsg-statement-link` | `warning` | `§ 14 BFSG & Anlage 3` | `12.1` | Missing *Barrierefreiheitserklärung* / Accessibility Statement link |
| `bfsg-svg-accessible` | `warning` | `1.1.1` (A) | `9.1.1.1` | `<svg role="img">` missing `<title>` or `aria-label` |

---

## Companion Zero-Egress BFSG & EAA Suite (Liebreich Software)

Catch accessibility regressions across your entire stack — IDE, storefront, CMS, and audit evidence:

1. **JetBrains IDE Live Guard (`BFSG & WCAG 2.2 AA`):** Real-time inspections inside IntelliJ IDEA, WebStorm, PhpStorm, PyCharm & Rider -> https://liebreichsoftware.com/apps/jetbrains/
2. **Shopify BFSG Storefront Guard & Liquid-Diff:** Automated storefront checks, BFSG statement & empirical overlay benchmark -> https://liebreichsoftware.com/shopify-bfsg/ · [Top-100 German Shopify BFSG Study](https://liebreichsoftware.com/studien/top-100-shopify-shops-bfsg-overlay-2027/)
3. **DACH Compliance Portal (WordPress BFSG Proof & German Compliance Tools):** https://liebreichsoftware.com/de/
4. **Instant Self-Serve BFSG Audit & Evidence Packs (Endpreise gemäß `§ 19 UStG`):** https://liebreichsoftware.com/pricing/

> **Disclaimer (`§ 2 RDG`):** Deterministic static technical software audit only. Not legal advice (`§ 2 RDG`) and does not replace manual assistive-technology testing (e.g. NVDA/VoiceOver) required for full BITV/BFSG conformity declarations.
