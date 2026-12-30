import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { RULE_CATALOG, auditContent, neutralizeCsvCell, scanPath } from "../src/scanner.mjs";
import { buildMarkdownSummary, buildSarif } from "../src/sarif.mjs";
import { runAction } from "../src/action.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function ruleIds(html, opts = {}) {
  return new Set(auditContent(html, "test.html", opts).map((f) => f.ruleId));
}

// 1-22: Explicit RED -> GREEN coverage for every single BFSG / WCAG 2.2 AA rule
test("01. bfsg-doc-lang catches missing lang and passes valid BCP 47 lang", () => {
  assert.ok(ruleIds("<!doctype html><html><head><title>X</title></head><body></body></html>", { checkStatement: false }).has("bfsg-doc-lang"));
  assert.ok(!ruleIds('<!doctype html><html lang="de"><head><title>X</title></head><body></body></html>', { checkStatement: false }).has("bfsg-doc-lang"));
});

test("02. bfsg-doc-title catches missing or empty <title>", () => {
  assert.ok(ruleIds('<html lang="en"><head><title>  </title></head><body></body></html>', { checkStatement: false }).has("bfsg-doc-title"));
  assert.ok(!ruleIds('<html lang="en"><head><title>Shop</title></head><body></body></html>', { checkStatement: false }).has("bfsg-doc-title"));
});

test("03. bfsg-viewport-zoom-block catches user-scalable=no and maximum-scale=1", () => {
  assert.ok(ruleIds('<meta name="viewport" content="width=device-width, user-scalable=no">').has("bfsg-viewport-zoom-block"));
  assert.ok(ruleIds('<meta name="viewport" content="width=device-width, maximum-scale=1.5">').has("bfsg-viewport-zoom-block"));
  assert.ok(!ruleIds('<meta name="viewport" content="width=device-width, initial-scale=1">').has("bfsg-viewport-zoom-block"));
});

test("04. bfsg-img-alt catches missing alt and allows descriptive or decorative alt=''", () => {
  assert.ok(ruleIds('<img src="/a.png">').has("bfsg-img-alt"));
  assert.ok(!ruleIds('<img src="/a.png" alt="Logo">').has("bfsg-img-alt"));
  assert.ok(!ruleIds('<img src="/decor.svg" alt="">').has("bfsg-img-alt"));
});

test("05. bfsg-form-label catches unlabeled input/select/textarea and passes associated labels", () => {
  assert.ok(ruleIds('<input type="text" name="city">').has("bfsg-form-label"));
  assert.ok(!ruleIds('<label for="c">City</label><input id="c" type="text">').has("bfsg-form-label"));
  assert.ok(!ruleIds('<label>City <input type="text"></label>').has("bfsg-form-label"));
  assert.ok(!ruleIds('<input type="hidden" name="csrf" value="1">').has("bfsg-form-label"));
});

test("06. bfsg-button-name catches empty icon-only button and passes aria-label or text", () => {
  assert.ok(ruleIds('<button><svg></svg></button>').has("bfsg-button-name"));
  assert.ok(!ruleIds('<button aria-label="Menü öffnen"><svg></svg></button>').has("bfsg-button-name"));
  assert.ok(!ruleIds("<button>Kaufen</button>").has("bfsg-button-name"));
});

test("07. bfsg-link-name catches empty links (error) and generic 'hier klicken' (warning)", () => {
  const empty = auditContent('<a href="/x"></a>', "t.html");
  assert.equal(empty.find((f) => f.ruleId === "bfsg-link-name")?.severity, "error");
  const generic = auditContent('<a href="/x">hier klicken</a>', "t.html");
  assert.equal(generic.find((f) => f.ruleId === "bfsg-link-name")?.severity, "warning");
  assert.ok(!ruleIds('<a href="/x">Rechnung als PDF laden</a>').has("bfsg-link-name"));
});

