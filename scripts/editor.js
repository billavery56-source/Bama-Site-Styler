const SITE_STORAGE_KEY = "siteStylesByHost";
const GLOBAL_LAYOUT_KEY = "bssGlobalLayout";
const BACKUP_FILE_PREFIX = "bama-site-styler-backup";
const CONTENT_SCRIPT_FILE = "scripts/content.js";
const ELEMENT_PICKER_SCRIPT_FILE = "scripts/element-picker.js";

const BUILTIN_SECTION_DEFS = [
  { id: "backgrounds", defaultLabel: "Background Settings", note: "Put only background-related CSS here.", helpKey: "backgrounds" },
  { id: "fonts", defaultLabel: "Font Settings", note: "Put only font-related CSS here.", helpKey: "fonts" },
  { id: "fontColors", defaultLabel: "Font Color Settings", note: "Put text color CSS here.", helpKey: "fontColors" },
  { id: "sizes", defaultLabel: "Sizes / Spacing", note: "Put width / height / margin / padding CSS here.", helpKey: "sizes" },
  { id: "images", defaultLabel: "Image Settings", note: "Put image-related CSS here.", helpKey: "images" },
  { id: "icons", defaultLabel: "New Icons", note: "Put icon-related CSS here.", helpKey: "icons" },
  { id: "cssMisc", defaultLabel: "Misc CSS", note: "Put miscellaneous CSS here.", helpKey: "cssMisc" }
];

const BUILTIN_IDS = new Set(BUILTIN_SECTION_DEFS.map(section => section.id));

const SECTION_META = {
  siteSettings: {
    title: "1: Site Settings",
    desc: "Match this site and control general behavior.",
    panel: "siteSettings",
    helpKey: "siteSettings"
  },
  siteScript: {
    title: "3: Site Script",
    desc: "Run optional JavaScript on this site. Use $() for the built-in jQuery-style helper.",
    panel: "siteScript",
    helpKey: "siteScript"
  },
  textRules: {
    title: "4: Text Match Rules",
    desc: "Rules that match inner text using selector + regex + CSS declarations.",
    panel: "textRules",
    helpKey: "textRules"
  },
  notes: {
    title: "5: Notes",
    desc: "Site-wide notes now live in Site Settings.",
    panel: "notes",
    helpKey: "notes"
  }
};

const HELP_CONTENT = {
  siteSettings: `<h3>Site Settings</h3><p>This section is for general site controls and site-wide notes.</p>`,
  backgrounds: `<h3>Background Settings</h3><pre>body {\n  background: #050505 !important;\n}</pre>`,
  fonts: `<h3>Font Settings</h3><pre>body {\n  font-size: 18px !important;\n}</pre>`,
  fontColors: `<h3>Font Color Settings</h3><pre>a {\n  color: #07beff !important;\n}</pre>`,
  sizes: `<h3>Sizes / Spacing</h3><pre>.box {\n  padding: 18px !important;\n}</pre>`,
  images: `<h3>Image Settings</h3><pre>img {\n  border-radius: 10px !important;\n}</pre>`,
  icons: `<h3>New Icons</h3><pre>.status-ok::before {\n  content: "✔ ";\n  color: #00b050 !important;\n}</pre>`,
  cssMisc: `<h3>Misc CSS</h3><pre>.my-rule {\n  outline: 1px solid #ff8c00 !important;\n}</pre>`,
  customCss: `<h3>Custom CSS Section</h3><p>This is your own custom CSS bucket.</p>`,
  textRules: `<h3>Text Match Rules</h3><pre>b | ,\\\\s\\\\d{4}$ | color:#07beff !important;</pre>`,
  notes: `<h3>Site-wide Notes</h3><p>General notes now live inside 1: Site Settings. Section-specific notes are on the Notes button beside Autocomplete.</p>`
};

const HEX_REGEX_GLOBAL = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;

const els = {
  hostPill: document.getElementById("hostPill"),
  enabledToggle: document.getElementById("enabledToggle"),
  livePreviewToggle: document.getElementById("livePreviewToggle"),
  autoApplyToggle: document.getElementById("autoApplyToggle"),
  scriptEnabledToggle: document.getElementById("scriptEnabledToggle"),
  scriptUseDollarToggle: document.getElementById("scriptUseDollarToggle"),
  scriptWatchDomToggle: document.getElementById("scriptWatchDomToggle"),

  saveLayoutBtn: document.getElementById("saveLayoutBtn"),
  saveSiteBtn: document.getElementById("saveSiteBtn"),
  applyBtn: document.getElementById("applyBtn"),
  clearBtn: document.getElementById("clearBtn"),
  reloadBtn: document.getElementById("reloadBtn"),
  manageSectionsBtn: document.getElementById("manageSectionsBtn"),

  exportBackupBtn: document.getElementById("exportBackupBtn"),
  importBackupBtn: document.getElementById("importBackupBtn"),
  importBackupInput: document.getElementById("importBackupInput"),

  helpBtn: document.getElementById("helpBtn"),
  closeHelpBtn: document.getElementById("closeHelpBtn"),
  helpModal: document.getElementById("helpModal"),
  helpContent: document.getElementById("helpContent"),

  manageSectionsModal: document.getElementById("manageSectionsModal"),
  closeManageSectionsBtn: document.getElementById("closeManageSectionsBtn"),
  addSectionBtn: document.getElementById("addSectionBtn"),
  sectionsManagerList: document.getElementById("sectionsManagerList"),

  sectionNotesBtn: document.getElementById("sectionNotesBtn"),
  sectionNotesModal: document.getElementById("sectionNotesModal"),
  closeSectionNotesBtn: document.getElementById("closeSectionNotesBtn"),
  sectionNotesTitle: document.getElementById("sectionNotesTitle"),
  sectionNotesInput: document.getElementById("sectionNotesInput"),
  saveSectionNotesBtn: document.getElementById("saveSectionNotesBtn"),

  pickElementBtn: document.getElementById("pickElementBtn"),

  status: document.getElementById("status"),
  sectionTitle: document.getElementById("sectionTitle"),
  sectionDesc: document.getElementById("sectionDesc"),
  sectionNav: document.getElementById("sectionNav"),

  hostnameInput: document.getElementById("hostnameInput"),
  urlInput: document.getElementById("urlInput"),
  siteSummary: document.getElementById("siteSummary"),
  urlMatchesInput: document.getElementById("urlMatchesInput"),
  urlMatchLineInput: document.getElementById("urlMatchLineInput"),
  addUrlMatchBtn: document.getElementById("addUrlMatchBtn"),
  addCurrentUrlMatchBtn: document.getElementById("addCurrentUrlMatchBtn"),
  removeUrlMatchBtn: document.getElementById("removeUrlMatchBtn"),
  clearUrlMatchesBtn: document.getElementById("clearUrlMatchesBtn"),
  notesInput: document.getElementById("notesInput"),

  codeEditorMount: document.getElementById("codeEditorMount"),
  siteScriptEditorMount: document.getElementById("siteScriptEditorMount"),
  textRulesEditorMount: document.getElementById("textRulesEditorMount"),

  sortSelectionBtn: document.getElementById("sortSelectionBtn"),
  autocompleteBtn: document.getElementById("autocompleteBtn"),
  sortTextRulesBtn: document.getElementById("sortTextRulesBtn"),
  scriptExampleBtn: document.getElementById("scriptExampleBtn"),
  scriptClearBtn: document.getElementById("scriptClearBtn"),

  sectionPanels: Array.from(document.querySelectorAll(".editor-section"))
};

let currentHost = "";
let linkedTabId = null;
let currentSection = "siteSettings";
let cssGroupExpanded = true;
let draggedSectionId = null;
let dirtyLayout = false;
let dirtySite = false;
let autoApplyTimer = null;
let livePreviewTimer = null;
let isAutoApplying = false;
let activeEditorKind = "code";
let isPickingElement = false;

let codeEditor = null;
let siteScriptEditor = null;
let textRulesEditor = null;
let colorMarks = [];

const globalLayout = {
  sections: [],
  templateCssBySection: {},
  templateSectionNotes: {},
  templateTextRules: "",
  templateDomScript: "",
  templateScriptEnabled: false,
  templateScriptUseDollar: true,
  templateScriptWatchDom: true
};

const siteData = {
  enabled: true,
  livePreview: true,
  autoApply: false,
  siteSummary: "",
  urlMatches: "",
  cssBySection: {},
  sectionNotes: {},
  textRules: "",
  domScript: "",
  scriptEnabled: false,
  scriptUseDollar: true,
  scriptWatchDom: true,
  notes: ""
};

function setStatus(message) {
  if (els.status) {
    els.status.textContent = message;
  }
}

function markLayoutDirty() {
  dirtyLayout = true;
  if (!isAutoApplying) setStatus("Layout changed. Click Save Layout.");
}

function updateSaveSiteButtonState() {
  if (!els.saveSiteBtn) return;
  els.saveSiteBtn.classList.toggle("unsaved", dirtySite);
  els.saveSiteBtn.textContent = dirtySite ? "Save This Site *" : "Save This Site";
}

function markSiteDirty() {
  dirtySite = true;
  updateSaveSiteButtonState();
  if (!isAutoApplying) setStatus("Site changed. Click Save This Site.");
}

