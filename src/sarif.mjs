import { RULE_CATALOG, TOOL_NAME, TOOL_VERSION, neutralizeCsvCell } from "./scanner.mjs";

export function buildSarif(report) {
  const rules = Object.values(RULE_CATALOG).map((r) => ({
    id: r.id,
    name: r.id.replace(/(^|-)([a-z0-9])/g, (_, _d, c) => c.toUpperCase()),
    shortDescription: { text: r.title },
    fullDescription: { text: `${r.title} (${r.wcag} · EN 301 549 ${r.en301549} · ${r.bfsg}). ${r.remediation}` },
    help: {
      text: `${r.remediation}\nWCAG 2.2: ${r.wcag}\nEN 301 549: ${r.en301549}\nBFSG: ${r.bfsg}`,
    },
    helpUri: "https://liebreichsoftware.com/tools/bfsg-accessibility-check/",
    defaultConfiguration: {
      level: r.severity === "error" ? "error" : "warning",
    },
    properties: {
      tags: ["accessibility", "bfsg", "wcag-2.2", "en-301-549", "eu-accessibility-act"],
      wcag: r.wcag,
      en301549: r.en301549,
      bfsg: r.bfsg,
    },
  }));

  const results = report.findings.map((f) => ({
    ruleId: f.ruleId,
    level: f.severity === "error" ? "error" : "warning",
    message: { text: `${f.message} [${f.wcag} | EN 301 549 ${f.en301549}] Fix: ${f.remediation}` },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: f.file },
          region: {
            startLine: f.line,
            startColumn: f.column,
          },
        },
      },
    ],
  }));

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: TOOL_NAME,
            version: TOOL_VERSION,
            informationUri: "https://github.com/Liebreich-Software/bfsg-wcag22-ci-action",
            rules,
          },
        },
        results,
      },
    ],
  };
}

function mdEsc(value) {
  return neutralizeCsvCell(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function buildMarkdownSummary(report) {
  const badge = report.status === "pass" ? "PASS" : "FAIL";
  const lines = [
    `## BFSG / WCAG 2.2 AA & EN 301 549 Audit — **${badge}**`,
    "",
    "| Metric | Value |",
    "|---|---|",
    `| Status | \`${report.status}\` (fail-on: \`${report.failOn}\`) |`,
    `| Score | **${report.score} / 100** |`,
    `| Files Audited | ${report.filesScanned} |`,
    `| Errors | ${report.errorCount} |`,
    `| Warnings | ${report.warningCount} |`,
    `| SHA-256 Digest | \`${report.reportSha256}\` |`,
    "",
  ];

  if (report.findings.length > 0) {
    lines.push("### Findings (Top 30)");
    lines.push("");
    lines.push("| Severity | Rule | Location | WCAG 2.2 / EN 301 549 | Issue |");
    lines.push("|---|---|---|---|---|");
    for (const f of report.findings.slice(0, 30)) {
      lines.push(
        `| \`${mdEsc(f.severity)}\` | \`${mdEsc(f.ruleId)}\` | \`${mdEsc(f.file)}:${f.line}\` | ${mdEsc(f.wcag)} (${mdEsc(f.en301549)}) | ${mdEsc(f.message)} |`
      );
    }
    lines.push("");
  }

  lines.push("### Zero-Egress BFSG & EAA Compliance Tools (Liebreich Software)");
  lines.push("- **Live Browser BFSG / WCAG 2.2 Checker:** https://liebreichsoftware.com/tools/bfsg-accessibility-check/");
  lines.push("- **JetBrains IDE Live Guard (`BFSG & WCAG 2.2 AA`):** https://liebreichsoftware.com/apps/jetbrains/");
  lines.push("- **Shopify BFSG Storefront Guard & Liquid-Diff:** https://liebreichsoftware.com/shopify-bfsg/");
  lines.push("- **DACH Compliance Portal & Self-Serve Evidence Packs (§ 19 UStG):** https://liebreichsoftware.com/de/ · https://liebreichsoftware.com/pricing/");
  lines.push("");
  return lines.join("\n");
}
