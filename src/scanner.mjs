import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const TOOL_NAME = "bfsg-wcag22-ci-action";
export const TOOL_VERSION = "1.0.0";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_FILES = 5000;

export const SUPPORTED_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".xhtml",
  ".jsx",
  ".tsx",
  ".vue",
  ".svelte",
  ".twig",
  ".liquid",
  ".njk",
  ".hbs",
  ".astro",
  ".php",
]);

export const DEFAULT_EXCLUDES = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".next",
  ".nuxt",
  "vendor",
  "coverage",
  "__pycache__",
  ".venv",
]);

const VALID_ARIA_ROLES = new Set([
  "alert", "alertdialog", "application", "article", "banner", "blockquote", "button",
  "caption", "cell", "checkbox", "code", "columnheader", "combobox", "complementary",
  "contentinfo", "definition", "deletion", "dialog", "directory", "document", "emphasis",
  "feed", "figure", "form", "generic", "grid", "gridcell", "group", "heading", "img",
  "insertion", "link", "list", "listbox", "listitem", "log", "main", "mark", "marquee",
  "math", "menu", "menubar", "menuitem", "menuitemcheckbox", "menuitemradio", "meter",
  "navigation", "none", "note", "option", "paragraph", "presentation", "progressbar",
  "radio", "radiogroup", "region", "row", "rowgroup", "rowheader", "scrollbar", "search",
  "searchbox", "separator", "slider", "spinbutton", "status", "strong", "subscript",
  "superscript", "switch", "tab", "table", "tablist", "tabpanel", "term", "textbox",
  "time", "timer", "toolbar", "tooltip", "tree", "treegrid", "treeitem",
]);

const GENERIC_LINK_TEXTS = new Set([
  "click here", "here", "more", "read more", "learn more", "link",
  "hier klicken", "hier", "mehr", "weiterlesen", "mehr erfahren", "klick",
]);

const INPUT_NO_LABEL_TYPES = new Set(["hidden", "submit", "button", "reset", "image"]);
const AUTH_INPUT_TYPES = new Set(["email", "password", "tel"]);