function clearDirtyFlagsAfterLoad() {
  dirtyLayout = false;
  dirtySite = false;
  updateSaveSiteButtonState();
}

function getQueryParams() {
  const params = new URLSearchParams(location.search);
  return {
    host: params.get("host") || "",
    tabId: params.get("tabId") || ""
  };
}

function safeHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

const RESTRICTED_WEB_HOSTS = new Set([
  "chrome.google.com",
  "chromewebstore.google.com"
]);

function isRestrictedWebHost(url) {
  const host = safeHostname(url).toLowerCase();
  return RESTRICTED_WEB_HOSTS.has(host);
}

function isInjectableUrl(url) {
  return /^https?:\/\//i.test(String(url || "")) && !isRestrictedWebHost(url);
}

function isExpectedInjectionBlock(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return (
    msg.includes("extensions gallery cannot be scripted") ||
    msg.includes("cannot access contents of url") ||
    msg.includes("cannot be scripted")
  );
}

function normalizeMatchLine(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";

  try {
    const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
    const host = String(parsed.hostname || "").trim().toLowerCase();
    const path = String(parsed.pathname || "").trim();

    if (!host) return raw.toLowerCase();
    if (path && path !== "/") return `${host}${path}`.replace(/\/+$/, "");
    return host;
  } catch {
    return raw.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
  }
}

function normalizeUrlMatchesText(value) {
  const seen = new Set();
  return String(value || "")
    .split(/\r?\n|,/)
    .map(normalizeMatchLine)
    .filter(Boolean)
    .filter(item => {
      if (seen.has(item)) return false;
      seen.add(item);
      return true;
    })
    .join("\n");
}


function setUrlMatchesText(value, shouldAutoApply = true) {
  const normalized = normalizeUrlMatchesText(value);
  siteData.urlMatches = normalized;
  if (els.urlMatchesInput) els.urlMatchesInput.value = normalized;
  markSiteDirty();
  if (shouldAutoApply) scheduleAutoApply();
}

function addUrlMatchEntry(value) {
  const entry = normalizeMatchLine(value);
  if (!entry) return;

  const current = normalizeUrlMatchesText(els.urlMatchesInput?.value || siteData.urlMatches || "");
  const lines = current ? current.split(/\r?\n/).map(line => line.trim()).filter(Boolean) : [];
  if (!lines.includes(entry)) lines.push(entry);

  setUrlMatchesText(lines.join("\n"));
  if (els.urlMatchLineInput) {
    els.urlMatchLineInput.value = "";
    els.urlMatchLineInput.focus();
  }
}

function removeSelectedUrlMatchLine() {
  if (!els.urlMatchesInput) return;

  const textarea = els.urlMatchesInput;
  const text = textarea.value || "";
  const start = textarea.selectionStart ?? 0;
  const end = textarea.selectionEnd ?? start;
  const lines = text.split(/\r?\n/);

  let pos = 0;
  const keep = [];
  let removedAny = false;

  for (const line of lines) {
    const lineStart = pos;
    const lineEnd = pos + line.length;
    const touchesSelection = end > lineStart && start <= lineEnd;
    const isCursorLine = start === end && start >= lineStart && start <= lineEnd;

    if (touchesSelection || isCursorLine) {
      removedAny = true;
    } else {
      keep.push(line);
    }

    pos = lineEnd + 1;
  }

  if (!removedAny && lines.length) keep.pop();
  setUrlMatchesText(keep.join("\n"));
  textarea.focus();
}

function getSiteMatchEntries() {
  return normalizeUrlMatchesText(siteData.urlMatches)
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
}

