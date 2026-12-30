import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { scanPath } from "./scanner.mjs";
import { buildMarkdownSummary, buildSarif } from "./sarif.mjs";

function getInput(name, fallback = "") {
  const key = `INPUT_${name.replace(/ /g, "_").toUpperCase()}`;
  const raw = process.env[key];
  return raw !== undefined && raw !== "" ? raw.trim() : fallback;
}

function setOutput(name, value) {
  const outFile = process.env.GITHUB_OUTPUT;
  if (!outFile) return;
  const str = String(value ?? "");
  const delim = `EOF_${crypto.randomBytes(8).toString("hex")}`;
  fs.appendFileSync(outFile, `${name}<<${delim}\n${str}\n${delim}\n`, "utf8");
}

function writeOut(outPath, payload) {
  const abs = path.resolve(process.cwd(), outPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(payload, null, 2) + "\n", "utf8");
  return outPath;
}

export function runAction() {
  const target = getInput("path", ".");
  const failOn = getInput("fail-on", "error").toLowerCase();
  const sarifPath = getInput("sarif-path", "bfsg-results.sarif");
  const reportPath = getInput("report-path", "bfsg-report.json");
  const checkStatement = getInput("check-statement", "true").toLowerCase() !== "false";
  const exclude = getInput("exclude", "");

  const report = scanPath(target, {
    failOn,
    checkStatement,
    exclude,
  });

  let writtenSarif = "";
  let writtenReport = "";
  if (sarifPath) {
    writtenSarif = writeOut(sarifPath, buildSarif(report));
  }
  if (reportPath) {
    writtenReport = writeOut(reportPath, report);
  }

  setOutput("status", report.status);
  setOutput("files_scanned", report.filesScanned);
  setOutput("error_count", report.errorCount);
  setOutput("warning_count", report.warningCount);
  setOutput("total_findings", report.totalFindings);
  setOutput("score", report.score);
  setOutput("report_sha256", report.reportSha256);
  setOutput("sarif_path", writtenSarif);
  setOutput("report_path", writtenReport);

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    fs.appendFileSync(summaryPath, buildMarkdownSummary(report) + "\n", "utf8");
  }

  console.log(
    `[BFSG-WCAG22-Action] status=${report.status} score=${report.score}/100 files=${report.filesScanned} errors=${report.errorCount} warnings=${report.warningCount} sha256=${report.reportSha256.slice(0, 16)}`
  );

  if (report.status === "fail") {
    console.error(`::error::BFSG / WCAG 2.2 AA gate failed (${report.errorCount} errors, ${report.warningCount} warnings).`);
    return 1;
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    process.exit(runAction());
  } catch (err) {
    console.error(`::error::${err instanceof Error ? err.message : String(err)}`);
    process.exit(2);
  }
}