export const RULE_CATALOG = {
  "bfsg-doc-lang": {
    id: "bfsg-doc-lang",
    severity: "error",
    wcag: "3.1.1 Language of Page (A)",
    en301549: "9.3.1.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Wahrnehmbarkeit)",
    title: "HTML document missing valid lang attribute",
    remediation: 'Add a valid BCP 47 language code on <html>, e.g. <html lang="de"> or <html lang="en">.',
  },
  "bfsg-doc-title": {
    id: "bfsg-doc-title",
    severity: "error",
    wcag: "2.4.2 Page Titled (A)",
    en301549: "9.2.4.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Bedienbarkeit)",
    title: "HTML document missing non-empty <title>",
    remediation: "Include a descriptive, unique <title> element inside <head>.",
  },
  "bfsg-viewport-zoom-block": {
    id: "bfsg-viewport-zoom-block",
    severity: "error",
    wcag: "1.4.4 Resize Text / 1.4.10 Reflow (AA)",
    en301549: "9.1.4.4 / 9.1.4.10",
    bfsg: "§ 3 Abs. 1 BFSGV (Vergrößerung bis 200 %)",
    title: "Viewport meta blocks pinch-to-zoom or caps scale < 2.0",
    remediation: 'Remove user-scalable=no and maximum-scale<2 from <meta name="viewport">.',
  },
  "bfsg-img-alt": {
    id: "bfsg-img-alt",
    severity: "error",
    wcag: "1.1.1 Non-text Content (A)",
    en301549: "9.1.1.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Textalternativen)",
    title: "<img> element missing alt attribute",
    remediation: 'Add descriptive alt="..." text, or alt="" for purely decorative images.',
  },
  "bfsg-form-label": {
    id: "bfsg-form-label",
    severity: "error",
    wcag: "1.3.1 Info & Relationships / 3.3.2 Labels (A)",
    en301549: "9.3.3.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Formulare & Checkout)",
    title: "Form control missing programmatic label",
    remediation: 'Associate a <label for="id">, wrap inside <label>, or add aria-label/aria-labelledby.',
  },
  "bfsg-button-name": {
    id: "bfsg-button-name",
    severity: "error",
    wcag: "4.1.2 Name, Role, Value (A)",
    en301549: "9.4.1.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Robustheit)",
    title: "<button> has no accessible name",
    remediation: 'Provide visible text inside <button> or set aria-label="..." on icon-only buttons.',
  },
  "bfsg-link-name": {
    id: "bfsg-link-name",
    severity: "error",
    wcag: "2.4.4 Link Purpose / 4.1.2 Name, Role, Value (A)",
    en301549: "9.2.4.4",
    bfsg: "§ 3 Abs. 1 BFSGV (Navigation)",
    title: "Link has no accessible name or uses generic link text",
    remediation: 'Provide descriptive link text or aria-label="..." explaining the destination.',
  },
  "bfsg-iframe-title": {
    id: "bfsg-iframe-title",
    severity: "error",
    wcag: "4.1.2 Name, Role, Value (A)",
    en301549: "9.4.1.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Eingebettete Inhalte)",
    title: "<iframe> missing non-empty title attribute",
    remediation: 'Add a concise title="..." attribute describing the embedded frame content.',
  },
  "bfsg-duplicate-id": {
    id: "bfsg-duplicate-id",
    severity: "error",
    wcag: "1.3.1 / 4.1.1 Parsing & Unique IDs (A)",
    en301549: "9.4.1.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Assistive Technik)",
    title: "Duplicate static id attribute breaks label/ARIA references",
    remediation: "Ensure every id attribute value is unique within the document.",
  },
  "bfsg-tabindex-positive": {
    id: "bfsg-tabindex-positive",
    severity: "error",
    wcag: "2.4.3 Focus Order (A)",
    en301549: "9.2.4.3",
    bfsg: "§ 3 Abs. 1 BFSGV (Tastaturbedienbarkeit)",
    title: "Positive tabindex disrupts natural keyboard focus order",
    remediation: 'Use tabindex="0" or "-1" and rely on logical DOM order instead of positive integers.',
  },
  "bfsg-aria-hidden-focusable": {
    id: "bfsg-aria-hidden-focusable",
    severity: "error",
    wcag: "4.1.2 Name, Role, Value / 2.4.3 Focus Order (A)",
    en301549: "9.4.1.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Fokus-Management)",
    title: 'Focusable interactive element has aria-hidden="true"',
    remediation: 'Remove aria-hidden="true" from interactive elements or add tabindex="-1" and disable interaction.',
  },
  "bfsg-aria-valid-role": {
    id: "bfsg-aria-valid-role",
    severity: "error",
    wcag: "4.1.2 Name, Role, Value (A)",
    en301549: "9.4.1.2",
    bfsg: "§ 3 Abs. 1 BFSGV (WAI-ARIA)",
    title: "Invalid or unknown WAI-ARIA role attribute",
    remediation: "Use a valid WAI-ARIA 1.2 role or a native semantic HTML element.",
  },
  "bfsg-autoplay-media": {
    id: "bfsg-autoplay-media",
    severity: "error",
    wcag: "1.4.2 Audio Control (A)",
    en301549: "9.1.4.2",
    bfsg: "§ 3 Abs. 1 BFSGV (Audiokontrolle)",
    title: "Autoplaying <audio>/<video> lacks muted or controls attribute",
    remediation: "Remove autoplay, or add both muted and controls so users can pause immediately.",
  },
  "bfsg-heading-order": {
    id: "bfsg-heading-order",
    severity: "warning",
    wcag: "1.3.1 Info & Relationships / 2.4.6 Headings (AA)",
    en301549: "9.1.3.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Struktur)",
    title: "Heading hierarchy skips levels (e.g. h1 directly to h3)",
    remediation: "Use sequential heading levels (h1 -> h2 -> h3) without skipping levels.",
  },
  "bfsg-table-headers": {
    id: "bfsg-table-headers",
    severity: "warning",
    wcag: "1.3.1 Info & Relationships (A)",
    en301549: "9.1.3.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Datentabellen)",
    title: "Data <table> missing <th> header cells",
    remediation: 'Add <th scope="col|row"> headers, or mark layout tables with role="presentation".',
  },
  "bfsg-skip-link": {
    id: "bfsg-skip-link",
    severity: "warning",
    wcag: "2.4.1 Bypass Blocks (A)",
    en301549: "9.2.4.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Navigation überspringen)",
    title: "Document with navigation lacks skip-to-content link or <main> landmark",
    remediation: 'Add a <a href="#main">Skip to main content</a> link and a <main id="main"> landmark.',
  },
  "bfsg-outline-none": {
    id: "bfsg-outline-none",
    severity: "error",
    wcag: "2.4.7 Focus Visible / 2.4.11 Focus Not Obscured (AA)",
    en301549: "9.2.4.7",
    bfsg: "§ 3 Abs. 1 BFSGV (Sichtbarer Fokus)",
    title: "CSS removes focus outline (outline: none/0) without visible fallback",
    remediation: "Preserve a >=2px high-contrast :focus-visible outline or box-shadow indicator.",
  },
  "bfsg-target-size-inline": {
    id: "bfsg-target-size-inline",
    severity: "warning",
    wcag: "2.5.8 Target Size Minimum 24×24px (WCAG 2.2 AA)",
    en301549: "9.2.5.8",
    bfsg: "§ 3 Abs. 1 BFSGV (WCAG 2.2 Klickflächen)",
    title: "Interactive control inline dimensions smaller than 24×24 CSS px",
    remediation: "Ensure interactive buttons, links, and inputs meet at least 24×24 CSS px target size.",
  },
  "bfsg-autocomplete-auth": {
    id: "bfsg-autocomplete-auth",
    severity: "warning",
    wcag: "1.3.5 Identify Input Purpose / 3.3.8 Accessible Authentication (WCAG 2.2 AA)",
    en301549: "9.1.3.5 / 9.3.3.8",
    bfsg: "§ 3 Abs. 1 BFSGV (WCAG 2.2 Authentifizierung)",
    title: "Auth/contact input missing autocomplete or blocks password-manager paste",
    remediation: 'Add autocomplete="email|current-password|tel" and never block onpaste on password inputs.',
  },
  "bfsg-statement-link": {
    id: "bfsg-statement-link",
    severity: "warning",
    wcag: "BFSG § 14 & Anlage 3 Statutory Accessibility Statement",
    en301549: "12.1 (Documentation)",
    bfsg: "§ 14 BFSG & Anlage 3 (Barrierefreiheitserklärung)",
    title: "Full HTML document missing Barrierefreiheitserklärung / Accessibility Statement link",
    remediation: 'Add a footer link to your statutory Accessibility Statement (e.g. /barrierefreiheit/ or /accessibility/).',
  },
  "bfsg-clickable-div": {
    id: "bfsg-clickable-div",
    severity: "error",
    wcag: "2.1.1 Keyboard / 4.1.2 Name, Role, Value (A)",
    en301549: "9.2.1.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Tastaturzugänglichkeit)",
    title: "Clickable <div> or <span> lacks keyboard access and interactive role",
    remediation: 'Replace with a native <button type="button">, or add role="button" and tabindex="0" with Enter/Space handlers.',
  },
  "bfsg-svg-accessible": {
    id: "bfsg-svg-accessible",
    severity: "warning",
    wcag: "1.1.1 Non-text Content (A)",
    en301549: "9.1.1.1",
    bfsg: "§ 3 Abs. 1 BFSGV (Grafik-Alternativtexte)",
    title: '<svg role="img"> missing accessible title or aria-label',
    remediation: 'Add <title> inside the <svg> or set aria-label="..." (or aria-hidden="true" if decorative).',
  },
};