function tabMatchesEntry(tab, entry) {
  const url = String(tab?.url || "");
  const tabHost = safeHostname(url).toLowerCase();
  const normalized = normalizeMatchLine(entry);
  if (!tabHost || !normalized) return false;

  if (normalized.includes("*")) {
    const escaped = normalized.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${escaped}$`, "i").test(tabHost);
  }

  if (normalized.includes("/")) {
    const normalizedUrl = url.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    return normalizedUrl === normalized || normalizedUrl.startsWith(`${normalized}/`);
  }

  return tabHost === normalized;
}

function isTabUsable(tab) {
  return !!(tab && tab.id && tab.url && isInjectableUrl(tab.url));
}

function isHostMatch(tab, host) {
  if (!tab || !host) return false;
  const tabHost = safeHostname(tab.url).toLowerCase();
  const mainHost = String(host || "").toLowerCase();
  if (tabHost === mainHost) return true;
  return getSiteMatchEntries().some(entry => tabMatchesEntry(tab, entry));
}

function updateLinkedUrlField(tab) {
  if (!els.urlInput) return;
  els.urlInput.value = tab?.url || "(No tab linked right now)";
}

async function getTabById(tabId) {
  if (!tabId) return null;
  try {
    return await chrome.tabs.get(Number(tabId));
  } catch {
    return null;
  }
}

async function getActiveTab() {
  try {
    const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs[0] || null;
  } catch {
    return null;
  }
}

async function findBestCurrentTab(host) {
  const tabs = await chrome.tabs.query({});
  return tabs.find(tab => {
    try {
      return isHostMatch(tab, host);
    } catch {
      return false;
    }
  }) || null;
}

async function refreshLinkedTabContext(preferActive = true) {
  let chosen = null;

  if (linkedTabId) {
    const existing = await getTabById(linkedTabId);
    if (isTabUsable(existing) && isHostMatch(existing, currentHost)) {
      chosen = existing;
    }
  }

  if (!chosen && preferActive) {
    const active = await getActiveTab();
    if (isTabUsable(active) && isHostMatch(active, currentHost)) {
      chosen = active;
    }
  }

  if (!chosen && currentHost) {
    const byHost = await findBestCurrentTab(currentHost);
    if (isTabUsable(byHost)) {
      chosen = byHost;
    }
  }

  if (!chosen && preferActive) {
    const active = await getActiveTab();
    if (isTabUsable(active)) {
      const activeHost = safeHostname(active.url);
      if (activeHost && activeHost === currentHost) {
        chosen = active;
      }
    }
  }

  linkedTabId = chosen?.id ?? null;
  updateLinkedUrlField(chosen);
  return chosen;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function sanitizeLegacyCorruption(text) {
  if (!text) return "";
  return String(text)
    .replace(/"?tok-(selector|prop|value|brace|comment|atrule|string|number|regex)"?>/g, "")
    .replace(/<\/span>/g, "")
    .replace(/<span class="[^"]+">/g, "");
}

function makeDefaultLayoutSections() {
  return BUILTIN_SECTION_DEFS.map(def => ({
    id: def.id,
    label: def.defaultLabel,
    type: "builtin"
  }));
}

function normalizeLayoutSections(rawSections) {
  const incoming = Array.isArray(rawSections) ? rawSections : [];
  const cleaned = incoming
    .map(section => ({
      id: String(section?.id || "").trim(),
      label: String(section?.label || "").trim(),
      type: section?.type === "custom" ? "custom" : "builtin"
    }))
    .filter(section => section.id);

  const seen = new Set();
  const result = [];

  for (const section of cleaned) {
    if (seen.has(section.id)) continue;

    if (BUILTIN_IDS.has(section.id)) {
      const def = BUILTIN_SECTION_DEFS.find(item => item.id === section.id);
      result.push({
        id: section.id,
        label: section.label || def.defaultLabel,
        type: "builtin"
      });
      seen.add(section.id);
    } else if (section.type === "custom") {
      result.push({
        id: section.id,
        label: section.label || "Custom Section",
        type: "custom"
      });
      seen.add(section.id);
    }
  }

  for (const def of BUILTIN_SECTION_DEFS) {
    if (!seen.has(def.id)) {
      result.push({
        id: def.id,
        label: def.defaultLabel,
        type: "builtin"
      });
    }
  }

  return result;
}

function normalizeTemplateCssBySection(rawCssBySection, sections) {
  const result = {};
  const source = rawCssBySection && typeof rawCssBySection === "object" ? rawCssBySection : {};

  for (const section of sections) {
    result[section.id] = sanitizeLegacyCorruption(source[section.id] || "");
  }

  return result;
}

function normalizeTemplateSectionNotes(rawNotes, sections) {
  const result = {};
  const source = rawNotes && typeof rawNotes === "object" ? rawNotes : {};

  for (const section of sections) {
    result[section.id] = source[section.id] || "";
  }

  return result;
}

function normalizeLayoutRecord(globalStored, firstSiteRecord = null) {
  const sections = globalStored && Array.isArray(globalStored.sections)
    ? normalizeLayoutSections(globalStored.sections)
    : firstSiteRecord && Array.isArray(firstSiteRecord.sections)
      ? normalizeLayoutSections(firstSiteRecord.sections)
      : makeDefaultLayoutSections();

  return {
    sections,
    templateCssBySection: normalizeTemplateCssBySection(globalStored?.templateCssBySection, sections),
    templateSectionNotes: normalizeTemplateSectionNotes(globalStored?.templateSectionNotes, sections),
    templateTextRules: sanitizeLegacyCorruption(globalStored?.templateTextRules || ""),
    templateDomScript: sanitizeLegacyCorruption(globalStored?.templateDomScript || ""),
    templateScriptEnabled: globalStored?.templateScriptEnabled === true,
    templateScriptUseDollar: globalStored?.templateScriptUseDollar !== false,
    templateScriptWatchDom: globalStored?.templateScriptWatchDom !== false
  };
}

function normalizeSiteRecord(storedSite) {
  const record = storedSite || {};
  const cssBySection = {};
  const sectionNotes = {};

  if (record.cssBySection && typeof record.cssBySection === "object") {
    for (const [key, value] of Object.entries(record.cssBySection)) {
      cssBySection[key] = sanitizeLegacyCorruption(value || "");
    }
  } else if (Array.isArray(record.sections)) {
    for (const section of record.sections) {
      if (section?.id) {
        cssBySection[String(section.id)] = sanitizeLegacyCorruption(section.css || "");
      }
    }
  } else {
    cssBySection.backgrounds = sanitizeLegacyCorruption(record.backgrounds || "");
    cssBySection.fonts = sanitizeLegacyCorruption(record.fonts || "");
    cssBySection.fontColors = sanitizeLegacyCorruption(record.fontColors || "");
    cssBySection.sizes = sanitizeLegacyCorruption(record.sizes || "");
    cssBySection.images = sanitizeLegacyCorruption(record.images || "");
    cssBySection.icons = sanitizeLegacyCorruption(record.icons || "");
    cssBySection.cssMisc = sanitizeLegacyCorruption(record.cssMisc || "");
  }

  if (record.sectionNotes && typeof record.sectionNotes === "object") {
    for (const [key, value] of Object.entries(record.sectionNotes)) {
      sectionNotes[key] = value || "";
    }
  }

  return {
    enabled: record.enabled !== false,
    livePreview: record.livePreview !== false,
    autoApply: record.autoApply === true,
    siteSummary: record.siteSummary || "",
    urlMatches: normalizeUrlMatchesText(record.urlMatches || record.linkedUrls || record.extraHosts || ""),
    cssBySection,
    sectionNotes,
    textRules: sanitizeLegacyCorruption(record.textRules || ""),
    domScript: sanitizeLegacyCorruption(record.domScript || ""),
    scriptEnabled: record.scriptEnabled === true,
    scriptUseDollar: record.scriptUseDollar !== false,
    scriptWatchDom: record.scriptWatchDom !== false,
    notes: record.notes || ""
  };
}

function getSectionById(sectionId) {
  return globalLayout.sections.find(section => section.id === sectionId) || null;
}

function getSectionNote(sectionId) {
  const builtin = BUILTIN_SECTION_DEFS.find(section => section.id === sectionId);
  if (builtin) return builtin.note;
  return "Put CSS for this custom section here.";
}

function getHelpKeyForCurrentSection() {
  if (SECTION_META[currentSection]?.helpKey) return SECTION_META[currentSection].helpKey;
  const section = getSectionById(currentSection);
  if (!section) return "siteSettings";
  return section.type === "custom" ? "customCss" : section.id;
}

function sectionHasNotes(sectionId) {
  return !!String(siteData.sectionNotes?.[sectionId] || "").trim();
}

function buildSidebar() {
  if (!els.sectionNav) return;

  const cssChildren = globalLayout.sections.map(section => {
    const activeClass = currentSection === section.id ? " active" : "";
    const noteDot = sectionHasNotes(section.id)
      ? `<span class="section-note-dot" title="Has notes"></span>`
      : "";

    return `
      <button class="section-btn sub-btn${activeClass}" data-section="${escapeHtml(section.id)}">
        <span class="section-label-line">
          <span>${escapeHtml(section.label)}</span>
          ${noteDot}
        </span>
      </button>
    `;
  }).join("");

  els.sectionNav.innerHTML = `
    <button class="section-btn${currentSection === "siteSettings" ? " active" : ""}" data-section="siteSettings">
      1: Site Settings
    </button>

    <button class="section-btn section-parent" id="cssGroupBtn" aria-expanded="${cssGroupExpanded ? "true" : "false"}">
      <span>2: CSS Sections</span>
      <span class="chev">${cssGroupExpanded ? "▾" : "▸"}</span>
    </button>

    <div class="subsection-list${cssGroupExpanded ? "" : " collapsed"}" id="cssGroup">
      ${cssChildren}
    </div>

    <button class="section-btn${currentSection === "siteScript" ? " active" : ""}" data-section="siteScript">
      3: Site Script
    </button>

    <button class="section-btn${currentSection === "textRules" ? " active" : ""}" data-section="textRules">
      4: Text Match Rules
    </button>

    <button class="section-btn${currentSection === "notes" ? " active" : ""}" data-section="notes">
      5: Notes
    </button>
  `;

  els.sectionNav.querySelectorAll(".section-btn[data-section]").forEach(btn => {
    btn.addEventListener("click", () => switchSection(btn.dataset.section));
  });

  const cssGroupBtn = document.getElementById("cssGroupBtn");
  if (cssGroupBtn) {
    cssGroupBtn.addEventListener("click", () => {
      cssGroupExpanded = !cssGroupExpanded;
      buildSidebar();
    });
  }
}

function moveSectionToIndex(sectionId, targetIndex) {
  const fromIndex = globalLayout.sections.findIndex(section => section.id === sectionId);
  if (fromIndex === -1 || targetIndex < 0 || targetIndex >= globalLayout.sections.length) return;
  if (fromIndex === targetIndex) return;

  const [moved] = globalLayout.sections.splice(fromIndex, 1);
  globalLayout.sections.splice(targetIndex, 0, moved);
}

function renderSectionsManager() {
  if (!els.sectionsManagerList) return;

  els.sectionsManagerList.innerHTML = globalLayout.sections.map(section => {
    const isBuiltin = section.type === "builtin";
    const badge = isBuiltin
      ? `<span class="lock-badge">Protected</span>`
      : `<span class="custom-badge">Custom</span>`;

    return `
      <div class="manager-row" data-manager-id="${escapeHtml(section.id)}">
        <button
          class="drag-handle"
          data-role="drag-handle"
          data-section-id="${escapeHtml(section.id)}"
          draggable="true"
          title="Drag to reorder"
        >⋮⋮</button>

        <input
          class="manager-label-input"
          type="text"
          value="${escapeHtml(section.label)}"
          data-role="label-input"
          data-section-id="${escapeHtml(section.id)}"
        >

        ${badge}

        <div class="manager-row-actions">
          <button class="manager-icon-btn ${isBuiltin ? "is-disabled" : ""}" data-role="delete" data-section-id="${escapeHtml(section.id)}" ${isBuiltin ? "disabled" : ""}>✕</button>
        </div>
      </div>
    `;
  }).join("");

  els.sectionsManagerList.querySelectorAll('[data-role="label-input"]').forEach(input => {
    input.addEventListener("input", () => {
      const section = getSectionById(input.dataset.sectionId);
      if (!section) return;

      section.label = input.value.trim() || getFallbackLabel(section.id);
      buildSidebar();

      if (currentSection === section.id) {
        updateCodeEditorFromSection();
        updateHeaderForSection(section.id);
      }

      markLayoutDirty();
      scheduleAutoApply();
      scheduleLivePreview();
    });
  });

  els.sectionsManagerList.querySelectorAll('[data-role="delete"]').forEach(btn => {
    btn.addEventListener("click", () => deleteSection(btn.dataset.sectionId));
  });

  els.sectionsManagerList.querySelectorAll(".manager-row").forEach(row => {
    const sectionId = row.dataset.managerId;
    const handle = row.querySelector('[data-role="drag-handle"]');

    if (!handle) return;

    handle.addEventListener("dragstart", e => {
      draggedSectionId = sectionId;
      row.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", sectionId);
    });

    handle.addEventListener("dragend", () => {
      draggedSectionId = null;
      clearManagerDragClasses();
    });

    row.addEventListener("dragover", e => {
      if (!draggedSectionId || draggedSectionId === sectionId) return;
      e.preventDefault();
      row.classList.add("is-drop-target");
      e.dataTransfer.dropEffect = "move";
    });

    row.addEventListener("dragleave", () => {
      row.classList.remove("is-drop-target");
    });

    row.addEventListener("drop", e => {
      if (!draggedSectionId || draggedSectionId === sectionId) return;
      e.preventDefault();

      const targetIndex = globalLayout.sections.findIndex(section => section.id === sectionId);
      moveSectionToIndex(draggedSectionId, targetIndex);

      clearManagerDragClasses();
      buildSidebar();
      renderSectionsManager();
      markLayoutDirty();
      scheduleAutoApply();
      scheduleLivePreview();
    });
  });
}

function clearManagerDragClasses() {
  if (!els.sectionsManagerList) return;
  els.sectionsManagerList.querySelectorAll(".manager-row").forEach(row => {
    row.classList.remove("is-dragging", "is-drop-target");
  });
}

function getFallbackLabel(sectionId) {
  const builtin = BUILTIN_SECTION_DEFS.find(section => section.id === sectionId);
  if (builtin) return builtin.defaultLabel;
  return "Custom Section";
}

function addCustomSection() {
  syncCurrentCodeIntoSiteData();

  const id = `custom_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const label = `Custom Section ${globalLayout.sections.filter(section => section.type === "custom").length + 1}`;

  globalLayout.sections.push({ id, label, type: "custom" });

  if (!(id in siteData.cssBySection)) siteData.cssBySection[id] = "";
  if (!(id in siteData.sectionNotes)) siteData.sectionNotes[id] = "";
  if (!(id in globalLayout.templateCssBySection)) globalLayout.templateCssBySection[id] = "";
  if (!(id in globalLayout.templateSectionNotes)) globalLayout.templateSectionNotes[id] = "";

  buildSidebar();
  renderSectionsManager();
  switchSection(id);
  markLayoutDirty();
  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
}

function deleteSection(sectionId) {
  const section = getSectionById(sectionId);
  if (!section || section.type !== "custom") return;

  const index = globalLayout.sections.findIndex(item => item.id === sectionId);
  if (index === -1) return;

  globalLayout.sections.splice(index, 1);
  delete siteData.cssBySection[sectionId];
  delete siteData.sectionNotes[sectionId];
  delete globalLayout.templateCssBySection[sectionId];
  delete globalLayout.templateSectionNotes[sectionId];

  if (currentSection === sectionId) {
    currentSection = globalLayout.sections[0]?.id || "siteSettings";
  }

  buildSidebar();
  renderSectionsManager();
  switchSection(currentSection);
  markLayoutDirty();
  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
}

function normalizeHexForPicker(hex) {
  const raw = hex.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(raw)) {
    return "#" + raw.slice(1).split("").map(ch => ch + ch).join("");
  }
  if (/^#[0-9a-fA-F]{4}$/.test(raw)) {
    return "#" + raw.slice(1, 4).split("").map(ch => ch + ch).join("");
  }
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  if (/^#[0-9a-fA-F]{8}$/.test(raw)) return raw.slice(0, 7);
  return "#000000";
}

function clearColorMarks() {
  colorMarks.forEach(mark => {
    try {
      mark.clear();
    } catch {}
  });
  colorMarks = [];
}

function renderColorSwatches() {
  clearColorMarks();

  if (!codeEditor) return;
  if (!getSectionById(currentSection)) return;

  const doc = codeEditor.getDoc();
  const text = doc.getValue();

  HEX_REGEX_GLOBAL.lastIndex = 0;
  let match;

  while ((match = HEX_REGEX_GLOBAL.exec(text)) !== null) {
    const hex = match[0];
    const startIndex = match.index;
    const endIndex = startIndex + hex.length;

    const to = doc.posFromIndex(endIndex);

    const wrapper = document.createElement("span");
    wrapper.style.display = "inline-flex";
    wrapper.style.alignItems = "center";
    wrapper.style.marginLeft = "4px";
    wrapper.style.verticalAlign = "middle";

    const swatch = document.createElement("span");
    swatch.className = "cm-hex-swatch";
    swatch.style.background = normalizeHexForPicker(hex);
    swatch.title = `Pick color for ${hex}`;

    const picker = document.createElement("input");
    picker.type = "color";
    picker.className = "cm-color-input";
    picker.value = normalizeHexForPicker(hex);

    swatch.addEventListener("mousedown", e => {
      e.preventDefault();
      e.stopPropagation();
    });

    swatch.addEventListener("click", e => {
      e.preventDefault();
      e.stopPropagation();

      try {
        picker.focus({ preventScroll: true });
      } catch {}

      if (typeof picker.showPicker === "function") {
        try {
          picker.showPicker();
          return;
        } catch {}
      }

      picker.click();
    });

    picker.addEventListener("input", () => {
      const latestDoc = codeEditor.getDoc();
      const latestText = latestDoc.getValue();

      const latestRegex = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g;
      let latestMatch;
      let foundStart = -1;
      let foundEnd = -1;

      while ((latestMatch = latestRegex.exec(latestText)) !== null) {
        if (latestMatch.index === startIndex) {
          foundStart = latestMatch.index;
          foundEnd = latestMatch.index + latestMatch[0].length;
          break;
        }
      }

      if (foundStart === -1) return;

      const latestFrom = latestDoc.posFromIndex(foundStart);
      const latestTo = latestDoc.posFromIndex(foundEnd);

      latestDoc.replaceRange(picker.value, latestFrom, latestTo);

      setTimeout(() => {
        syncCurrentCodeIntoSiteData();
        renderColorSwatches();
      }, 0);
    });

    wrapper.appendChild(swatch);
    wrapper.appendChild(picker);

    const bookmark = doc.setBookmark(to, {
      widget: wrapper,
      insertLeft: false
    });

    colorMarks.push(bookmark);
  }
}

/* ===== Bama Jump Tags ===== */

function getJumpTags(text) {
  const tags = [];

  // Accepts:
  // /* MARK: Background */
  // /* MARK Background */
  // /* TAG: Something */
  // /* SECTION Something */
  const regex = /\/\*\s*\**\s*(MARK|TAG|SECTION)\s*:?\s*(.*?)\s*\*\//gi;

  let match;

  while ((match = regex.exec(text)) !== null) {
    const label = String(match[2] || "").replace(/\s+/g, " ").trim();

    if (label) {
      tags.push({
        label,
        index: match.index
      });
    }
  }

  return tags;
}

function renderJumpTags() {
  const list = document.getElementById("jumpTagsList");
  if (!list || !codeEditor) return;

  const tags = getJumpTags(codeEditor.getValue());

  list.innerHTML = "";

  if (!tags.length) {
    list.innerHTML = `<div class="jump-tags-empty">No MARK comments yet.</div>`;
    return;
  }

  tags.forEach(tag => {
    const btn = document.createElement("button");
    btn.className = "jump-tag-btn";
    btn.type = "button";
    btn.textContent = tag.label;

    btn.addEventListener("click", () => {
      const doc = codeEditor.getDoc();
      const pos = doc.posFromIndex(tag.index);

      codeEditor.focus();
      codeEditor.setCursor(pos);

      // Put the clicked MARK line at the top of the CodeMirror window.
      const lineHeight = codeEditor.defaultTextHeight() || 22;
      const targetTop = Math.max(0, pos.line * lineHeight);

      codeEditor.scrollTo(null, targetTop);
    });

    list.appendChild(btn);
  });
}

function initEditors() {
  if (typeof CodeMirror === "undefined") {
    throw new Error("CodeMirror is not loaded");
  }

  codeEditor = CodeMirror(els.codeEditorMount, {
    value: "",
    mode: "css",
    lineNumbers: true,
    lineWrapping: true,
    theme: "default",
    extraKeys: {
      "Ctrl-Space": cm => cm.showHint({ completeSingle: false }),
      F9: () => sortSelectionInFocusedEditor(),
      Tab: cm => {
        if (cm.somethingSelected()) {
          cm.indentSelection("add");
        } else {
          cm.replaceSelection("  ", "end");
        }
      }
    }
  });

  siteScriptEditor = CodeMirror(els.siteScriptEditorMount, {
    value: "",
    mode: "text/plain",
    lineNumbers: true,
    lineWrapping: true,
    theme: "default",
    extraKeys: {
      F9: () => sortSelectionInFocusedEditor(),
      Tab: cm => cm.replaceSelection("  ", "end")
    }
  });

  textRulesEditor = CodeMirror(els.textRulesEditorMount, {
    value: "",
    mode: "text/plain",
    lineNumbers: true,
    lineWrapping: true,
    theme: "default",
    extraKeys: {
      F9: () => sortSelectionInFocusedEditor(),
      Tab: cm => cm.replaceSelection("  ", "end")
    }
  });

  codeEditor.on("focus", () => {
    activeEditorKind = "code";
    setTimeout(() => {
      renderColorSwatches();
    }, 0);
  });

  codeEditor.on("cursorActivity", () => {
    activeEditorKind = "code";
  });

  codeEditor.on("change", () => {
  if (!getSectionById(currentSection)) return;
  syncCurrentCodeIntoSiteData();

  renderJumpTags(); // ← ADD THIS

  setTimeout(() => {
    renderColorSwatches();
  }, 0);

  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
});

  codeEditor.on("viewportChange", () => {
    setTimeout(() => {
      renderColorSwatches();
    }, 0);
  });

  codeEditor.on("refresh", () => {
    setTimeout(() => {
      renderColorSwatches();
    }, 0);
  });

  codeEditor.on("inputRead", (cm, change) => {
    if (!change.text || !change.text[0]) return;
    const ch = change.text[0];
    if (/^[a-zA-Z-]$/.test(ch)) {
      cm.showHint({ completeSingle: false });
    }
  });

  siteScriptEditor.on("focus", () => {
    activeEditorKind = "script";
    clearColorMarks();
  });

  siteScriptEditor.on("cursorActivity", () => {
    activeEditorKind = "script";
  });

  siteScriptEditor.on("change", () => {
    siteData.domScript = siteScriptEditor.getValue();
    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
  });

  textRulesEditor.on("focus", () => {
    activeEditorKind = "textRules";
  });

  textRulesEditor.on("cursorActivity", () => {
    activeEditorKind = "textRules";
  });

  textRulesEditor.on("change", () => {
    siteData.textRules = textRulesEditor.getValue();
    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
  });
}

function syncCurrentCodeIntoSiteData() {
  const section = getSectionById(currentSection);
  if (!section || !codeEditor) return;
  siteData.cssBySection[section.id] = codeEditor.getValue();
}

function getFocusedEditor() {
  if (activeEditorKind === "textRules") return textRulesEditor;
  if (activeEditorKind === "script") return siteScriptEditor;
  return codeEditor;
}

function getSelectorSortBucket(line) {
  const trimmed = line.trim();

  if (!trimmed) return 99;
  if (trimmed.startsWith("#")) return 1;
  if (trimmed.startsWith(".")) return 2;
  if (trimmed.startsWith("[")) return 3;

  return 4;
}

function sortCssSelection(selection) {
  const lines = selection.split("\n");

  const sortable = lines.map((line, index) => ({
    line,
    index,
    trimmed: line.trim(),
    bucket: getSelectorSortBucket(line)
  }));

  sortable.sort((a, b) => {
    if (!a.trimmed && !b.trimmed) return a.index - b.index;
    if (!a.trimmed) return 1;
    if (!b.trimmed) return -1;

    if (a.bucket !== b.bucket) return a.bucket - b.bucket;

    return a.trimmed.localeCompare(b.trimmed, undefined, {
      sensitivity: "base"
    });
  });

  return sortable.map(item => item.line).join("\n");
}

function sortSelectionInEditor(cm) {
  if (!cm) return;

  const doc = cm.getDoc();
  const selection = doc.getSelection();

  if (!selection) {
    setStatus("Highlight something first, then press F9.");
    return;
  }

  const sorted = sortCssSelection(selection);
  doc.replaceSelection(sorted, "around");

  if (cm === codeEditor) {
    syncCurrentCodeIntoSiteData();
    renderColorSwatches();
  } else if (cm === textRulesEditor) {
    siteData.textRules = textRulesEditor.getValue();
  }

  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
  setStatus("Selection sorted by CSS type.");
}

function sortSelectionInFocusedEditor() {
  sortSelectionInEditor(getFocusedEditor());
}

function updateHeaderForSection(sectionId) {
  if (SECTION_META[sectionId]) {
    els.sectionTitle.textContent = SECTION_META[sectionId].title;
    els.sectionDesc.textContent = SECTION_META[sectionId].desc;
    return;
  }

  const section = getSectionById(sectionId);
  if (!section) return;

  els.sectionTitle.textContent = `2: ${section.label}`;
  els.sectionDesc.textContent = getSectionNote(section.id);
}

function updateCodeEditorFromSection() {
  const section = getSectionById(currentSection);
  if (!section || !codeEditor) return;

  codeEditor.operation(() => {
    codeEditor.setValue(siteData.cssBySection[section.id] || "");
    renderJumpTags();
  });

  setTimeout(() => {
    renderColorSwatches();
  }, 0);
}

function updateSiteScriptEditor() {
  if (!siteScriptEditor) return;
  siteScriptEditor.operation(() => {
    siteScriptEditor.setValue(siteData.domScript || "");
  });
}

function collectGlobalLayoutRecord() {
  syncCurrentCodeIntoSiteData();

  const templateCssBySection = {};
  const templateSectionNotes = {};

  for (const section of globalLayout.sections) {
    templateCssBySection[section.id] = siteData.cssBySection[section.id] || "";
    templateSectionNotes[section.id] = siteData.sectionNotes[section.id] || "";
  }

  return {
    version: 2,
    sections: globalLayout.sections.map(section => ({
      id: section.id,
      label: section.label,
      type: section.type
    })),
    templateCssBySection,
    templateSectionNotes,
    templateTextRules: textRulesEditor ? textRulesEditor.getValue() : siteData.textRules,
    templateDomScript: siteScriptEditor ? siteScriptEditor.getValue() : siteData.domScript,
    templateScriptEnabled: !!els.scriptEnabledToggle.checked,
    templateScriptUseDollar: !!els.scriptUseDollarToggle.checked,
    templateScriptWatchDom: !!els.scriptWatchDomToggle.checked
  };
}

function collectSiteRecord() {
  syncCurrentCodeIntoSiteData();

  siteData.enabled = els.enabledToggle.checked;
  siteData.livePreview = els.livePreviewToggle.checked;
  siteData.autoApply = els.autoApplyToggle.checked;
  siteData.siteSummary = els.siteSummary.value;
  siteData.urlMatches = normalizeUrlMatchesText(els.urlMatchesInput?.value || "");
  if (els.urlMatchesInput) els.urlMatchesInput.value = siteData.urlMatches;
  siteData.textRules = textRulesEditor ? textRulesEditor.getValue() : siteData.textRules;
  siteData.domScript = siteScriptEditor ? siteScriptEditor.getValue() : siteData.domScript;
  siteData.scriptEnabled = !!els.scriptEnabledToggle.checked;
  siteData.scriptUseDollar = !!els.scriptUseDollarToggle.checked;
  siteData.scriptWatchDom = !!els.scriptWatchDomToggle.checked;
  siteData.notes = els.notesInput.value;

  const cssBySection = {};
  const sectionNotes = {};

  for (const section of globalLayout.sections) {
    cssBySection[section.id] = siteData.cssBySection[section.id] || "";
    sectionNotes[section.id] = siteData.sectionNotes[section.id] || "";
  }

  return {
    enabled: siteData.enabled,
    livePreview: siteData.livePreview,
    autoApply: siteData.autoApply,
    siteSummary: siteData.siteSummary,
    urlMatches: siteData.urlMatches,
    cssBySection,
    sectionNotes,
    textRules: siteData.textRules,
    domScript: siteData.domScript,
    scriptEnabled: siteData.scriptEnabled,
    scriptUseDollar: siteData.scriptUseDollar,
    scriptWatchDom: siteData.scriptWatchDom,
    notes: siteData.notes,
    updatedAt: Date.now()
  };
}

function buildPreviewCssFromCurrentState() {
  syncCurrentCodeIntoSiteData();

  const parts = [];

  for (const section of globalLayout.sections) {
    const css = siteData.cssBySection[section.id] || "";
    if (css.trim()) {
      parts.push(`/* ${section.label || section.id} */\n${css}`);
    }
  }

  return parts.join("\n\n");
}

function buildPreviewPayload() {
  siteData.enabled = els.enabledToggle.checked;
  siteData.livePreview = els.livePreviewToggle.checked;
  siteData.autoApply = els.autoApplyToggle.checked;
  siteData.siteSummary = els.siteSummary.value;
  siteData.urlMatches = normalizeUrlMatchesText(els.urlMatchesInput?.value || "");
  if (els.urlMatchesInput) els.urlMatchesInput.value = siteData.urlMatches;
  siteData.textRules = textRulesEditor ? textRulesEditor.getValue() : siteData.textRules;
  siteData.domScript = siteScriptEditor ? siteScriptEditor.getValue() : siteData.domScript;
  siteData.scriptEnabled = !!els.scriptEnabledToggle.checked;
  siteData.scriptUseDollar = !!els.scriptUseDollarToggle.checked;
  siteData.scriptWatchDom = !!els.scriptWatchDomToggle.checked;
  siteData.notes = els.notesInput.value;

  if (!siteData.enabled || !siteData.livePreview) {
    return {
      css: "",
      textRules: ""
    };
  }

  return {
    css: buildPreviewCssFromCurrentState(),
    textRules: siteData.textRules || "",
    domScript: siteData.scriptEnabled ? (siteData.domScript || "") : "",
    scriptEnabled: !!siteData.scriptEnabled,
    scriptUseDollar: !!siteData.scriptUseDollar,
    scriptWatchDom: !!siteData.scriptWatchDom
  };
}

async function resolveLinkedTab() {
  const tab = await refreshLinkedTabContext(true);
  return tab;
}

async function ensureContentScript(tabId) {
  if (!tabId) return false;

  if (!chrome?.scripting?.executeScript) {
    console.warn("BSS injection skipped: chrome.scripting.executeScript is unavailable.");
    return false;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [CONTENT_SCRIPT_FILE]
    });
    return true;
  } catch (err) {
    if (isExpectedInjectionBlock(err)) {
      return false;
    }

    console.warn("BSS injection skipped:", err?.message || err);
    return false;
  }
}