test("08. bfsg-iframe-title catches untitled iframe and passes titled iframe", () => {
  assert.ok(ruleIds('<iframe src="/map"></iframe>').has("bfsg-iframe-title"));
  assert.ok(!ruleIds('<iframe src="/map" title="Standortkarte"></iframe>').has("bfsg-iframe-title"));
});

test("09. bfsg-duplicate-id catches duplicate static IDs and ignores unique IDs", () => {
  assert.ok(ruleIds('<div id="a">1</div><div id="a">2</div>').has("bfsg-duplicate-id"));
  assert.ok(!ruleIds('<div id="a">1</div><div id="b">2</div>').has("bfsg-duplicate-id"));
});

test("10. bfsg-tabindex-positive catches tabindex=2 and allows 0 / -1", () => {
  assert.ok(ruleIds('<button tabindex="2">Go</button>').has("bfsg-tabindex-positive"));
  assert.ok(!ruleIds('<button tabindex="0">Go</button><div tabindex="-1">Modal</div>').has("bfsg-tabindex-positive"));
});

test("11. bfsg-aria-hidden-focusable catches aria-hidden='true' on interactive controls", () => {
  assert.ok(ruleIds('<a href="/buy" aria-hidden="true">Buy</a>').has("bfsg-aria-hidden-focusable"));
  assert.ok(ruleIds('<input type="text" aria-label="x" aria-hidden="true">').has("bfsg-aria-hidden-focusable"));
  assert.ok(!ruleIds('<span aria-hidden="true">★</span>').has("bfsg-aria-hidden-focusable"));
});

test("12. bfsg-aria-valid-role catches unknown ARIA role and allows valid WAI-ARIA 1.2 roles", () => {
  assert.ok(ruleIds('<div role="super-widget">X</div>').has("bfsg-aria-valid-role"));
  assert.ok(!ruleIds('<div role="dialog" aria-label="Info">X</div>').has("bfsg-aria-valid-role"));
});

test("13. bfsg-autoplay-media catches unmuted uncontrolled autoplay and passes muted+controls", () => {
  assert.ok(ruleIds('<video src="/v.mp4" autoplay></video>').has("bfsg-autoplay-media"));
  assert.ok(!ruleIds('<video src="/v.mp4" autoplay muted controls></video>').has("bfsg-autoplay-media"));
});

test("14. bfsg-heading-order catches h1->h3 skip and passes h1->h2->h3", () => {
  assert.ok(ruleIds("<h1>A</h1><h3>B</h3>").has("bfsg-heading-order"));
  assert.ok(!ruleIds("<h1>A</h1><h2>B</h2><h3>C</h3>").has("bfsg-heading-order"));
});

test("15. bfsg-table-headers catches data table without <th> and skips presentation table", () => {
  assert.ok(ruleIds("<table><tr><td>A</td></tr></table>").has("bfsg-table-headers"));
  assert.ok(!ruleIds("<table><tr><th>Col</th></tr><tr><td>A</td></tr></table>").has("bfsg-table-headers"));
  assert.ok(!ruleIds('<table role="presentation"><tr><td>Layout</td></tr></table>').has("bfsg-table-headers"));
});

test("16. bfsg-skip-link catches missing skip link or <main> on document with <nav>", () => {
  assert.ok(ruleIds('<html lang="de"><head><title>T</title></head><body><nav><a href="/">Home</a></nav></body></html>', { checkStatement: false }).has("bfsg-skip-link"));
  assert.ok(!ruleIds('<html lang="de"><head><title>T</title></head><body><a href="#main">Skip</a><nav><a href="/">Home</a></nav><main id="main">Ok</main></body></html>', { checkStatement: false }).has("bfsg-skip-link"));
});