export function neutralizeCsvCell(value) {
  const s = String(value ?? "");
  if (/^[\u0000-\u0020\u00A0\uFEFF\u200B-\u200F]*[=+\-@|]/.test(s)) {
    return "'" + s;
  }
  return s;
}

function lineColAt(source, index) {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < index; i++) {
    if (source.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, column: index - lastNl };
}

function maskHtmlCommentsAndScripts(source) {
  // Replace comment & script contents with spaces/newlines preserving exact byte offsets & line numbers
  return source
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, " "));
}

function parseAttributes(attrText) {
  const attrs = Object.create(null);
  const re = /([a-zA-Z0-9_:@.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)\}|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(attrText)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] ?? m[3] ?? m[4] ?? m[5] ?? "";
    attrs[key] = { present: true, value: val };
  }
  return attrs;
}

function stripTags(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function hasAccessibleName(attrs, innerHtml) {
  if (attrs["aria-label"]?.value.trim()) return true;
  if (attrs["aria-labelledby"]?.value.trim()) return true;
  if (attrs["title"]?.value.trim()) return true;
  if (stripTags(innerHtml).length > 0) return true;
  // Check child <img alt="non-empty"> or <svg aria-label="non-empty"> or <title>non-empty</title>
  if (/<img\b[^>]*\balt\s*=\s*(?:"[^"\s][^"]*"|'[^'\s][^']*')/i.test(innerHtml)) return true;
  if (/aria-label\s*=\s*(?:"[^"\s][^"]*"|'[^'\s][^']*')/i.test(innerHtml)) return true;
  if (/<title\b[^>]*>[^<\s][^<]*<\/title>/i.test(innerHtml)) return true;
  // Allow dynamic JSX/Vue/Twig/Liquid interpolation like {label}, {{ text }}, <?= ... ?>
  if (/\{\{[^}]+\}\}|\{[^}\s]+\}|<\?=/.test(innerHtml)) return true;
  return false;
}