async function ensureElementPicker(tabId) {
  if (!tabId) return false;

  if (!chrome?.scripting?.executeScript) {
    console.warn("BSS picker injection skipped: chrome.scripting.executeScript is unavailable.");
    return false;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [ELEMENT_PICKER_SCRIPT_FILE]
    });
    return true;
  } catch (err) {
    if (isExpectedInjectionBlock(err)) {
      return false;
    }

    console.warn("BSS picker injection skipped:", err?.message || err);
    return false;
  }
}

async function sendMessageToLinkedTab(message) {
  const tab = await resolveLinkedTab();

  if (!tab?.id) {
    setStatus("No matching site tab found.");
    return null;
  }

  if (!isInjectableUrl(tab.url)) {
    setStatus("That tab is not a normal web page.");
    return null;
  }

  linkedTabId = tab.id;
  updateLinkedUrlField(tab);
  await ensureContentScript(tab.id);

  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (err) {
    const msg = String(err?.message || "");

    if (
      msg.includes("Receiving end does not exist") ||
      msg.includes("Could not establish connection")
    ) {
      if (await ensureContentScript(tab.id)) {
        try {
          return await chrome.tabs.sendMessage(tab.id, message);
        } catch {}
      }

      return null;
    }

    console.warn("BSS sendMessage failed:", err);
    return null;
  }
}

