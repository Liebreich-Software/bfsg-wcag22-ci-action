#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { scanPath } from "./scanner.mjs";
import { buildMarkdownSummary, buildSarif } from "./sarif.mjs";

function parseArgs(argv) {
  const opts = {
    target: ".",
    failOn: "error",
    sarifPath: "",
    reportPath: "",
    checkStatement: true,
    exclude: "",
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--fail-on" && argv[i + 1]) opts.failOn = argv[++i];
    else if (a === "--sarif" && argv[i + 1]) opts.sarifPath = argv[++i];
    else if (a === "--report" && argv[i + 1]) opts.reportPath = argv[++i];
    else if (a === "--exclude" && argv[i + 1]) opts.exclude = argv[++i];
    else if (a === "--no-statement-check") opts.checkStatement = false;
    else if (a === "--json") opts.json = true;
    else if (a === "-h" || a === "--help") {
      console.log(
        "Usage: bfsg-wcag22-audit [path] [--fail-on error|warning|none] [--sarif out.sarif] [--report out.json] [--no-statement-check] [--json]"
      );
      process.exit(0);
    } else if (!a.startsWith("-")) {
      opts.target = a;
    }
  }
  return opts;
}

function writeOutFile(outPath, data) {
  const abs = path.resolve(process.cwd(), outPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(data, null, 2) + "\n", "utf8");
}

try {
  const opts = parseArgs(process.argv.slice(2));
  const report = scanPath(opts.target, {
    failOn: opts.failOn,
    checkStatement: opts.checkStatement,
    exclude: opts.exclude,
  });

  if (opts.sarifPath) {
    writeOutFile(opts.sarifPath, buildSarif(report));
  }
  if (opts.reportPath) {
    writeOutFile(opts.reportPath, report);
  }

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(
      `[BFSG-WCAG22-Audit] status=${report.status} score=${report.score}/100 files=${report.filesScanned} errors=${report.errorCount} warnings=${report.warningCount} sha256=${report.reportSha256.slice(0, 16)}`
    );
    if (report.findings.length > 0) {
      for (const f of report.findings.slice(0, 25)) {
        console.log(`  [${f.severity.toUpperCase()}] ${f.file}:${f.line}:${f.column} (${f.ruleId} | ${f.en301549}) ${f.message}`);
      }
      if (report.findings.length > 25) {
        console.log(`  ... and ${report.findings.length - 25} more finding(s)`);
      }
    } else {
      console.log(buildMarkdownSummary(report).split("\n")[0]);
    }
  }

  process.exit(report.status === "fail" ? 1 : 0);
} catch (err) {
  console.error(`[BFSG-WCAG22-Audit] ERROR: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(2);
}