export function auditContent(source, relFilePath, options = {}) {
  const checkStatement = options.checkStatement !== false;
  const findings = [];
  const masked = maskHtmlCommentsAndScripts(source);
  const isFullDoc = /<html\b/i.test(masked) || /<!doctype\s+html/i.test(masked);

  const pushFinding = (ruleId, index, detail, severityOverride) => {
    const spec = RULE_CATALOG[ruleId];
    const { line, column } = lineColAt(source, Math.max(0, index));
    findings.push({
      ruleId: spec.id,
      severity: severityOverride || spec.severity,
      file: relFilePath,
      line,
      column,
      wcag: spec.wcag,
      en301549: spec.en301549,
      bfsg: spec.bfsg,
      message: detail || spec.title,
      remediation: spec.remediation,
    });
  };

  // 1. bfsg-doc-lang & 2. bfsg-doc-title & 16. bfsg-skip-link & 20. bfsg-statement-link (full documents)
  if (isFullDoc) {
    const htmlMatch = /<html\b([^>]*)>/i.exec(masked);
    if (htmlMatch) {
      const attrs = parseAttributes(htmlMatch[1]);
      const langVal = (attrs.lang?.value || attrs["xml:lang"]?.value || "").trim();
      if (!langVal || !/^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(langVal)) {
        pushFinding("bfsg-doc-lang", htmlMatch.index, 'Document <html> element is missing a valid BCP 47 lang attribute (e.g. lang="de").');
      }
    }
    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(masked);
    if (!titleMatch || !stripTags(titleMatch[1])) {
      pushFinding("bfsg-doc-title", htmlMatch ? htmlMatch.index : 0, "Full HTML document is missing a non-empty <title> element.");
    }
    const hasNav = /<(?:nav|header)\b/i.test(masked);
    if (hasNav) {
      const hasMain = /<main\b|role\s*=\s*["']main["']/i.test(masked);
      const hasSkip = /<a\b[^>]*href\s*=\s*["']#(?:main|content|inhalt|skip)[^"']*["']/i.test(masked) || /skip[-_\s]?link/i.test(masked);
      if (!hasMain || !hasSkip) {
        const navMatch = /<(?:nav|header)\b/i.exec(masked);
        pushFinding(
          "bfsg-skip-link",
          navMatch ? navMatch.index : 0,
          !hasMain
            ? "Document with navigation is missing a <main> landmark."
            : 'Document with navigation is missing a skip-to-content link (e.g. <a href="#main">).'
        );
      }
    }
    if (checkStatement) {
      const hasStatement = /<a\b[^>]*href\s*=\s*["'][^"']*(?:barrierefrei|accessibility|a11y|bfsg-erklaerung|vpat)[^"']*["']|barrierefreiheitserkl[äa]rung|accessibility\s+statement/i.test(masked);
      if (!hasStatement) {
        const footerMatch = /<footer\b|<\/body>/i.exec(masked);
        pushFinding("bfsg-statement-link", footerMatch ? footerMatch.index : 0, "Full HTML document has no visible link to a Barrierefreiheitserklärung / Accessibility Statement (BFSG § 14).");
      }
    }
  }

  // 3. bfsg-viewport-zoom-block
  for (const m of masked.matchAll(/<meta\b([^>]*)>/gi)) {
    const attrs = parseAttributes(m[1]);
    if ((attrs.name?.value || "").toLowerCase() === "viewport") {
      const content = (attrs.content?.value || "").toLowerCase();
      const blocksUserScale = /user-scalable\s*=\s*(?:no|0|false)\b/.test(content);
      const maxScaleMatch = /maximum-scale\s*=\s*([0-9.]+)/.exec(content);
      const badMaxScale = maxScaleMatch && Number.parseFloat(maxScaleMatch[1]) < 2.0;
      if (blocksUserScale || badMaxScale) {
        pushFinding("bfsg-viewport-zoom-block", m.index, `Viewport meta restricts user zoom (${attrs.content?.value}).`);
      }
    }
  }

  // 4. bfsg-img-alt
  for (const m of masked.matchAll(/<img\b([^>]*)>/gi)) {
    const attrs = parseAttributes(m[1]);
    const decorative = attrs["aria-hidden"]?.value === "true" || attrs.role?.value === "presentation" || attrs.role?.value === "none";
    if (!attrs.alt?.present && !decorative) {
      pushFinding("bfsg-img-alt", m.index, '<img> element is missing an alt attribute (use alt="" only for purely decorative images).');
    }
  }

  // Collect all <label for="..."> IDs and wrapped <label> spans
  const labeledIds = new Set();
  for (const m of masked.matchAll(/<label\b([^>]*)>/gi)) {
    const attrs = parseAttributes(m[1]);
    const forVal = (attrs.for?.value || attrs.htmlfor?.value || "").trim();
    if (forVal) labeledIds.add(forVal);
  }
  const wrappedLabelRanges = [];
  for (const m of masked.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/gi)) {
    wrappedLabelRanges.push([m.index, m.index + m[0].length]);
  }
  const inWrappedLabel = (idx) => wrappedLabelRanges.some(([s, e]) => idx >= s && idx <= e);

  // 5. bfsg-form-label & 19. bfsg-autocomplete-auth
  for (const m of masked.matchAll(/<(input|select|textarea)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttributes(m[2]);
    const inputType = (attrs.type?.value || "text").toLowerCase();
    if (tag === "input" && INPUT_NO_LABEL_TYPES.has(inputType)) continue;
    if (attrs["aria-hidden"]?.value === "true") {
      pushFinding("bfsg-aria-hidden-focusable", m.index, `<${tag}> is focusable yet marked aria-hidden="true".`);
    }
    const idVal = (attrs.id?.value || "").trim();
    const hasLabel =
      (idVal && labeledIds.has(idVal)) ||
      inWrappedLabel(m.index) ||
      Boolean(attrs["aria-label"]?.value.trim()) ||
      Boolean(attrs["aria-labelledby"]?.value.trim()) ||
      Boolean(attrs.title?.value.trim());
    if (!hasLabel) {
      pushFinding("bfsg-form-label", m.index, `<${tag}${tag === "input" ? ` type="${inputType}"` : ""}> lacks a programmatic <label>, aria-label, or aria-labelledby.`);
    }
    if (tag === "input" && AUTH_INPUT_TYPES.has(inputType)) {
      const blocksPaste = /return\s+false|preventdefault/i.test(attrs.onpaste?.value || "");
      const hasAutocomplete = Boolean((attrs.autocomplete?.value || "").trim()) && (attrs.autocomplete?.value || "").toLowerCase() !== "off";
      if (blocksPaste) {
        pushFinding("bfsg-autocomplete-auth", m.index, `<input type="${inputType}"> blocks paste via onpaste (violates WCAG 2.2 SC 3.3.8 Accessible Authentication).`, "error");
      } else if (!hasAutocomplete) {
        pushFinding("bfsg-autocomplete-auth", m.index, `<input type="${inputType}"> is missing a valid autocomplete attribute (WCAG 1.3.5 / 3.3.8).`);
      }
    }
  }

  // 6. bfsg-button-name
  for (const m of masked.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)) {
    const attrs = parseAttributes(m[1]);
    if (!hasAccessibleName(attrs, m[2])) {
      pushFinding("bfsg-button-name", m.index, "<button> has no accessible text, aria-label, or labeled icon.");
    }
  }

  // 7. bfsg-link-name
  for (const m of masked.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = parseAttributes(m[1]);
    if (!attrs.href?.present) continue;
    if (!hasAccessibleName(attrs, m[2])) {
      pushFinding("bfsg-link-name", m.index, '<a href="..."> has no accessible text or aria-label.');
    } else if (!attrs["aria-label"]?.value.trim() && !attrs["aria-labelledby"]?.value.trim()) {
      const cleanText = stripTags(m[2]).toLowerCase();
      if (GENERIC_LINK_TEXTS.has(cleanText)) {
        pushFinding("bfsg-link-name", m.index, `Link uses generic non-descriptive text "${cleanText}".`, "warning");
      }
    }
  }

  // 8. bfsg-iframe-title
  for (const m of masked.matchAll(/<iframe\b([^>]*)>/gi)) {
    const attrs = parseAttributes(m[1]);
    if (attrs["aria-hidden"]?.value === "true") continue;
    if (!attrs.title?.value.trim()) {
      pushFinding("bfsg-iframe-title", m.index, "<iframe> is missing a descriptive title attribute.");
    }
  }

  // 9. bfsg-duplicate-id, 10. bfsg-tabindex-positive, 11. bfsg-aria-hidden-focusable, 12. bfsg-aria-valid-role, 18. bfsg-target-size-inline, 21. bfsg-clickable-div
  const seenIds = new Map();
  for (const m of masked.matchAll(/<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttributes(m[2]);

    // Duplicate static ID
    const idVal = (attrs.id?.value || "").trim();
    if (idVal && !/[{}$]/.test(idVal)) {
      if (seenIds.has(idVal)) {
        pushFinding("bfsg-duplicate-id", m.index, `Duplicate id="${idVal}" (first defined at line ${seenIds.get(idVal)}).`);
      } else {
        seenIds.set(idVal, lineColAt(source, m.index).line);
      }
    }

    // Positive tabindex
    if (attrs.tabindex?.present) {
      const ti = Number.parseInt(attrs.tabindex.value, 10);
      if (Number.isFinite(ti) && ti > 0) {
        pushFinding("bfsg-tabindex-positive", m.index, `<${tag} tabindex="${ti}"> uses a positive tabindex which breaks keyboard navigation order.`);
      }
    }

    // aria-hidden="true" on focusable elements (non-form tags handled here; form tags checked above)
    if (attrs["aria-hidden"]?.value === "true" && !["input", "select", "textarea"].includes(tag)) {
      const isNativeFocusable = tag === "button" || (tag === "a" && attrs.href?.present);
      const isTabFocusable = attrs.tabindex?.present && Number.parseInt(attrs.tabindex.value, 10) >= 0;
      if (isNativeFocusable || isTabFocusable) {
        pushFinding("bfsg-aria-hidden-focusable", m.index, `Focusable <${tag}> must not have aria-hidden="true".`);
      }
    }

    // Invalid WAI-ARIA role
    if (attrs.role?.present) {
      const rawRole = attrs.role.value.trim();
      if (rawRole && !/[{}$]/.test(rawRole)) {
        const roles = rawRole.split(/\s+/).filter(Boolean);
        const invalid = roles.filter((r) => !VALID_ARIA_ROLES.has(r.toLowerCase()));
        if (invalid.length > 0) {
          pushFinding("bfsg-aria-valid-role", m.index, `<${tag} role="${rawRole}"> uses invalid WAI-ARIA role(s): ${invalid.join(", ")}.`);
        }
      }
    }

    // Target size inline (< 24px on interactive controls — WCAG 2.2 SC 2.5.8)
    if (["button", "a", "input"].includes(tag) && attrs.style?.value) {
      const st = attrs.style.value;
      const wMatch = /(?:^|;)\s*width\s*:\s*([0-9.]+)\s*px\b/i.exec(st);
      const hMatch = /(?:^|;)\s*height\s*:\s*([0-9.]+)\s*px\b/i.exec(st);
      const wPx = wMatch ? Number.parseFloat(wMatch[1]) : null;
      const hPx = hMatch ? Number.parseFloat(hMatch[1]) : null;
      if ((wPx !== null && wPx > 0 && wPx < 24) || (hPx !== null && hPx > 0 && hPx < 24)) {
        pushFinding("bfsg-target-size-inline", m.index, `Interactive <${tag}> has inline dimension < 24px (${st.trim()}) violating WCAG 2.2 SC 2.5.8.`);
      }
    }

    // Inline outline:none on interactive elements
    if (attrs.style?.value && /outline\s*:\s*(?:none|0)\b/i.test(attrs.style.value)) {
      pushFinding("bfsg-outline-none", m.index, `<${tag}> inline style removes focus outline (${attrs.style.value.trim()}).`);
    }

    // Clickable div/span without keyboard/role support
    if ((tag === "div" || tag === "span") && (attrs.onclick?.present || attrs["@click"]?.present || attrs["v-on:click"]?.present)) {
      const role = (attrs.role?.value || "").toLowerCase();
      const hasInteractiveRole = role === "button" || role === "link" || role === "tab" || role === "menuitem";
      const hasKeyboardFocus = attrs.tabindex?.present && Number.parseInt(attrs.tabindex.value, 10) >= 0;
      if (!hasInteractiveRole || !hasKeyboardFocus) {
        pushFinding("bfsg-clickable-div", m.index, `Clickable <${tag}> lacks interactive role="button" and/or tabindex="0" keyboard support.`);
      }
    }
  }

  // 13. bfsg-autoplay-media
  for (const m of masked.matchAll(/<(audio|video)\b([^>]*)>/gi)) {
    const tag = m[1].toLowerCase();
    const attrs = parseAttributes(m[2]);
    if (attrs.autoplay?.present && !attrs.muted?.present && !attrs.controls?.present) {
      pushFinding("bfsg-autoplay-media", m.index, `<${tag} autoplay> lacks muted and controls attributes (WCAG 1.4.2).`);
    }
  }

  // 14. bfsg-heading-order
  let prevHeading = 0;
  for (const m of masked.matchAll(/<h([1-6])\b[^>]*>/gi)) {
    const level = Number.parseInt(m[1], 10);
    if (prevHeading > 0 && level > prevHeading + 1) {
      pushFinding("bfsg-heading-order", m.index, `Heading skips from <h${prevHeading}> directly to <h${level}>.`);
    }
    prevHeading = level;
  }

  // 15. bfsg-table-headers
  for (const m of masked.matchAll(/<table\b([^>]*)>([\s\S]*?)<\/table>/gi)) {
    const attrs = parseAttributes(m[1]);
    const role = (attrs.role?.value || "").toLowerCase();
    if (role === "presentation" || role === "none") continue;
    if (!/<th\b/i.test(m[2])) {
      pushFinding("bfsg-table-headers", m.index, "Data <table> contains no <th> header cells.");
    }
  }

  // 17. bfsg-outline-none inside <style> blocks
  for (const m of masked.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    const css = m[1];
    const focusRuleRe = /([^{}]*:focus(?:-within)?[^{}]*)\{([^}]*)\}/gi;
    let fm;
    while ((fm = focusRuleRe.exec(css)) !== null) {
      const body = fm[2];
      if (/outline\s*:\s*(?:none|0)\b/i.test(body) && !/box-shadow\s*:\s*(?!none|0\b)|border-color|outline-offset/i.test(body)) {
        pushFinding("bfsg-outline-none", m.index + fm.index, `CSS rule "${fm[1].trim()}" removes focus outline without a visible focus fallback.`);
      }
    }
  }

  // 22. bfsg-svg-accessible
  for (const m of masked.matchAll(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/gi)) {
    const attrs = parseAttributes(m[1]);
    if (attrs["aria-hidden"]?.value === "true") continue;
    if ((attrs.role?.value || "").toLowerCase() === "img") {
      const hasTitle = /<title\b[^>]*>[^<\s][^<]*<\/title>/i.test(m[2]);
      const hasAria = Boolean(attrs["aria-label"]?.value.trim() || attrs["aria-labelledby"]?.value.trim());
      if (!hasTitle && !hasAria) {
        pushFinding("bfsg-svg-accessible", m.index, '<svg role="img"> is missing <title>, aria-label, or aria-labelledby.');
      }
    }
  }

  findings.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.column - b.column || a.ruleId.localeCompare(b.ruleId));
  return findings;
}