async function clearPreviewOnPage(showStatus = false) {
  const response = await sendMessageToLinkedTab({ type: "BSS_CLEAR_PREVIEW" });

  if (showStatus) {
    if (response?.ok) setStatus("Live preview cleared.");
    else setStatus("Could not clear preview on page.");
  }
}

async function pushLivePreviewNow(showStatus = false) {
  const payload = buildPreviewPayload();

  if (!siteData.enabled || !siteData.livePreview) {
    await clearPreviewOnPage(showStatus);
    return;
  }

  const response = await sendMessageToLinkedTab({
    type: "BSS_SET_PREVIEW",
    css: payload.css,
    textRules: payload.textRules,
    domScript: payload.domScript,
    scriptEnabled: payload.scriptEnabled,
    scriptUseDollar: payload.scriptUseDollar,
    scriptWatchDom: payload.scriptWatchDom
  });

  if (showStatus) {
    if (response?.ok) setStatus("Live preview updated.");
    else setStatus("Preview could not reach the site tab.");
  }
}

function scheduleLivePreview() {
  clearTimeout(livePreviewTimer);

  if (!els.livePreviewToggle.checked) return;
  if (!els.enabledToggle.checked) return;

  livePreviewTimer = setTimeout(() => {
    void pushLivePreviewNow(true);
  }, 200);
}