test("17. bfsg-outline-none catches CSS :focus { outline: none } without fallback", () => {
  assert.ok(ruleIds("<style>button:focus { outline: none; }</style>").has("bfsg-outline-none"));
  assert.ok(!ruleIds("<style>button:focus { outline: none; box-shadow: 0 0 0 3px #1d4ed8; }</style>").has("bfsg-outline-none"));
});

test("18. bfsg-target-size-inline catches <24px inline button dimensions (WCAG 2.2 SC 2.5.8)", () => {
  assert.ok(ruleIds('<button style="width:18px;height:18px">X</button>').has("bfsg-target-size-inline"));
  assert.ok(!ruleIds('<button style="width:44px;height:44px">X</button>').has("bfsg-target-size-inline"));
});

test("19. bfsg-autocomplete-auth catches missing autocomplete and onpaste blocker (WCAG 2.2 SC 3.3.8)", () => {
  const noAc = auditContent('<label for="e">E</label><input id="e" type="email">', "t.html");
  assert.equal(noAc.find((f) => f.ruleId === "bfsg-autocomplete-auth")?.severity, "warning");
  const pasteBlock = auditContent('<label for="p">P</label><input id="p" type="password" autocomplete="current-password" onpaste="return false">', "t.html");
  assert.equal(pasteBlock.find((f) => f.ruleId === "bfsg-autocomplete-auth")?.severity, "error");
  assert.ok(!ruleIds('<label for="e">E</label><input id="e" type="email" autocomplete="email">').has("bfsg-autocomplete-auth"));
});

test("20. bfsg-statement-link enforces BFSG § 14 Accessibility Statement link when enabled", () => {
  const doc = '<html lang="de"><head><title>Shop</title></head><body><main>Hi</main><footer><a href="/impressum">Impressum</a></footer></body></html>';
  assert.ok(ruleIds(doc, { checkStatement: true }).has("bfsg-statement-link"));
  assert.ok(!ruleIds(doc, { checkStatement: false }).has("bfsg-statement-link"));
  assert.ok(!ruleIds(doc.replace("/impressum", "/barrierefreiheit/"), { checkStatement: true }).has("bfsg-statement-link"));
});

test("21. bfsg-clickable-div catches clickable <div> lacking role/tabindex", () => {
  assert.ok(ruleIds('<div onclick="buy()">Buy</div>').has("bfsg-clickable-div"));
  assert.ok(!ruleIds('<div onclick="buy()" role="button" tabindex="0">Buy</div>').has("bfsg-clickable-div"));
});

test("22. bfsg-svg-accessible catches <svg role='img'> lacking title/aria-label", () => {
  assert.ok(ruleIds('<svg role="img"><rect width="10" height="10"/></svg>').has("bfsg-svg-accessible"));
  assert.ok(!ruleIds('<svg role="img" aria-label="Icon"><rect width="10" height="10"/></svg>').has("bfsg-svg-accessible"));
});

// 23-28: End-to-end fixtures, SARIF 2.1.0, security invariants, CLI & Action runner
test("23. Fixtures E2E: broken-shop.html triggers ALL 22 rules (RED) and accessible-shop.html scores 100/100 (GREEN)", () => {
  const bad = scanPath("fixtures/broken-shop.html", { workspaceRoot: ROOT, failOn: "error" });
  assert.equal(bad.status, "fail");
  assert.equal(bad.filesScanned, 1);
  const triggered = new Set(bad.findings.map((f) => f.ruleId));
  for (const id of Object.keys(RULE_CATALOG)) {
    assert.ok(triggered.has(id), `Expected broken-shop.html to trigger ${id}`);
  }

  const good = scanPath("fixtures/accessible-shop.html", { workspaceRoot: ROOT, failOn: "warning" });
  assert.equal(good.status, "pass");
  assert.equal(good.score, 100);
  assert.equal(good.totalFindings, 0);
  assert.match(good.reportSha256, /^[0-9a-f]{64}$/);
});