function collectFiles(targetPath, rootReal, excludes, outFiles) {
  if (outFiles.length >= MAX_FILES) return;
  const stat = fs.lstatSync(targetPath);
  if (stat.isSymbolicLink()) {
    const real = fs.realpathSync(targetPath);
    if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
      throw new Error(`Security violation: symlink escapes workspace root (${targetPath})`);
    }
    return; // Never follow symlinks to avoid cycles/escape
  }
  const real = fs.realpathSync(targetPath);
  if (real !== rootReal && !real.startsWith(rootReal + path.sep)) {
    throw new Error(`Security violation: path escapes workspace root (${targetPath})`);
  }
  if (stat.isFile()) {
    const ext = path.extname(targetPath).toLowerCase();
    if (SUPPORTED_EXTENSIONS.has(ext) && stat.size <= MAX_FILE_BYTES) {
      outFiles.push(real);
    }
    return;
  }
  if (stat.isDirectory()) {
    const entries = fs.readdirSync(targetPath).sort();
    for (const entry of entries) {
      if (excludes.has(entry)) continue;
      collectFiles(path.join(targetPath, entry), rootReal, excludes, outFiles);
      if (outFiles.length >= MAX_FILES) break;
    }
  }
}

export function scanPath(targetInput, options = {}) {
  const workspaceRoot = fs.realpathSync(options.workspaceRoot || process.cwd());
  const resolvedTarget = path.resolve(workspaceRoot, targetInput || ".");
  if (!fs.existsSync(resolvedTarget)) {
    throw new Error(`Scan target does not exist: ${targetInput}`);
  }
  const targetReal = fs.realpathSync(resolvedTarget);
  if (targetReal !== workspaceRoot && !targetReal.startsWith(workspaceRoot + path.sep)) {
    throw new Error(`Security violation: target path escapes workspace root (${targetInput})`);
  }

  const excludes = new Set(DEFAULT_EXCLUDES);
  if (options.exclude) {
    for (const tok of String(options.exclude).split(",")) {
      const clean = tok.trim();
      if (clean) excludes.add(clean);
    }
  }

  const files = [];
  collectFiles(targetReal, workspaceRoot, excludes, files);

  const allFindings = [];
  for (const absFile of files) {
    const rel = path.relative(workspaceRoot, absFile).split(path.sep).join("/");
    const content = fs.readFileSync(absFile, "utf8");
    allFindings.push(...auditContent(content, rel, { checkStatement: options.checkStatement }));
  }

  const errorCount = allFindings.filter((f) => f.severity === "error").length;
  const warningCount = allFindings.filter((f) => f.severity === "warning").length;
  const score = Math.max(0, 100 - errorCount * 8 - warningCount * 3);
  const failOn = String(options.failOn || "error").toLowerCase();
  const shouldFail =
    (failOn === "error" && errorCount > 0) ||
    (failOn === "warning" && (errorCount > 0 || warningCount > 0));

  const canonicalPayload = JSON.stringify({
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    filesScanned: files.length,
    errorCount,
    warningCount,
    score,
    findings: allFindings,
  });
  const reportSha256 = crypto.createHash("sha256").update(canonicalPayload, "utf8").digest("hex");

  return {
    tool: TOOL_NAME,
    version: TOOL_VERSION,
    generatedAtUtc: new Date().toISOString(),
    status: shouldFail ? "fail" : "pass",
    failOn,
    filesScanned: files.length,
    errorCount,
    warningCount,
    totalFindings: allFindings.length,
    score,
    reportSha256,
    findings: allFindings,
  };
}