function insertSelectorIntoEditor(selector) {
  if (!selector || !codeEditor) return;

  const section = getSectionById(currentSection);
  if (!section) return;

  const doc = codeEditor.getDoc();
  const currentValue = doc.getValue();
  const block = `${selector} {\n  \n}\n`;

  if (!currentValue.trim()) {
    doc.setValue(block);
  } else {
    const needsGap = currentValue.endsWith("\n\n") ? "" : "\n\n";
    doc.replaceRange(`${needsGap}${block}`, doc.posFromIndex(currentValue.length));
  }

  syncCurrentCodeIntoSiteData();
  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();

  setTimeout(() => {
    codeEditor.focus();
    const updated = codeEditor.getValue();
    const idx = updated.lastIndexOf(`${selector} {`);
    if (idx >= 0) {
      const insidePos = updated.indexOf("  ", idx);
      if (insidePos >= 0) {
        const pos = doc.posFromIndex(insidePos + 2);
        doc.setCursor(pos);
      }
    }
  }, 0);
}

async function startElementPicker() {
  if (isPickingElement) return;

  const section = getSectionById(currentSection);
  if (!section) {
    setStatus("Open a CSS section first.");
    return;
  }

  const tab = await resolveLinkedTab();
  if (!tab?.id || !isInjectableUrl(tab.url)) {
    setStatus("Could not start picker on this tab.");
    return;
  }

  linkedTabId = tab.id;
  updateLinkedUrlField(tab);

  if (!(await ensureContentScript(tab.id)) || !(await ensureElementPicker(tab.id))) {
    setStatus("Could not start picker on this tab.");
    return;
  }

  const response = await chrome.tabs.sendMessage(tab.id, { type: "BSS_START_PICKER" }).catch(() => null);

  if (response?.ok) {
    isPickingElement = true;
    els.pickElementBtn?.classList.add("is-picking");
    setStatus("Picker on. Hover page, click element, Esc to cancel.");
  } else {
    setStatus("Could not start picker on this tab.");
  }
}

async function stopElementPicker(showStatus = true) {
  await sendMessageToLinkedTab({ type: "BSS_STOP_PICKER" });
  isPickingElement = false;
  els.pickElementBtn?.classList.remove("is-picking");
  if (showStatus) {
    setStatus("Picker off.");
  }
}

function getBackupFileName() {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0")
  ].join("-");

  return `${BACKUP_FILE_PREFIX}-${stamp}.json`;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function buildBackupObject() {
  const result = await chrome.storage.local.get([SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY]);
  return {
    backupType: "BamaSiteStylerBackup",
    version: 1,
    exportedAt: Date.now(),
    [SITE_STORAGE_KEY]: deepClone(result[SITE_STORAGE_KEY] || {}),
    [GLOBAL_LAYOUT_KEY]: deepClone(result[GLOBAL_LAYOUT_KEY] || collectGlobalLayoutRecord())
  };
}

function downloadTextFile(filename, text, mimeType = "application/json") {
  const blob = new Blob([text], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");

  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

async function saveTextFileWithPicker(filename, text, mimeType = "application/json") {
  if (typeof window.showSaveFilePicker !== "function") {
    throw new Error("Save picker is not available.");
  }

  const handle = await window.showSaveFilePicker({
    suggestedName: filename,
    types: [
      {
        description: "JSON backup",
        accept: {
          [mimeType]: [".json"]
        }
      }
    ]
  });

  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

async function exportBackup() {
  try {
    const backup = await buildBackupObject();
    const text = JSON.stringify(backup, null, 2);
    const filename = getBackupFileName();

    try {
      await saveTextFileWithPicker(filename, text);
      setStatus("Backup saved.");
    } catch (pickerErr) {
      console.warn("BSS save picker failed, falling back to download:", pickerErr);
      downloadTextFile(filename, text);
      setStatus("Backup downloaded.");
    }
  } catch (err) {
    console.error("BSS export backup failed:", err);
    setStatus("Backup export failed.");
  }
}

function parseBackupText(text) {
  let parsed;

  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Backup file is empty or invalid.");
  }

  if (parsed.backupType !== "BamaSiteStylerBackup") {
    throw new Error("This is not a Bama Site Styler backup file.");
  }

  if (!(SITE_STORAGE_KEY in parsed)) {
    throw new Error("Backup file is missing site styles.");
  }

  if (!(GLOBAL_LAYOUT_KEY in parsed)) {
    throw new Error("Backup file is missing global layout.");
  }

  if (typeof parsed[SITE_STORAGE_KEY] !== "object" || parsed[SITE_STORAGE_KEY] === null || Array.isArray(parsed[SITE_STORAGE_KEY])) {
    throw new Error("Backup file has invalid site styles data.");
  }

  if (typeof parsed[GLOBAL_LAYOUT_KEY] !== "object" || parsed[GLOBAL_LAYOUT_KEY] === null || Array.isArray(parsed[GLOBAL_LAYOUT_KEY])) {
    throw new Error("Backup file has invalid layout data.");
  }

  return parsed;
}

async function importBackupFromText(text) {
  const parsed = parseBackupText(text);

  await chrome.storage.local.set({
    [SITE_STORAGE_KEY]: parsed[SITE_STORAGE_KEY],
    [GLOBAL_LAYOUT_KEY]: parsed[GLOBAL_LAYOUT_KEY]
  });

  await loadAllData();
  switchSection("siteSettings");
  setStatus("Backup imported.");
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read backup file."));
    reader.readAsText(file);
  });
}

async function handleImportFileChange(event) {
  const input = event.target;
  const file = input?.files?.[0];

  if (!file) return;

  try {
    const text = await readFileAsText(file);
    await importBackupFromText(text);
  } catch (err) {
    console.error("BSS import backup failed:", err);
    setStatus(err?.message || "Backup import failed.");
  } finally {
    input.value = "";
  }
}

function applyLayoutTemplatesToNewSite() {
  for (const section of globalLayout.sections) {
    if (!(section.id in siteData.cssBySection) || !siteData.cssBySection[section.id]) {
      siteData.cssBySection[section.id] = globalLayout.templateCssBySection[section.id] || "";
    }

    if (!(section.id in siteData.sectionNotes) || !siteData.sectionNotes[section.id]) {
      siteData.sectionNotes[section.id] = globalLayout.templateSectionNotes[section.id] || "";
    }
  }

  siteData.textRules = siteData.textRules || globalLayout.templateTextRules || "";
  siteData.domScript = siteData.domScript || globalLayout.templateDomScript || "";
  siteData.scriptEnabled = globalLayout.templateScriptEnabled === true;
  siteData.scriptUseDollar = globalLayout.templateScriptUseDollar !== false;
  siteData.scriptWatchDom = globalLayout.templateScriptWatchDom !== false;
}