test("24. SARIF 2.1.0 output & Markdown summary schema validity + CWE-1236 neutralization", () => {
  const bad = scanPath("fixtures/broken-shop.html", { workspaceRoot: ROOT, failOn: "error" });
  const sarif = buildSarif(bad);
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.runs[0].tool.driver.rules.length, Object.keys(RULE_CATALOG).length);
  assert.equal(sarif.runs[0].results.length, bad.totalFindings);
  assert.ok(sarif.runs[0].results.every((r) => r.locations[0].physicalLocation.region.startLine >= 1));

  const md = buildMarkdownSummary(bad);
  assert.ok(md.includes("BFSG / WCAG 2.2 AA"));
  assert.ok(md.includes("https://liebreichsoftware.com/tools/bfsg-accessibility-check/"));
  assert.equal(neutralizeCsvCell("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0");
  assert.equal(neutralizeCsvCell("\uFEFF+1+1"), "'\uFEFF+1+1");
  assert.equal(neutralizeCsvCell("safe-text"), "safe-text");
});

test("25. Security RED guard: rejects path traversal and symlink escaping workspace root", () => {
  assert.throws(() => scanPath("../../etc/passwd", { workspaceRoot: ROOT }), /escapes workspace root|does not exist/i);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bfsg-sec-"));
  const linkPath = path.join(tmpDir, "escape.html");
  fs.symlinkSync("/etc/hosts", linkPath);
  try {
    assert.throws(() => scanPath(".", { workspaceRoot: tmpDir }), /symlink escapes workspace root/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("26. CLI & GitHub Action runner end-to-end (outputs, SARIF, JSON, exit codes)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "bfsg-e2e-"));
  const sarifOut = path.join(tmpDir, "out.sarif");
  const jsonOut = path.join(tmpDir, "out.json");
  const ghOut = path.join(tmpDir, "gh_output.txt");
  const ghSum = path.join(tmpDir, "gh_summary.md");
  try {
    // CLI on clean fixture -> exit 0
    const stdout = execFileSync(process.execPath, [
      path.join(ROOT, "src/cli.mjs"),
      "fixtures/accessible-shop.html",
      "--fail-on", "warning",
      "--sarif", sarifOut,
      "--report", jsonOut,
    ], { cwd: ROOT, encoding: "utf8" });
    assert.ok(stdout.includes("status=pass score=100/100"));
    assert.equal(JSON.parse(fs.readFileSync(sarifOut, "utf8")).version, "2.1.0");

    // Action runner on broken fixture -> exit 1 + outputs & summary written
    const prevEnv = { ...process.env };
    try {
      process.env.INPUT_PATH = "fixtures/broken-shop.html";
      process.env["INPUT_FAIL-ON"] = "error";
      process.env["INPUT_SARIF-PATH"] = sarifOut;
      process.env["INPUT_REPORT-PATH"] = jsonOut;
      process.env.GITHUB_OUTPUT = ghOut;
      process.env.GITHUB_STEP_SUMMARY = ghSum;
      const rc = runAction();
      assert.equal(rc, 1);
      const outTxt = fs.readFileSync(ghOut, "utf8");
      assert.ok(outTxt.includes("status<<"));
      assert.ok(outTxt.includes("\nfail\n"));
      assert.ok(fs.readFileSync(ghSum, "utf8").includes("bfsg-img-alt"));
    } finally {
      process.env = prevEnv;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("27. Static zero-egress & zero-dependency security invariants in src/", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(pkg.dependencies, {});
  assert.deepEqual(pkg.devDependencies, {});
  for (const fn of ["scanner.mjs", "sarif.mjs", "cli.mjs", "action.mjs"]) {
    const src = fs.readFileSync(path.join(ROOT, "src", fn), "utf8");
    assert.ok(!/\b(?:fetch\s*\(|node:http|node:https|node:net|node:dns|child_process|eval\s*\(|new\s+Function)\b/.test(src), `Forbidden network/exec primitive in src/${fn}`);
  }
});