async function loadAllData() {
  const result = await chrome.storage.local.get([SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY]);
  const allSites = result[SITE_STORAGE_KEY] || {};
  const storedSite = allSites[currentHost] || null;
  const storedGlobal = result[GLOBAL_LAYOUT_KEY] || null;

  const normalizedLayout = normalizeLayoutRecord(storedGlobal, storedSite);
  globalLayout.sections = normalizedLayout.sections.map(section => ({ ...section }));
  globalLayout.templateCssBySection = { ...normalizedLayout.templateCssBySection };
  globalLayout.templateSectionNotes = { ...normalizedLayout.templateSectionNotes };
  globalLayout.templateTextRules = normalizedLayout.templateTextRules;
  globalLayout.templateDomScript = normalizedLayout.templateDomScript;
  globalLayout.templateScriptEnabled = normalizedLayout.templateScriptEnabled;
  globalLayout.templateScriptUseDollar = normalizedLayout.templateScriptUseDollar;
  globalLayout.templateScriptWatchDom = normalizedLayout.templateScriptWatchDom;

  const normalizedSite = normalizeSiteRecord(storedSite);
  siteData.enabled = normalizedSite.enabled;
  siteData.livePreview = normalizedSite.livePreview;
  siteData.autoApply = normalizedSite.autoApply;
  siteData.siteSummary = normalizedSite.siteSummary;
  siteData.urlMatches = normalizedSite.urlMatches;
  siteData.cssBySection = { ...normalizedSite.cssBySection };
  siteData.sectionNotes = { ...normalizedSite.sectionNotes };
  siteData.textRules = normalizedSite.textRules;
  siteData.domScript = normalizedSite.domScript;
  siteData.scriptEnabled = normalizedSite.scriptEnabled;
  siteData.scriptUseDollar = normalizedSite.scriptUseDollar;
  siteData.scriptWatchDom = normalizedSite.scriptWatchDom;
  siteData.notes = normalizedSite.notes;

  for (const section of globalLayout.sections) {
    if (!(section.id in siteData.cssBySection)) {
      siteData.cssBySection[section.id] = "";
    }
    if (!(section.id in siteData.sectionNotes)) {
      siteData.sectionNotes[section.id] = "";
    }
  }

  if (!storedSite) {
    applyLayoutTemplatesToNewSite();
  }

  els.enabledToggle.checked = siteData.enabled;
  els.livePreviewToggle.checked = siteData.livePreview;
  els.autoApplyToggle.checked = siteData.autoApply;
  els.scriptEnabledToggle.checked = siteData.scriptEnabled;
  els.scriptUseDollarToggle.checked = siteData.scriptUseDollar;
  els.scriptWatchDomToggle.checked = siteData.scriptWatchDom;
  els.siteSummary.value = siteData.siteSummary;
  if (els.urlMatchesInput) els.urlMatchesInput.value = siteData.urlMatches || "";
  els.notesInput.value = siteData.notes;

  if (textRulesEditor) {
    textRulesEditor.setValue(siteData.textRules);
  }

  if (siteScriptEditor) {
    siteScriptEditor.setValue(siteData.domScript || "");
  }

  buildSidebar();
  renderSectionsManager();

  if (!SECTION_META[currentSection] && !getSectionById(currentSection)) {
    currentSection = "siteSettings";
  }

  if (getSectionById(currentSection)) {
    updateCodeEditorFromSection();
  } else if (currentSection === "siteScript") {
    updateSiteScriptEditor();
  }

  clearDirtyFlagsAfterLoad();
  setStatus("Loaded.");

  await refreshLinkedTabContext(true);

  if (!siteData.enabled || !siteData.livePreview) {
    await clearPreviewOnPage(false);
  }
}

async function saveLayoutData(showStatus = true) {
  const record = collectGlobalLayoutRecord();
  await chrome.storage.local.set({ [GLOBAL_LAYOUT_KEY]: record });

  dirtyLayout = false;
  if (showStatus) setStatus("Layout + standard section code saved for all new sites.");
}

async function saveSiteData(showStatus = true) {
  if (!currentHost) return;

  const result = await chrome.storage.local.get(SITE_STORAGE_KEY);
  const allSites = result[SITE_STORAGE_KEY] || {};
  allSites[currentHost] = collectSiteRecord();

  await chrome.storage.local.set({ [SITE_STORAGE_KEY]: allSites });
  dirtySite = false;
  updateSaveSiteButtonState();

  if (showStatus) setStatus("This site saved.");
  await reapplyToPage(false);
}

async function clearSiteData() {
  if (!currentHost) return;

  const result = await chrome.storage.local.get(SITE_STORAGE_KEY);
  const allSites = result[SITE_STORAGE_KEY] || {};
  delete allSites[currentHost];
  await chrome.storage.local.set({ [SITE_STORAGE_KEY]: allSites });

  siteData.enabled = true;
  siteData.livePreview = true;
  siteData.autoApply = false;
  siteData.siteSummary = "";
  siteData.urlMatches = "";
  siteData.textRules = "";
  siteData.domScript = "";
  siteData.scriptEnabled = false;
  siteData.scriptUseDollar = true;
  siteData.scriptWatchDom = true;
  siteData.notes = "";
  siteData.cssBySection = {};
  siteData.sectionNotes = {};

  for (const section of globalLayout.sections) {
    siteData.cssBySection[section.id] = "";
    siteData.sectionNotes[section.id] = "";
  }

  applyLayoutTemplatesToNewSite();

  els.enabledToggle.checked = true;
  els.livePreviewToggle.checked = true;
  els.autoApplyToggle.checked = false;
  els.scriptEnabledToggle.checked = siteData.scriptEnabled;
  els.scriptUseDollarToggle.checked = siteData.scriptUseDollar;
  els.scriptWatchDomToggle.checked = siteData.scriptWatchDom;
  els.siteSummary.value = "";
  if (els.urlMatchesInput) els.urlMatchesInput.value = "";
  els.notesInput.value = "";

  if (textRulesEditor) {
    textRulesEditor.setValue(siteData.textRules || "");
  }

  if (siteScriptEditor) {
    siteScriptEditor.setValue(siteData.domScript || "");
  }

  currentSection = "siteSettings";
  buildSidebar();
  renderSectionsManager();

  if (codeEditor) {
    codeEditor.setValue("");
    renderColorSwatches();
  }

  dirtySite = false;
  updateSaveSiteButtonState();
  setStatus("This site cleared and reloaded from saved layout template.");

  await clearPreviewOnPage(false);
  await reapplyToPage(false);
}

async function reapplyToPage(showStatus = true) {
  const response = await sendMessageToLinkedTab({ type: "BSS_REAPPLY" });

  if (showStatus) {
    if (response?.ok) setStatus("Applied to page.");
    else setStatus("Apply could not reach the site tab.");
  }
}

async function reloadSiteTab() {
  const tab = await resolveLinkedTab();
  if (!tab?.id) {
    setStatus("No linked tab to reload.");
    return;
  }

  linkedTabId = tab.id;
  updateLinkedUrlField(tab);

  try {
    await chrome.tabs.reload(tab.id);
    setStatus("Site tab reloaded.");
  } catch {
    setStatus("Could not reload tab.");
  }
}

async function performAutoApply() {
  if (!els.autoApplyToggle.checked) return;
  if (isAutoApplying) return;

  isAutoApplying = true;

  try {
    if (dirtyLayout) await saveLayoutData(false);
    await saveSiteData(false);
    await clearPreviewOnPage(false);
    await reapplyToPage(false);
    setStatus("Auto applied.");
  } catch (err) {
    console.warn("Auto apply failed:", err);
    setStatus("Auto apply failed.");
  } finally {
    isAutoApplying = false;
  }
}

function scheduleAutoApply() {
  if (!els.autoApplyToggle.checked) return;

  clearTimeout(autoApplyTimer);
  autoApplyTimer = setTimeout(() => {
    void performAutoApply();
  }, 500);
}

function showPanel(panelName) {
  for (const panel of els.sectionPanels) {
    panel.classList.toggle("active", panel.dataset.sectionPanel === panelName);
  }
}

function updateSectionNotesButtonVisibility() {
  const isCssSection = !!getSectionById(currentSection);
  if (els.sectionNotesBtn) {
    els.sectionNotesBtn.style.display = isCssSection ? "" : "none";
  }
  if (els.pickElementBtn) {
    els.pickElementBtn.style.display = isCssSection ? "" : "none";
  }
}

function switchSection(sectionId) {
  syncCurrentCodeIntoSiteData();
  currentSection = sectionId;

  buildSidebar();
  updateHeaderForSection(sectionId);
  updateSectionNotesButtonVisibility();

  if (SECTION_META[sectionId]) {
    showPanel(SECTION_META[sectionId].panel);
    clearColorMarks();

    if (sectionId === "siteScript") {
      updateSiteScriptEditor();
      activeEditorKind = "script";

      setTimeout(() => {
        siteScriptEditor?.refresh();
      }, 0);
    }
  } else {
    showPanel("codeEditor");
    updateCodeEditorFromSection();
    activeEditorKind = "code";

    setTimeout(() => {
      codeEditor?.refresh();
      renderColorSwatches();
    }, 0);
  }

  if (sectionId === "textRules") {
    activeEditorKind = "textRules";
    clearColorMarks();

    setTimeout(() => {
      textRulesEditor?.refresh();
    }, 0);
  }
}

function openHelp() {
  const helpKey = getHelpKeyForCurrentSection();
  els.helpContent.innerHTML = HELP_CONTENT[helpKey] || `<p>No help available for this section yet.</p>`;
  els.helpModal.classList.remove("hidden");
}

function closeHelp() {
  els.helpModal.classList.add("hidden");
}

function openManageSections() {
  renderSectionsManager();
  els.manageSectionsModal.classList.remove("hidden");
}

function closeManageSections() {
  els.manageSectionsModal.classList.add("hidden");
}

function openSectionNotes() {
  const section = getSectionById(currentSection);
  if (!section) return;

  els.sectionNotesTitle.textContent = `Notes - ${section.label}`;
  els.sectionNotesInput.value = siteData.sectionNotes[section.id] || "";
  els.sectionNotesModal.classList.remove("hidden");
  els.sectionNotesInput.focus();
}

function closeSectionNotes() {
  els.sectionNotesModal.classList.add("hidden");
}

function saveSectionNotes() {
  const section = getSectionById(currentSection);
  if (!section) return;

  siteData.sectionNotes[section.id] = els.sectionNotesInput.value;
  buildSidebar();
  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
  setStatus(`Saved notes for ${section.label}.`);
  closeSectionNotes();
}

function bindEvents() {
  els.saveLayoutBtn.addEventListener("click", async () => {
    await saveLayoutData(true);
  });

  els.saveSiteBtn.addEventListener("click", async () => {
    await saveSiteData(true);
  });

  els.applyBtn.addEventListener("click", async () => {
    setStatus("Applying...");
    if (dirtyLayout) await saveLayoutData(false);
    await saveSiteData(false);
    await clearPreviewOnPage(false);
    await reapplyToPage(true);
  });

  els.clearBtn.addEventListener("click", clearSiteData);
  els.reloadBtn.addEventListener("click", reloadSiteTab);

  els.exportBackupBtn?.addEventListener("click", async () => {
    await exportBackup();
  });

  els.importBackupBtn?.addEventListener("click", () => {
    els.importBackupInput?.click();
  });

  els.importBackupInput?.addEventListener("change", handleImportFileChange);

  els.enabledToggle.addEventListener("change", async () => {
    siteData.enabled = els.enabledToggle.checked;
    markSiteDirty();
    scheduleLivePreview();

    if (!els.enabledToggle.checked) {
      await clearPreviewOnPage(false);
    }

    if (els.autoApplyToggle.checked) {
      await performAutoApply();
    }
  });

  els.livePreviewToggle.addEventListener("change", async () => {
    siteData.livePreview = els.livePreviewToggle.checked;
    markSiteDirty();

    if (els.livePreviewToggle.checked) {
      scheduleLivePreview();
    } else {
      await clearPreviewOnPage(true);
    }

    if (els.autoApplyToggle.checked) {
      await performAutoApply();
    }
  });

  els.autoApplyToggle.addEventListener("change", async () => {
    siteData.autoApply = els.autoApplyToggle.checked;
    markSiteDirty();

    if (els.autoApplyToggle.checked) {
      await performAutoApply();
    } else {
      setStatus("Auto Apply turned off.");
    }
  });

  [els.scriptEnabledToggle, els.scriptUseDollarToggle, els.scriptWatchDomToggle].forEach(toggle => {
    toggle?.addEventListener("change", async () => {
      siteData.scriptEnabled = !!els.scriptEnabledToggle.checked;
      siteData.scriptUseDollar = !!els.scriptUseDollarToggle.checked;
      siteData.scriptWatchDom = !!els.scriptWatchDomToggle.checked;
      markSiteDirty();
      scheduleLivePreview();

      if (els.autoApplyToggle.checked) {
        await performAutoApply();
      }
    });
  });

  els.siteSummary.addEventListener("input", () => {
    siteData.siteSummary = els.siteSummary.value;
    markSiteDirty();
    scheduleAutoApply();
  });

  if (els.urlMatchesInput) {
    els.urlMatchesInput.readOnly = false;
    els.urlMatchesInput.disabled = false;
  }

  els.urlMatchesInput?.addEventListener("input", () => {
    siteData.urlMatches = els.urlMatchesInput.value;
    markSiteDirty();
    scheduleAutoApply();
  });

  els.urlMatchesInput?.addEventListener("blur", () => {
    setUrlMatchesText(els.urlMatchesInput.value, false);
  });

  els.addUrlMatchBtn?.addEventListener("click", () => {
    addUrlMatchEntry(els.urlMatchLineInput?.value || "");
  });

  els.urlMatchLineInput?.addEventListener("keydown", e => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    addUrlMatchEntry(els.urlMatchLineInput.value);
  });

  els.addCurrentUrlMatchBtn?.addEventListener("click", async () => {
    const tab = await getActiveTab();
    addUrlMatchEntry(tab?.url || tab?.pendingUrl || "");
  });

  els.removeUrlMatchBtn?.addEventListener("click", removeSelectedUrlMatchLine);

  els.clearUrlMatchesBtn?.addEventListener("click", () => {
    setUrlMatchesText("");
    if (els.urlMatchLineInput) els.urlMatchLineInput.value = "";
  });

  els.notesInput.addEventListener("input", () => {
    siteData.notes = els.notesInput.value;
    markSiteDirty();
    scheduleAutoApply();
  });

  els.sortSelectionBtn?.addEventListener("click", () => sortSelectionInEditor(codeEditor));
  els.sortTextRulesBtn?.addEventListener("click", () => sortSelectionInEditor(textRulesEditor));

  els.autocompleteBtn?.addEventListener("click", () => {
    if (codeEditor) {
      codeEditor.focus();
      codeEditor.showHint({ completeSingle: false });
    }
  });

  els.scriptExampleBtn?.addEventListener("click", () => {
    const example = `$('a[data-perm-state="visited"]').each(function () {
  this.style.setProperty('color', '#07beff', 'important');

  $(this).find('svg').each(function () {
    this.style.setProperty('color', '#07beff', 'important');
    this.style.setProperty('stroke', 'currentColor', 'important');
    this.style.setProperty('fill', 'currentColor', 'important');
  });
});`;

    siteScriptEditor?.setValue(example);
    siteData.domScript = example;
    siteData.scriptEnabled = true;
    els.scriptEnabledToggle.checked = true;
    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
    setStatus("Example script inserted.");
  });

  els.scriptClearBtn?.addEventListener("click", () => {
    siteScriptEditor?.setValue("");
    siteData.domScript = "";
    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
    setStatus("Site script cleared.");
  });

  els.pickElementBtn?.addEventListener("click", async () => {
    if (isPickingElement) {
      await stopElementPicker(true);
    } else {
      await startElementPicker();
    }
  });

  els.sectionNotesBtn?.addEventListener("click", openSectionNotes);
  els.closeSectionNotesBtn?.addEventListener("click", closeSectionNotes);
  els.saveSectionNotesBtn?.addEventListener("click", saveSectionNotes);

  els.sectionNotesModal?.addEventListener("click", e => {
    if (e.target === els.sectionNotesModal) closeSectionNotes();
  });

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.type === "BSS_ELEMENT_PICKED") {
      isPickingElement = false;
      els.pickElementBtn?.classList.remove("is-picking");

      insertSelectorIntoEditor(msg.selector || "");
      setStatus(`Picked: ${msg.selector || "selector"}`);
      sendResponse?.({ ok: true });
      return true;
    }

    return false;
  });

  chrome.tabs.onActivated?.addListener(() => {
    void refreshLinkedTabContext(true);
  });

  chrome.tabs.onUpdated?.addListener((tabId, changeInfo, tab) => {
    if (tabId === linkedTabId && (changeInfo.status === "complete" || changeInfo.url)) {
      void refreshLinkedTabContext(false);
    } else if (isHostMatch(tab, currentHost) && (changeInfo.status === "complete" || changeInfo.url)) {
      void refreshLinkedTabContext(true);
    }
  });

  window.addEventListener("focus", () => {
    void refreshLinkedTabContext(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void refreshLinkedTabContext(true);
    }
  });

  els.helpBtn.addEventListener("click", openHelp);
  els.closeHelpBtn.addEventListener("click", closeHelp);

  els.helpModal.addEventListener("click", e => {
    if (e.target === els.helpModal) closeHelp();
  });

  els.manageSectionsBtn.addEventListener("click", openManageSections);
  els.closeManageSectionsBtn.addEventListener("click", closeManageSections);

  els.manageSectionsModal.addEventListener("click", e => {
    if (e.target === els.manageSectionsModal) closeManageSections();
  });

  els.addSectionBtn.addEventListener("click", addCustomSection);

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!els.helpModal.classList.contains("hidden")) closeHelp();
      if (!els.manageSectionsModal.classList.contains("hidden")) closeManageSections();
      if (!els.sectionNotesModal.classList.contains("hidden")) closeSectionNotes();
      if (isPickingElement) {
        void stopElementPicker(false);
      }
    }
  });
}

async function init() {
  const params = getQueryParams();
  currentHost = params.host || "";

  if (!currentHost) {
    els.hostPill.textContent = "No site selected";
    updateLinkedUrlField(null);
    setStatus("Open this editor from the popup.");
    return;
  }

  const linkedTab = await getTabById(params.tabId);
  let bestTab = linkedTab;

  if (!isTabUsable(bestTab) || !isHostMatch(bestTab, currentHost)) {
    bestTab = await refreshLinkedTabContext(true);
  } else {
    linkedTabId = bestTab.id;
    updateLinkedUrlField(bestTab);
  }

  els.hostPill.textContent = currentHost;
  els.hostnameInput.value = currentHost;
  updateLinkedUrlField(bestTab);

  initEditors();
  bindEvents();
  await loadAllData();
  switchSection("siteSettings");
  setTimeout(renderJumpTags, 300);
}

document.addEventListener("DOMContentLoaded", init);
