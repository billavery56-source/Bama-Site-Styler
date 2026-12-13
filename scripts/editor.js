const SITE_STORAGE_KEY = "siteStylesByHost";
const GLOBAL_LAYOUT_KEY = "bssGlobalLayout";
const ICON_LIBRARY_KEY = "bamaIconLibrary";
const BACKUP_FILE_PREFIX = "BSS - Full Backup";
const BACKUP_DB_NAME = "bamaSiteStylerBackupDb";
const BACKUP_DB_VERSION = 1;
const BACKUP_DB_STORE = "handles";
const BACKUP_DIR_KEY = "backupDirectory";
const AUTO_BACKUP_LATEST_FILE = `${BACKUP_FILE_PREFIX} - Latest.json`;
const AUTO_BACKUP_PREVIOUS_FILE = `${BACKUP_FILE_PREFIX} - Previous.json`;
const AUTO_BACKUP_HOURLY_PREFIX = `${BACKUP_FILE_PREFIX} - Hourly - `;
const AUTO_BACKUP_DAILY_PREFIX = `${BACKUP_FILE_PREFIX} - Daily - `;
const AUTO_BACKUP_MANUAL_PREFIX = `${BACKUP_FILE_PREFIX} - Manual - `;
const AUTO_BACKUP_MAX_HOURLY = 48;
const AUTO_BACKUP_MAX_DAILY = 14;
const AUTO_BACKUP_MAX_MANUAL = 20;
const CONTENT_SCRIPT_FILE = "scripts/content.js";
const ELEMENT_PICKER_FILE = "scripts/element-picker.js";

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

  chooseBackupFolderBtn: document.getElementById("chooseBackupFolderBtn"),
  backupNowBtn: document.getElementById("backupNowBtn"),
  backupFolderStatus: document.getElementById("backupFolderStatus"),
  exportBackupBtn: document.getElementById("exportBackupBtn"),
  importBackupBtn: document.getElementById("importBackupBtn"),
  importBackupInput: document.getElementById("importBackupInput"),

  iconLibraryBtn: document.getElementById("iconLibraryBtn"),
  iconLibraryModal: document.getElementById("iconLibraryModal"),
  closeIconLibraryBtn: document.getElementById("closeIconLibraryBtn"),
  addIconBtn: document.getElementById("addIconBtn"),
  iconFileInput: document.getElementById("iconFileInput"),
  iconLibraryGrid: document.getElementById("iconLibraryGrid"),
  iconLibraryEmpty: document.getElementById("iconLibraryEmpty"),
  iconLibraryCount: document.getElementById("iconLibraryCount"),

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
  urlMatchesInput: document.getElementById("urlMatchesInput"),
  siteSummary: document.getElementById("siteSummary"),
  notesInput: document.getElementById("notesInput"),

  codeEditorMount: document.getElementById("codeEditorMount"),
  jumpTagsPanel: document.getElementById("jumpTagsPanel"),
  jumpTagsList: document.getElementById("jumpTagsList"),
  siteScriptEditorMount: document.getElementById("siteScriptEditorMount"),
  textRulesEditorMount: document.getElementById("textRulesEditorMount"),

  editorFindBar: document.getElementById("editorFindBar"),
  editorFindInput: document.getElementById("editorFindInput"),
  editorFindCount: document.getElementById("editorFindCount"),
  editorFindPrevBtn: document.getElementById("editorFindPrevBtn"),
  editorFindNextBtn: document.getElementById("editorFindNextBtn"),
  editorFindCloseBtn: document.getElementById("editorFindCloseBtn"),
  editorFindOpenBtns: Array.from(document.querySelectorAll(".editor-find-open-btn")),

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

/* Prevent CodeMirror setValue() calls during section switching from acting like user edits. */
let isProgrammaticEditorUpdate = false;
let colorSwatchRenderTimer = 0;
let jumpNavigatorRenderTimer = 0;

let codeEditor = null;
let siteScriptEditor = null;
let textRulesEditor = null;
let colorMarks = [];

function withProgrammaticEditorUpdate(callback) {
  const previous = isProgrammaticEditorUpdate;
  isProgrammaticEditorUpdate = true;
  try {
    return callback();
  } finally {
    isProgrammaticEditorUpdate = previous;
  }
}

function scheduleColorSwatchRender(delay = 90) {
  clearTimeout(colorSwatchRenderTimer);
  colorSwatchRenderTimer = setTimeout(() => {
    colorSwatchRenderTimer = 0;
    if (getSectionById(currentSection)) renderColorSwatches();
  }, delay);
}

function scheduleJumpNavigatorRender(delay = 110) {
  clearTimeout(jumpNavigatorRenderTimer);
  jumpNavigatorRenderTimer = setTimeout(() => {
    jumpNavigatorRenderTimer = 0;
    renderJumpTags();
  }, delay);
}

function refreshCurrentEditorLayout() {
  const editor = getEditorForCurrentSection();
  if (!editor) return;

  requestAnimationFrame(() => {
    editor.refresh();
  });
}

const editorFindState = {
  editor: null,
  query: "",
  matches: [],
  index: -1,
  refreshTimer: 0
};

const siteSearchState = {
  panel: null,
  input: null,
  count: null,
  results: null,
  openButton: null,
  matches: [],
  activeIndex: -1,
  refreshTimer: 0
};

const problemsState = {
  panel: null,
  list: null,
  summary: null,
  openButton: null,
  problems: [],
  refreshTimer: 0
};

const selectorUsageState = {
  panel: null,
  input: null,
  count: null,
  results: null,
  openButton: null,
  matches: [],
  activeIndex: -1,
  currentSelector: ""
};

let iconLibrary = {};
let backupDirectoryHandle = null;
let backupPermissionState = "unknown";
let lastExternalBackupAt = 0;

const globalLayout = {
  sections: [],
  sectionOrderVersion: 0,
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
  if (!isAutoApplying) setStatus("Default layout changed. Click Save Default Layout.");
}

function updateSaveSiteButtonState() {
  if (!els.saveSiteBtn) return;
  els.saveSiteBtn.classList.toggle("unsaved", dirtySite);
  els.saveSiteBtn.textContent = dirtySite ? "Save Current Site *" : "Save Current Site";
}

function markSiteDirty() {
  dirtySite = true;
  updateSaveSiteButtonState();
  if (!isAutoApplying) setStatus("Site changed. Click Save Current Site.");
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

/*________________________________________________________________________________________________________________________________________*/

function normalizeSharedHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.+$/, "");
}

/*________________________________________________________________________________________________________________________________________*/

function getSharedStyleMatchScore(ruleText, pageUrlText) {
  let rule = String(ruleText || "")
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
    .trim();

  if (!rule || rule.startsWith("#") || rule.startsWith("//")) return -1;

  let pageUrl = null;
  try {
    pageUrl = new URL(pageUrlText);
  } catch {
    return -1;
  }

  const pageHost = normalizeSharedHost(pageUrl.hostname);
  const pagePath = `${pageUrl.pathname || "/"}${pageUrl.search || ""}`;

  if (rule.startsWith("*.")) {
    const withoutWildcard = rule.slice(2);
    const slash = withoutWildcard.indexOf("/");
    const rawHost = slash === -1 ? withoutWildcard : withoutWildcard.slice(0, slash);
    const wantedPath = slash === -1 ? "" : withoutWildcard.slice(slash);
    const wantedHost = normalizeSharedHost(rawHost);

    if (!wantedHost) return -1;

    const hostMatches = pageHost === wantedHost || pageHost.endsWith(`.${wantedHost}`);
    if (!hostMatches) return -1;
    if (wantedPath && !pagePath.startsWith(wantedPath)) return -1;

    return wantedPath ? 7000 + wantedPath.length : 3000 + wantedHost.length;
  }

  let parsed = null;
  try {
    parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(rule) ? rule : `https://${rule}`);
  } catch {
    return -1;
  }

  const wantedHost = normalizeSharedHost(parsed.hostname);
  if (!wantedHost || pageHost !== wantedHost) return -1;

  const wantedPath = parsed.pathname || "/";
  const hasExplicitPath = wantedPath !== "/" || !!parsed.search;

  if (hasExplicitPath) {
    const wanted = `${wantedPath}${parsed.search || ""}`;
    if (!pagePath.startsWith(wanted)) return -1;
    return 10000 + wanted.length;
  }

  return 5000 + wantedHost.length;
}

/*________________________________________________________________________________________________________________________________________*/

function getCurrentSharedStyleRules() {
  const raw = els.urlMatchesInput?.value ?? siteData.urlMatches ?? "";
  const values = Array.isArray(raw) ? raw : String(raw || "").split(/\r?\n/);

  return values
    .map(value => String(value || "").trim())
    .filter(Boolean);
}

/*________________________________________________________________________________________________________________________________________*/

function isSharedStyleTabMatch(tab) {
  if (!isTabUsable(tab)) return false;

  return getCurrentSharedStyleRules().some(rule =>
    getSharedStyleMatchScore(rule, tab.url) >= 0
  );
}

/*________________________________________________________________________________________________________________________________________*/

function isCurrentSiteTabMatch(tab) {
  if (!isTabUsable(tab)) return false;

  const tabHost = normalizeSharedHost(safeHostname(tab.url));
  const sourceHost = normalizeSharedHost(currentHost);

  return tabHost === sourceHost || isSharedStyleTabMatch(tab);
}

function isTabUsable(tab) {
  return !!(tab && tab.id && tab.url && !String(tab.url).startsWith("chrome://") && !String(tab.url).startsWith("chrome-extension://"));
}

function isHostMatch(tab, host) {
  if (!tab || !host) return false;
  return normalizeSharedHost(safeHostname(tab.url)) === normalizeSharedHost(host);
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
  return tabs.find(tab => isCurrentSiteTabMatch(tab)) || null;
}

async function refreshLinkedTabContext(preferActive = true) {
  let chosen = null;

  if (linkedTabId) {
    const existing = await getTabById(linkedTabId);
    if (isCurrentSiteTabMatch(existing)) {
      chosen = existing;
    }
  }

  if (!chosen && preferActive) {
    const active = await getActiveTab();
    if (isCurrentSiteTabMatch(active)) {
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
    if (isCurrentSiteTabMatch(active)) {
      chosen = active;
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
    sectionOrderVersion: Number(globalStored?.sectionOrderVersion || 0),
    templateCssBySection: normalizeTemplateCssBySection(globalStored?.templateCssBySection, sections),
    templateSectionNotes: normalizeTemplateSectionNotes(globalStored?.templateSectionNotes, sections),
    templateTextRules: sanitizeLegacyCorruption(globalStored?.templateTextRules || ""),
    templateDomScript: sanitizeLegacyCorruption(globalStored?.templateDomScript || ""),
    templateScriptEnabled: globalStored?.templateScriptEnabled === true,
    templateScriptUseDollar: globalStored?.templateScriptUseDollar !== false,
    templateScriptWatchDom: globalStored?.templateScriptWatchDom !== false
  };
}

function normalizeUrlMatchesValue(record) {
  const raw = record?.urlMatches
    ?? record?.linkedUrls
    ?? record?.extraLinkedUrls
    ?? record?.urlMatchesText
    ?? record?.linkedHosts
    ?? "";

  if (Array.isArray(raw)) {
    return raw
      .map(value => String(value || "").trim())
      .filter(Boolean)
      .join("\n");
  }

  return String(raw || "")
    .split(/\r?\n/)
    .map(value => value.trim())
    .filter(Boolean)
    .join("\n");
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
    urlMatches: normalizeUrlMatchesValue(record),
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

/* ====================================================================================================
   SECTION ORDER
   The first time this version sees an older layout, it normalizes the saved section order once.
   After that, Manage Sections is the single source of truth and the sidebar follows it exactly.
   ==================================================================================================== */

function getStandardOrderedSections(sourceSections = globalLayout.sections) {
  const sections = Array.isArray(sourceSections)
    ? sourceSections.slice()
    : [];

  const normalizeLabel = value => String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\/_-]+/g, " ")
    .replace(/\s+/g, " ");

  const groups = {
    siteSettings: [],
    backgrounds: [],
    fonts: [],
    fontColors: [],
    sizes: [],
    images: [],
    icons: [],
    custom: [],
    misc: []
  };

  sections.forEach((section, originalIndex) => {
    const label = normalizeLabel(section.label);
    const item = { section, originalIndex, label };

    if (/^misc(?:\s+css)?(?:\s*\d+)?\b/i.test(label)) {
      groups.misc.push(item);
      return;
    }

    if (/\bsite\s+settings?\b/.test(label)) {
      groups.siteSettings.push(item);
      return;
    }

    if (/\bbackgrounds?\b/.test(label)) {
      groups.backgrounds.push(item);
      return;
    }

    if (/\bfont\b/.test(label) && /\b(color|colour|colors|colours)\b/.test(label)) {
      groups.fontColors.push(item);
      return;
    }

    if (/\b(font|fonts|typography)\b/.test(label)) {
      groups.fonts.push(item);
      return;
    }

    if (/\b(size|sizes|spacing|margin|padding|dimensions?)\b/.test(label)) {
      groups.sizes.push(item);
      return;
    }

    if (/\b(image|images|picture|pictures)\b/.test(label)) {
      groups.images.push(item);
      return;
    }

    if (/\b(icon|icons)\b/.test(label)) {
      groups.icons.push(item);
      return;
    }

    groups.custom.push(item);
  });

  const originalOrder = items => items
    .sort((a, b) => a.originalIndex - b.originalIndex)
    .map(item => item.section);

  const miscOrder = groups.misc
    .sort((a, b) => {
      const aNum = Number(a.label.match(/\d+/)?.[0] || Number.MAX_SAFE_INTEGER);
      const bNum = Number(b.label.match(/\d+/)?.[0] || Number.MAX_SAFE_INTEGER);

      if (aNum !== bNum) return aNum - bNum;
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    })
    .map(item => item.section);

  return [
    ...originalOrder(groups.siteSettings),
    ...originalOrder(groups.backgrounds),
    ...originalOrder(groups.fonts),
    ...originalOrder(groups.fontColors),
    ...originalOrder(groups.sizes),
    ...originalOrder(groups.images),
    ...originalOrder(groups.icons),
    ...originalOrder(groups.custom),
    ...miscOrder
  ];
}

function getSidebarOrderedSections() {
  // Manage Sections is authoritative after the one-time order migration.
  return Array.isArray(globalLayout.sections)
    ? globalLayout.sections.slice()
    : [];
}

function buildSidebar() {
  if (!els.sectionNav) return;

  const cssChildren = getSidebarOrderedSections().map(section => {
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

function cleanNavigatorLabel(value) {
  return String(value || "")
    .replace(/^\s*\/\*+\s*/, "")
    .replace(/\s*\*\/\s*$/, "")
    .replace(/^\s*\/\/\s*/, "")
    .replace(/^\s*#\s*/, "")
    .replace(/^\s*\*\s?/, "")
    .replace(/^[=\-_*\s]+/, "")
    .replace(/[=\-_*\s]+$/, "")
    .trim();
}

function addNavigatorItem(items, item) {
  const label = String(item?.label || "").trim();
  const line = Number(item?.line);
  if (!label || !Number.isFinite(line)) return;

  const normalized = label.toLowerCase();
  const duplicate = items.some(existing =>
    existing.label.toLowerCase() === normalized &&
    Math.abs(existing.line - line) <= 6
  );

  if (duplicate) return;

  items.push({
    label,
    line,
    ch: Number(item.ch) || 0,
    kind: item.kind || "item",
    level: Number(item.level) || 0
  });
}

function getCssNavigatorItems(editor) {
  if (!editor) return [];

  const doc = editor.getDoc();
  const text = doc.getValue();
  const items = [];
  const regex = /\/\*\s*mark\s*:\s*(.*?)\s*\*\//gi;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const label = String(match[1] || "").trim();
    if (!label) continue;

    const pos = doc.posFromIndex(match.index);
    addNavigatorItem(items, {
      label,
      line: pos.line,
      ch: pos.ch,
      kind: "mark",
      level: 0
    });
  }

  return items;
}

function getBannerLabel(lines, startLine) {
  for (let i = startLine + 1; i < Math.min(lines.length, startLine + 8); i++) {
    const raw = String(lines[i] || "");
    if (/\*\//.test(raw)) {
      const beforeClose = cleanNavigatorLabel(raw.split("*/")[0]);
      if (beforeClose && !/^[=\-*\s]+$/.test(beforeClose)) return { label: beforeClose, line: i };
      break;
    }

    const label = cleanNavigatorLabel(raw);
    if (!label) continue;
    if (/^[=\-*\s]+$/.test(label)) continue;
    return { label, line: i };
  }

  return null;
}

function getScriptNavigatorItems(editor) {
  if (!editor) return [];

  const lines = editor.getValue().split(/\r?\n/);
  const items = [];

  for (let i = 0; i < lines.length; i++) {
    const line = String(lines[i] || "");

    if (/\/\*\s*={8,}/.test(line)) {
      const banner = getBannerLabel(lines, i);
      if (banner) {
        addNavigatorItem(items, {
          label: banner.label,
          line: i,
          kind: "section",
          level: 0
        });
      }
      continue;
    }

    if (/\/\*\s*-{8,}/.test(line)) {
      const banner = getBannerLabel(lines, i);
      if (banner) {
        addNavigatorItem(items, {
          label: banner.label,
          line: i,
          kind: "functionHeader",
          level: 1
        });
      }
      continue;
    }

    const markMatch = line.match(/\/\*\s*mark\s*:\s*(.*?)\s*\*\//i);
    if (markMatch) {
      addNavigatorItem(items, {
        label: String(markMatch[1] || "").trim(),
        line: i,
        kind: "mark",
        level: 0
      });
      continue;
    }

    const functionMatch = line.match(/^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/);
    if (functionMatch) {
      addNavigatorItem(items, {
        label: `${functionMatch[1]}()`,
        line: i,
        kind: "function",
        level: 1
      });
      continue;
    }

    const arrowMatch = line.match(/^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/);
    if (arrowMatch) {
      addNavigatorItem(items, {
        label: `${arrowMatch[1]}()`,
        line: i,
        kind: "function",
        level: 1
      });
    }
  }

  return items.sort((a, b) => a.line - b.line);
}

function getTextRulesNavigatorItems(editor) {
  if (!editor) return [];

  const lines = editor.getValue().split(/\r?\n/);
  const items = [];

  for (let i = 0; i < lines.length; i++) {
    const line = String(lines[i] || "");

    const markMatch = line.match(/\/\*\s*mark\s*:\s*(.*?)\s*\*\//i);
    if (markMatch) {
      addNavigatorItem(items, {
        label: String(markMatch[1] || "").trim(),
        line: i,
        kind: "mark",
        level: 0
      });
      continue;
    }

    if (/\/\*\s*={5,}/.test(line) || /\/\*\s*-{5,}/.test(line)) {
      const banner = getBannerLabel(lines, i);
      if (banner) {
        addNavigatorItem(items, {
          label: banner.label,
          line: i,
          kind: "section",
          level: 0
        });
      }
      continue;
    }

    const headingMatch = line.match(/^\s*#\s+(.+?)\s*$/);
    if (headingMatch) {
      addNavigatorItem(items, {
        label: headingMatch[1],
        line: i,
        kind: "section",
        level: 0
      });
    }
  }

  return items;
}

function getJumpTags() {
  const editor = getEditorForCurrentSection();
  if (!editor) return [];

  if (currentSection === "siteScript") return getScriptNavigatorItems(editor);
  if (currentSection === "textRules") return getTextRulesNavigatorItems(editor);
  if (getSectionById(currentSection)) return getCssNavigatorItems(editor);
  return [];
}

function getNavigatorMount() {
  if (currentSection === "siteScript") return els.siteScriptEditorMount;
  if (currentSection === "textRules") return els.textRulesEditorMount;
  if (getSectionById(currentSection)) return els.codeEditorMount;
  return null;
}

function placeJumpNavigatorPanel() {
  if (!els.jumpTagsPanel) return null;

  const mount = getNavigatorMount();
  const rightHost = document.getElementById("bssRightToolsNavigatorBody");

  if (rightHost) {
    if (els.jumpTagsPanel.parentElement !== rightHost) {
      rightHost.appendChild(els.jumpTagsPanel);
    }

    els.jumpTagsPanel.classList.toggle("hidden", !mount);
    els.jumpTagsPanel.classList.add("bss-jump-navigator");
    return mount;
  }

  if (!mount || !mount.parentElement) {
    els.jumpTagsPanel.classList.add("hidden");
    return null;
  }

  if (els.jumpTagsPanel.nextElementSibling !== mount || els.jumpTagsPanel.parentElement !== mount.parentElement) {
    mount.parentElement.insertBefore(els.jumpTagsPanel, mount);
  }

  els.jumpTagsPanel.classList.remove("hidden");
  els.jumpTagsPanel.classList.add("bss-jump-navigator");
  return mount;
}

function getNavigatorScopeLabel() {
  if (currentSection === "siteScript") return "Site Script";
  if (currentSection === "textRules") return "Text Match Rules";

  const section = getSectionById(currentSection);
  return section?.label || "CSS";
}

function jumpToTag(tag) {
  const editor = getEditorForCurrentSection();
  if (!editor || !tag) return;

  const doc = editor.getDoc();
  const line = Math.max(0, Math.min(tag.line, doc.lineCount() - 1));
  const pos = { line, ch: Math.max(0, tag.ch || 0) };

  editor.focus();
  editor.setCursor(pos);
  editor.scrollIntoView({ from: pos, to: pos }, 120);

  const coords = editor.charCoords(pos, "local");
  const scroll = editor.getScrollInfo();
  editor.scrollTo(scroll.left, Math.max(0, coords.top - 70));

  updateActiveJumpTag();
}

function updateActiveJumpTag() {
  if (!els.jumpTagsList) return;

  const editor = getEditorForCurrentSection();
  if (!editor) return;

  const cursorLine = editor.getCursor().line;

  /* Right-side Navigator: keep the current MARK/function visibly highlighted. */
  const buttons = Array.from(
    els.jumpTagsList.querySelectorAll(".jump-navigator-item[data-line]")
  );

  if (buttons.length) {
    let activeButton = null;

    for (const button of buttons) {
      const line = Number(button.dataset.line);
      if (Number.isFinite(line) && line <= cursorLine) activeButton = button;
    }

    buttons.forEach(button => {
      button.classList.toggle("is-active", button === activeButton);
    });

    activeButton?.scrollIntoView({ block: "nearest" });
    return;
  }

  /* Fallback layout: retain the compact dropdown behavior. */
  const select = els.jumpTagsList.querySelector(".jump-navigator-select");
  if (!select) return;

  const options = Array.from(select.options).filter(option => option.dataset.line !== undefined);
  let active = null;

  for (const option of options) {
    const line = Number(option.dataset.line);
    if (Number.isFinite(line) && line <= cursorLine) active = option;
  }

  select.value = active ? active.value : "";
}

function injectJumpNavigatorStyles() {
  if (document.getElementById("bss-jump-navigator-style")) return;

  const style = document.createElement("style");
  style.id = "bss-jump-navigator-style";
  style.textContent = `
    .bss-jump-navigator {
      display: grid;
      grid-template-columns: auto minmax(260px, 1fr) auto;
      align-items: center;
      gap: 10px;
    }

    .bss-jump-navigator .jump-tags-title {
      margin: 0;
      white-space: nowrap;
    }

    .bss-jump-navigator .jump-tags-list {
      display: contents;
    }

    .jump-navigator-select {
      width: 100%;
      min-width: 0;
      padding: 7px 34px 7px 10px;
      border: 1px solid #795000;
      border-radius: 8px;
      background: #111;
      color: #fff;
      font: inherit;
      cursor: pointer;
    }

    .jump-navigator-select:focus {
      outline: 1px solid #ffb000;
      outline-offset: 1px;
    }

    .jump-navigator-count {
      color: #aaa;
      font-size: 12px;
      white-space: nowrap;
    }

    .jump-tags-empty {
      color: #aaa;
      font-size: 13px;
    }

    @media (max-width: 850px) {
      .bss-jump-navigator {
        grid-template-columns: 1fr;
      }
    }
  `;
  document.head.appendChild(style);
}

function renderJumpTags() {
  if (!els.jumpTagsPanel || !els.jumpTagsList) return;

  injectJumpNavigatorStyles();
  const mount = placeJumpNavigatorPanel();
  const editor = getEditorForCurrentSection();

  if (!mount || !editor) {
    els.jumpTagsPanel.classList.add("hidden");
    return;
  }

  const inRightPanel = !!els.jumpTagsPanel.closest(".bss-right-tools");
  const title = els.jumpTagsPanel.querySelector(".jump-tags-title");

  if (title) {
    title.textContent = inRightPanel
      ? `Navigator — ${getNavigatorScopeLabel()}`
      : "Jump Navigator";
  }

  const items = getJumpTags();
  els.jumpTagsList.innerHTML = "";

  if (!items.length) {
    const empty = document.createElement("div");
    empty.className = "jump-tags-empty";
    empty.textContent = currentSection === "siteScript"
      ? "No section headers or functions found yet."
      : currentSection === "textRules"
        ? "No headings found yet."
        : "No MARK comments yet.";
    els.jumpTagsList.appendChild(empty);
    return;
  }

  /*
   * In the right-side panel the whole point is to SEE the MARKs.
   * Render them as a vertical clickable list instead of hiding them in a select box.
   */
  if (inRightPanel) {
    const list = document.createElement("div");
    list.className = "jump-navigator-items";

    items.forEach((item, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `jump-navigator-item kind-${item.kind || "item"}`;
      button.dataset.index = String(index);
      button.dataset.line = String(item.line);
      button.title = `Jump to line ${item.line + 1}`;

      const name = document.createElement("span");
      name.className = "jump-navigator-item-name";

      let prefix = "";
      if (item.kind === "section") prefix = "◆ ";
      else if (item.kind === "function" || item.kind === "functionHeader") prefix = "↳ ";
      else if (item.kind === "mark") prefix = "• ";

      name.textContent = `${prefix}${item.label}`;

      const line = document.createElement("span");
      line.className = "jump-navigator-item-line";
      line.textContent = String(item.line + 1);

      button.append(name, line);
      button.addEventListener("click", () => jumpToTag(items[index]));
      list.appendChild(button);
    });

    const count = document.createElement("div");
    count.className = "jump-navigator-count";
    count.textContent = `${items.length} jump ${items.length === 1 ? "point" : "points"}`;

    els.jumpTagsList.append(list, count);
    updateActiveJumpTag();
    return;
  }

  /* Fallback if the right tools panel is unavailable. */
  const select = document.createElement("select");
  select.className = "jump-navigator-select";
  select.title = `Jump within ${getNavigatorScopeLabel()}`;

  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = `Jump To… — ${getNavigatorScopeLabel()}`;
  select.appendChild(placeholder);

  items.forEach((item, index) => {
    const option = document.createElement("option");
    option.value = String(index);
    option.dataset.line = String(item.line);

    let prefix = "";
    if (item.kind === "section") prefix = "◆ ";
    else if (item.kind === "mark") prefix = "• ";
    else if (item.level > 0) prefix = "↳ ";

    option.textContent = `${prefix}${item.label}   ·   line ${item.line + 1}`;
    select.appendChild(option);
  });

  select.addEventListener("change", () => {
    const index = Number(select.value);
    if (!Number.isInteger(index) || !items[index]) return;
    jumpToTag(items[index]);
  });

  const count = document.createElement("span");
  count.className = "jump-navigator-count";
  count.textContent = `${items.length} jump ${items.length === 1 ? "point" : "points"}`;

  els.jumpTagsList.append(select, count);
  updateActiveJumpTag();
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
      "Ctrl-F": cm => openEditorFind(cm),
      "Cmd-F": cm => openEditorFind(cm),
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
      "Ctrl-F": cm => openEditorFind(cm),
      "Cmd-F": cm => openEditorFind(cm),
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
      "Ctrl-F": cm => openEditorFind(cm),
      "Cmd-F": cm => openEditorFind(cm),
      F9: () => sortSelectionInFocusedEditor(),
      Tab: cm => cm.replaceSelection("  ", "end")
    }
  });

  codeEditor.on("focus", () => {
    activeEditorKind = "code";
  });

  codeEditor.on("cursorActivity", () => {
    activeEditorKind = "code";
    updateActiveJumpTag();
  });

  codeEditor.on("change", () => {
    if (isProgrammaticEditorUpdate) return;
    if (!getSectionById(currentSection)) return;

    syncCurrentCodeIntoSiteData();
    scheduleColorSwatchRender(90);
    scheduleJumpNavigatorRender(120);

    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
  });

  /*
   * Do not rebuild every color bookmark on scroll or CodeMirror refresh.
   * The bookmarks already track the document. Rebuilding them here caused
   * several full-document passes every time a section/tool tab changed.
   */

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
    updateActiveJumpTag();
  });

  siteScriptEditor.on("change", () => {
    if (isProgrammaticEditorUpdate) return;
    siteData.domScript = siteScriptEditor.getValue();
    scheduleJumpNavigatorRender(120);
    markSiteDirty();
    scheduleAutoApply();
    scheduleLivePreview();
  });

  textRulesEditor.on("focus", () => {
    activeEditorKind = "textRules";
  });

  textRulesEditor.on("cursorActivity", () => {
    activeEditorKind = "textRules";
    updateActiveJumpTag();
  });

  textRulesEditor.on("change", () => {
    if (isProgrammaticEditorUpdate) return;
    siteData.textRules = textRulesEditor.getValue();
    scheduleJumpNavigatorRender(120);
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

/* ====================================================================================================
   FIND IN ACTIVE EDITOR
   Searches ONLY the current CodeMirror editor. It never searches the Styler sidebar or other UI text.
   ==================================================================================================== */

function getEditorForCurrentSection() {
  if (currentSection === "siteScript") return siteScriptEditor;
  if (currentSection === "textRules") return textRulesEditor;
  if (getSectionById(currentSection)) return codeEditor;
  return null;
}

function injectEditorFindStyles() {
  if (document.getElementById("bss-editor-find-style")) return;

  const style = document.createElement("style");
  style.id = "bss-editor-find-style";
  style.textContent = `
    .editor-find-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-bottom: 1px solid #7b4206;
      background: linear-gradient(180deg, #1a0d00 0%, #080808 100%);
      box-sizing: border-box;
    }

    .editor-find-bar[hidden] {
      display: none !important;
    }

    .editor-find-scope {
      color: #f0e890;
      font-weight: 800;
      white-space: nowrap;
    }

    #editorFindInput {
      flex: 1 1 420px;
      min-width: 180px;
      max-width: 720px;
      height: 34px;
      padding: 6px 10px;
      border: 1px solid #805016;
      border-radius: 8px;
      outline: none;
      background: #0b0b0b;
      color: #fff;
      -webkit-text-fill-color: #fff;
      font: 700 14px/1.2 Consolas, "Courier New", monospace;
      box-sizing: border-box;
    }

    #editorFindInput:focus {
      border-color: #d18a27;
      box-shadow: 0 0 0 2px rgba(209, 138, 39, .20);
    }

    .editor-find-count {
      min-width: 68px;
      color: #e0b880;
      font-weight: 800;
      text-align: center;
      white-space: nowrap;
    }
  `;

  (document.head || document.documentElement).appendChild(style);
}

function findEditorMatches(text, query) {
  const matches = [];
  const needle = String(query || "");
  if (!needle) return matches;

  const haystack = String(text || "").toLowerCase();
  const lowerNeedle = needle.toLowerCase();
  let start = 0;

  while (start <= haystack.length - lowerNeedle.length) {
    const found = haystack.indexOf(lowerNeedle, start);
    if (found === -1) break;

    matches.push({
      from: found,
      to: found + needle.length
    });

    start = found + Math.max(1, needle.length);
  }

  return matches;
}

function updateEditorFindCount() {
  if (!els.editorFindCount) return;

  const total = editorFindState.matches.length;
  const current = total && editorFindState.index >= 0
    ? editorFindState.index + 1
    : 0;

  els.editorFindCount.textContent = `${current} of ${total}`;
}

function selectEditorFindMatch(index) {
  const editor = editorFindState.editor;
  if (!editor || !editorFindState.matches.length) {
    editorFindState.index = -1;
    updateEditorFindCount();
    return;
  }

  const total = editorFindState.matches.length;
  const normalized = ((index % total) + total) % total;
  const match = editorFindState.matches[normalized];
  const doc = editor.getDoc();
  const from = doc.posFromIndex(match.from);
  const to = doc.posFromIndex(match.to);

  editorFindState.index = normalized;
  doc.setSelection(from, to);
  editor.scrollIntoView({ from, to }, 120);
  updateEditorFindCount();
}

function refreshEditorFind(preferCursor = false) {
  const editor = editorFindState.editor || getEditorForCurrentSection();
  const query = String(els.editorFindInput?.value || "");

  editorFindState.editor = editor;
  editorFindState.query = query;

  if (!editor || !query) {
    editorFindState.matches = [];
    editorFindState.index = -1;
    updateEditorFindCount();
    return;
  }

  const doc = editor.getDoc();
  editorFindState.matches = findEditorMatches(doc.getValue(), query);

  if (!editorFindState.matches.length) {
    editorFindState.index = -1;
    updateEditorFindCount();
    return;
  }

  if (!preferCursor && editorFindState.index >= 0) {
    const safeIndex = Math.min(editorFindState.index, editorFindState.matches.length - 1);
    selectEditorFindMatch(safeIndex);
    return;
  }

  const cursorIndex = doc.indexFromPos(editor.getCursor("from"));
  const nextIndex = editorFindState.matches.findIndex(match => match.from >= cursorIndex);
  selectEditorFindMatch(nextIndex >= 0 ? nextIndex : 0);
}

function scheduleEditorFindRefresh() {
  if (els.editorFindBar?.hidden !== false) return;

  clearTimeout(editorFindState.refreshTimer);
  editorFindState.refreshTimer = setTimeout(() => {
    refreshEditorFind(false);
  }, 80);
}

function moveEditorFind(direction) {
  if (els.editorFindBar?.hidden !== false) {
    openEditorFind();
    return;
  }

  if (!editorFindState.matches.length) {
    refreshEditorFind(true);
    return;
  }

  selectEditorFindMatch(editorFindState.index + direction);
  els.editorFindInput?.focus({ preventScroll: true });
}

function openEditorFind(editor = null) {
  const targetEditor = editor || getEditorForCurrentSection();
  if (!targetEditor || !els.editorFindBar || !els.editorFindInput) return;

  if (typeof rightToolsShowTab === "function") rightToolsShowTab("search");
  closeSiteSearch(false);
  closeProblemsPanel(false);
  closeSelectorUsage(false);

  injectEditorFindStyles();
  editorFindState.editor = targetEditor;
  editorFindState.index = -1;
  els.editorFindBar.hidden = false;

  if (!els.editorFindInput.value && targetEditor.somethingSelected()) {
    const selected = targetEditor.getSelection();
    if (selected && !selected.includes("\n") && selected.length <= 120) {
      els.editorFindInput.value = selected;
    }
  }

  refreshEditorFind(true);
  els.editorFindInput.focus({ preventScroll: true });
  els.editorFindInput.select();
}

function closeEditorFind(focusEditor = true) {
  if (!els.editorFindBar) return;

  els.editorFindBar.hidden = true;
  clearTimeout(editorFindState.refreshTimer);

  if (focusEditor) {
    (editorFindState.editor || getEditorForCurrentSection())?.focus();
  }
}

function initEditorFind() {
  injectEditorFindStyles();

  els.editorFindOpenBtns.forEach(button => {
    button.addEventListener("click", () => {
      const kind = button.dataset.findEditor;
      const editor = kind === "script"
        ? siteScriptEditor
        : kind === "textRules"
          ? textRulesEditor
          : codeEditor;

      openEditorFind(editor);
    });
  });

  els.editorFindInput?.addEventListener("input", () => {
    editorFindState.index = -1;
    refreshEditorFind(true);
  });

  els.editorFindInput?.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      moveEditorFind(event.shiftKey ? -1 : 1);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeEditorFind();
    }
  });

  els.editorFindPrevBtn?.addEventListener("click", () => moveEditorFind(-1));
  els.editorFindNextBtn?.addEventListener("click", () => moveEditorFind(1));
  els.editorFindCloseBtn?.addEventListener("click", () => closeEditorFind());

  [codeEditor, siteScriptEditor, textRulesEditor].forEach(editor => {
    editor?.on("change", scheduleEditorFindRefresh);
  });
}


/* ====================================================================================================
   SEARCH ENTIRE SITE
   ----------------------------------------------------------------------------------------------------
   Ctrl+Shift+F searches every CSS section, Site Script, and Text Match Rules for the current site.
   Clicking a result switches to the correct section, selects the exact match, and scrolls it into view.
   Ctrl+F remains the smaller "Find in active editor" tool.
   ==================================================================================================== */

function injectSiteSearchStyles() {
  if (document.getElementById("bss-site-search-style")) return;

  const style = document.createElement("style");
  style.id = "bss-site-search-style";
  style.textContent = `
    #siteSearchOpenBtn {
      white-space: nowrap;
    }

    .site-search-panel {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      padding: 10px 16px 12px;
      border-bottom: 1px solid #7b4206;
      background: linear-gradient(180deg, #170b00 0%, #090909 100%);
      box-sizing: border-box;
    }

    .site-search-panel[hidden] {
      display: none !important;
    }

    .site-search-toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .site-search-scope {
      color: #f0e890;
      font-weight: 800;
      white-space: nowrap;
    }

    .site-search-input {
      flex: 1 1 420px;
      min-width: 190px;
      max-width: 760px;
      height: 34px;
      padding: 6px 10px;
      border: 1px solid #805016;
      border-radius: 8px;
      outline: none;
      background: #0b0b0b;
      color: #fff;
      -webkit-text-fill-color: #fff;
      font: 700 14px/1.2 Consolas, "Courier New", monospace;
      box-sizing: border-box;
    }

    .site-search-input:focus {
      border-color: #d18a27;
      box-shadow: 0 0 0 2px rgba(209, 138, 39, .20);
    }

    .site-search-count {
      min-width: 150px;
      color: #e0b880;
      font-weight: 800;
      text-align: center;
      white-space: nowrap;
    }

    .site-search-results {
      max-height: 42vh;
      overflow: auto;
      border: 1px solid #3d2b16;
      border-radius: 9px;
      background: #080808;
      scrollbar-width: thin;
    }

    .site-search-empty {
      padding: 14px;
      color: #aaa;
      font-size: 14px;
    }

    .site-search-result {
      display: block;
      width: 100%;
      padding: 9px 11px 10px;
      border: 0;
      border-bottom: 1px solid #242424;
      background: transparent;
      color: #fff;
      -webkit-text-fill-color: #fff;
      text-align: left;
      cursor: pointer;
      box-sizing: border-box;
    }

    .site-search-result:last-child {
      border-bottom: 0;
    }

    .site-search-result:hover,
    .site-search-result.is-active {
      background: #1b1208;
      filter: brightness(115%);
    }

    .site-search-result-meta {
      display: flex;
      flex-wrap: wrap;
      gap: 7px;
      margin-bottom: 4px;
      color: #e0b880;
      -webkit-text-fill-color: #e0b880;
      font-weight: 800;
      font-size: 13px;
    }

    .site-search-result-kind {
      color: #aaa;
      -webkit-text-fill-color: #aaa;
      font-weight: 700;
    }

    .site-search-result-code {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      word-break: normal;
      color: #fff;
      -webkit-text-fill-color: #fff;
      font: 13px/1.45 Consolas, "Courier New", monospace;
    }

    .site-search-result-code mark {
      padding: 0 1px;
      border-radius: 2px;
      background: #705c00;
      color: #fff;
      -webkit-text-fill-color: #fff;
    }

    .site-search-limit-note {
      padding: 8px 11px;
      border-top: 1px solid #47300e;
      color: #e0b880;
      font-size: 12px;
    }

    @media (max-width: 900px) {
      .site-search-count {
        min-width: 0;
      }
    }
  `;

  (document.head || document.documentElement).appendChild(style);
}

function buildSiteSearchUi() {
  if (siteSearchState.panel) return;

  injectSiteSearchStyles();

  const headerRight = document.querySelector(".header-right");
  if (headerRight && !document.getElementById("siteSearchOpenBtn")) {
    const button = document.createElement("button");
    button.id = "siteSearchOpenBtn";
    button.type = "button";
    button.className = "btn btn-blue slim";
    button.textContent = "Search Site";
    button.title = "Search all CSS sections, Site Script, and Text Match Rules (Ctrl+Shift+F)";
    headerRight.insertBefore(button, els.helpBtn || headerRight.firstChild);
    siteSearchState.openButton = button;
  } else {
    siteSearchState.openButton = document.getElementById("siteSearchOpenBtn");
  }

  const panel = document.createElement("div");
  panel.id = "siteSearchPanel";
  panel.className = "site-search-panel";
  panel.hidden = true;

  const toolbar = document.createElement("div");
  toolbar.className = "site-search-toolbar";

  const scope = document.createElement("div");
  scope.className = "site-search-scope";
  scope.textContent = "Search entire site";

  const input = document.createElement("input");
  input.id = "siteSearchInput";
  input.className = "site-search-input";
  input.type = "search";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "Search all code...";
  input.setAttribute("aria-label", "Search all site code");

  const count = document.createElement("div");
  count.className = "site-search-count";
  count.textContent = "0 matches";

  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "btn btn-amber slim";
  prev.textContent = "Previous";
  prev.title = "Open previous result (Shift+Enter)";

  const next = document.createElement("button");
  next.type = "button";
  next.className = "btn btn-amber slim";
  next.textContent = "Next";
  next.title = "Open next result (Enter)";

  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn btn-red slim";
  close.textContent = "Close";
  close.title = "Close Search Entire Site (Esc)";

  toolbar.append(scope, input, count, prev, next, close);

  const results = document.createElement("div");
  results.className = "site-search-results";
  results.setAttribute("role", "list");

  panel.append(toolbar, results);

  const insertionPoint = els.editorFindBar;
  if (insertionPoint?.parentElement) {
    insertionPoint.insertAdjacentElement("afterend", panel);
  } else {
    document.querySelector(".editor-header")?.insertAdjacentElement("afterend", panel);
  }

  siteSearchState.panel = panel;
  siteSearchState.input = input;
  siteSearchState.count = count;
  siteSearchState.results = results;

  siteSearchState.openButton?.addEventListener("click", openSiteSearch);
  close.addEventListener("click", () => closeSiteSearch());
  prev.addEventListener("click", () => moveSiteSearch(-1, true));
  next.addEventListener("click", () => moveSiteSearch(1, true));

  input.addEventListener("input", () => {
    siteSearchState.activeIndex = -1;
    refreshSiteSearch();
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      moveSiteSearch(event.shiftKey ? -1 : 1, true);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeSiteSearch();
    }
  });
}

function getSiteSearchSources() {
  syncCurrentCodeIntoSiteData();

  const sources = globalLayout.sections.map(section => ({
    sectionId: section.id,
    label: section.label || section.id,
    kind: "CSS",
    text: String(siteData.cssBySection?.[section.id] || "")
  }));

  sources.push({
    sectionId: "siteScript",
    label: "Site Script",
    kind: "JavaScript",
    text: String(siteScriptEditor?.getValue() ?? siteData.domScript ?? "")
  });

  sources.push({
    sectionId: "textRules",
    label: "Text Match Rules",
    kind: "Text Rules",
    text: String(textRulesEditor?.getValue() ?? siteData.textRules ?? "")
  });

  return sources;
}

function collectSiteSearchMatches(query) {
  const needle = String(query || "");
  if (!needle) return [];

  const lowerNeedle = needle.toLowerCase();
  const matches = [];

  for (const source of getSiteSearchSources()) {
    const lines = String(source.text || "").split(/\r?\n/);

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
      const lineText = lines[lineIndex];
      const lowerLine = lineText.toLowerCase();
      let start = 0;

      while (start <= lowerLine.length - lowerNeedle.length) {
        const found = lowerLine.indexOf(lowerNeedle, start);
        if (found === -1) break;

        matches.push({
          sectionId: source.sectionId,
          sectionLabel: source.label,
          kind: source.kind,
          line: lineIndex,
          ch: found,
          length: needle.length,
          lineText
        });

        start = found + Math.max(1, lowerNeedle.length);
      }
    }
  }

  return matches;
}

function appendHighlightedSearchLine(container, lineText, ch, length) {
  const text = String(lineText || "");
  const start = Math.max(0, Math.min(Number(ch) || 0, text.length));
  const end = Math.max(start, Math.min(start + Math.max(0, Number(length) || 0), text.length));

  container.append(document.createTextNode(text.slice(0, start)));

  if (end > start) {
    const mark = document.createElement("mark");
    mark.textContent = text.slice(start, end);
    container.append(mark);
  }

  container.append(document.createTextNode(text.slice(end)));
}

function updateSiteSearchActiveRow() {
  const list = siteSearchState.results;
  if (!list) return;

  list.querySelectorAll(".site-search-result").forEach((row, index) => {
    row.classList.toggle("is-active", index === siteSearchState.activeIndex);
  });

  const active = list.querySelector(`.site-search-result[data-search-index="${siteSearchState.activeIndex}"]`);
  active?.scrollIntoView({ block: "nearest" });
}

function renderSiteSearchResults() {
  const results = siteSearchState.results;
  if (!results) return;

  results.innerHTML = "";

  const query = String(siteSearchState.input?.value || "");
  const total = siteSearchState.matches.length;
  const sectionCount = new Set(siteSearchState.matches.map(match => match.sectionId)).size;

  if (siteSearchState.count) {
    siteSearchState.count.textContent = total
      ? `${total} ${total === 1 ? "match" : "matches"} · ${sectionCount} ${sectionCount === 1 ? "section" : "sections"}`
      : "0 matches";
  }

  if (!query) {
    const empty = document.createElement("div");
    empty.className = "site-search-empty";
    empty.textContent = "Type something to search every CSS section, Site Script, and Text Match Rules.";
    results.appendChild(empty);
    return;
  }

  if (!total) {
    const empty = document.createElement("div");
    empty.className = "site-search-empty";
    empty.textContent = `No code matches “${query}”.`;
    results.appendChild(empty);
    return;
  }

  const renderLimit = 1500;
  const visibleMatches = siteSearchState.matches.slice(0, renderLimit);
  const fragment = document.createDocumentFragment();

  visibleMatches.forEach((match, index) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "site-search-result";
    row.dataset.searchIndex = String(index);
    row.setAttribute("role", "listitem");
    row.title = `Open ${match.sectionLabel}, line ${match.line + 1}`;

    const meta = document.createElement("div");
    meta.className = "site-search-result-meta";

    const sectionName = document.createElement("span");
    sectionName.textContent = `${match.sectionLabel} · line ${match.line + 1}`;

    const kind = document.createElement("span");
    kind.className = "site-search-result-kind";
    kind.textContent = match.kind;

    meta.append(sectionName, kind);

    const code = document.createElement("div");
    code.className = "site-search-result-code";
    appendHighlightedSearchLine(code, match.lineText, match.ch, match.length);

    row.append(meta, code);
    row.addEventListener("click", () => {
      siteSearchState.activeIndex = index;
      updateSiteSearchActiveRow();
      openSiteSearchResult(index, false);
    });

    fragment.appendChild(row);
  });

  results.appendChild(fragment);

  if (total > renderLimit) {
    const note = document.createElement("div");
    note.className = "site-search-limit-note";
    note.textContent = `Showing the first ${renderLimit} of ${total} matches. Add more text to narrow the search.`;
    results.appendChild(note);
  }

  updateSiteSearchActiveRow();
}

function refreshSiteSearch() {
  if (!siteSearchState.panel || siteSearchState.panel.hidden) return;

  const query = String(siteSearchState.input?.value || "");
  siteSearchState.matches = collectSiteSearchMatches(query);

  if (!siteSearchState.matches.length) {
    siteSearchState.activeIndex = -1;
  } else if (siteSearchState.activeIndex >= siteSearchState.matches.length) {
    siteSearchState.activeIndex = siteSearchState.matches.length - 1;
  }

  renderSiteSearchResults();
}

function scheduleSiteSearchRefresh() {
  if (!siteSearchState.panel || siteSearchState.panel.hidden) return;

  clearTimeout(siteSearchState.refreshTimer);
  siteSearchState.refreshTimer = setTimeout(refreshSiteSearch, 90);
}

function openSiteSearch() {
  buildSiteSearchUi();
  if (!siteSearchState.panel || !siteSearchState.input) return;

  if (typeof rightToolsShowTab === "function") rightToolsShowTab("search");
  closeEditorFind(false);
  closeProblemsPanel(false);
  closeSelectorUsage(false);
  siteSearchState.panel.hidden = false;

  const editor = getEditorForCurrentSection();
  if (!siteSearchState.input.value && editor?.somethingSelected()) {
    const selected = editor.getSelection();
    if (selected && !selected.includes("\n") && selected.length <= 120) {
      siteSearchState.input.value = selected;
    }
  }

  siteSearchState.activeIndex = -1;
  refreshSiteSearch();
  siteSearchState.input.focus({ preventScroll: true });
  siteSearchState.input.select();
}

function closeSiteSearch(focusEditor = true) {
  if (!siteSearchState.panel) return;

  siteSearchState.panel.hidden = true;
  clearTimeout(siteSearchState.refreshTimer);

  if (focusEditor) {
    getEditorForCurrentSection()?.focus();
  }
}

function openSiteSearchResult(index, keepSearchFocus = false) {
  const total = siteSearchState.matches.length;
  if (!total) return;

  const normalized = ((index % total) + total) % total;
  const match = siteSearchState.matches[normalized];
  siteSearchState.activeIndex = normalized;
  updateSiteSearchActiveRow();

  switchSection(match.sectionId);

  setTimeout(() => {
    const editor = getEditorForCurrentSection();
    if (!editor) return;

    const doc = editor.getDoc();
    const line = Math.max(0, Math.min(match.line, doc.lineCount() - 1));
    const lineText = doc.getLine(line) || "";
    const fromCh = Math.max(0, Math.min(match.ch, lineText.length));
    const toCh = Math.max(fromCh, Math.min(fromCh + match.length, lineText.length));
    const from = { line, ch: fromCh };
    const to = { line, ch: toCh };

    doc.setSelection(from, to);
    editor.scrollIntoView({ from, to }, 140);

    const coords = editor.charCoords(from, "local");
    const scroll = editor.getScrollInfo();
    editor.scrollTo(scroll.left, Math.max(0, coords.top - 90));

    if (keepSearchFocus) {
      siteSearchState.input?.focus({ preventScroll: true });
    } else {
      editor.focus();
    }
  }, 35);
}

function moveSiteSearch(direction, keepSearchFocus = true) {
  if (!siteSearchState.panel || siteSearchState.panel.hidden) {
    openSiteSearch();
    return;
  }

  if (!siteSearchState.matches.length) {
    refreshSiteSearch();
    return;
  }

  const startIndex = siteSearchState.activeIndex < 0
    ? (direction < 0 ? 0 : -1)
    : siteSearchState.activeIndex;

  openSiteSearchResult(startIndex + direction, keepSearchFocus);
}

function initSiteSearch() {
  buildSiteSearchUi();

  [codeEditor, siteScriptEditor, textRulesEditor].forEach(editor => {
    editor?.on("change", scheduleSiteSearchRefresh);
  });

  document.addEventListener(
    "keydown",
    event => {
      const key = String(event.key || "").toLowerCase();

      if ((event.ctrlKey || event.metaKey) && event.shiftKey && !event.altKey && key === "f") {
        event.preventDefault();
        event.stopImmediatePropagation();
        openSiteSearch();
        return;
      }

      if (event.key === "Escape" && siteSearchState.panel?.hidden === false) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeSiteSearch();
      }
    },
    true
  );
}



/* ====================================================================================================
   FIND SELECTOR USAGE
   ----------------------------------------------------------------------------------------------------
   Finds the CSS selector at the cursor (or the current one-line selection) and shows every exact use
   across every CSS section. The first occurrence is labeled "First use"; all later matches are usages.
   Alt+F12 opens the tool from any CSS section.
   ==================================================================================================== */

function injectSelectorUsageStyles() {
  if (document.getElementById("bss-selector-usage-style")) return;

  const style = document.createElement("style");
  style.id = "bss-selector-usage-style";
  style.textContent = `
    #selectorUsageOpenBtn {
      white-space: nowrap;
    }

    .selector-usage-panel {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      padding: 10px 16px 12px;
      border-bottom: 1px solid #7b4206;
      background: linear-gradient(180deg, #170b00 0%, #080808 100%);
      box-sizing: border-box;
    }

    .selector-usage-panel[hidden] {
      display: none !important;
    }

    .selector-usage-toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .selector-usage-title {
      color: #f0e890;
      font-weight: 800;
      white-space: nowrap;
    }

    .selector-usage-input {
      flex: 1 1 420px;
      min-width: 190px;
      max-width: 760px;
      height: 34px;
      padding: 6px 10px;
      border: 1px solid #805016;
      border-radius: 8px;
      outline: none;
      background: #0b0b0b;
      color: #fff;
      -webkit-text-fill-color: #fff;
      font: 700 14px/1.2 Consolas, "Courier New", monospace;
      box-sizing: border-box;
    }

    .selector-usage-input:focus {
      border-color: #d18a27;
      box-shadow: 0 0 0 2px rgba(209, 138, 39, .20);
    }

    .selector-usage-count {
      min-width: 125px;
      color: #e0b880;
      font-weight: 800;
      text-align: center;
      white-space: nowrap;
    }

    .selector-usage-results {
      max-height: 38vh;
      overflow: auto;
      border: 1px solid #3d2b16;
      border-radius: 9px;
      background: #080808;
      scrollbar-width: thin;
    }

    .selector-usage-empty {
      padding: 14px;
      color: #aaa;
      font-size: 14px;
    }

    .selector-usage-result {
      display: block;
      width: 100%;
      padding: 9px 11px 10px;
      border: 0;
      border-bottom: 1px solid #242424;
      background: transparent;
      color: #fff;
      -webkit-text-fill-color: #fff;
      text-align: left;
      cursor: pointer;
      box-sizing: border-box;
    }

    .selector-usage-result:last-child {
      border-bottom: 0;
    }

    .selector-usage-result:hover,
    .selector-usage-result.is-active {
      background: #1b1208;
      filter: brightness(115%);
    }

    .selector-usage-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
      margin-bottom: 4px;
      color: #e0b880;
      -webkit-text-fill-color: #e0b880;
      font-weight: 800;
      font-size: 13px;
    }

    .selector-usage-badge {
      display: inline-flex;
      align-items: center;
      min-height: 20px;
      padding: 1px 7px;
      border: 1px solid #73521c;
      border-radius: 999px;
      background: #2a1b06;
      color: #f0e890;
      -webkit-text-fill-color: #f0e890;
      font-size: 11px;
      font-weight: 900;
    }

    .selector-usage-code {
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      color: #fff;
      -webkit-text-fill-color: #fff;
      font: 13px/1.45 Consolas, "Courier New", monospace;
    }
  `;

  (document.head || document.documentElement).appendChild(style);
}

function buildSelectorUsageUi() {
  if (selectorUsageState.panel) return;

  injectSelectorUsageStyles();

  const toolbar = els.sortSelectionBtn?.closest(".toolbar-left");
  if (toolbar && !document.getElementById("selectorUsageOpenBtn")) {
    const button = document.createElement("button");
    button.id = "selectorUsageOpenBtn";
    button.type = "button";
    button.className = "btn btn-blue slim";
    button.textContent = "Selector Usage";
    button.title = "Find this selector in every CSS section (Alt+F12)";
    toolbar.appendChild(button);
    selectorUsageState.openButton = button;
  } else {
    selectorUsageState.openButton = document.getElementById("selectorUsageOpenBtn");
  }

  const panel = document.createElement("div");
  panel.id = "selectorUsagePanel";
  panel.className = "selector-usage-panel";
  panel.hidden = true;

  const toolbarRow = document.createElement("div");
  toolbarRow.className = "selector-usage-toolbar";

  const title = document.createElement("div");
  title.className = "selector-usage-title";
  title.textContent = "Find selector usage";

  const input = document.createElement("input");
  input.id = "selectorUsageInput";
  input.className = "selector-usage-input";
  input.type = "text";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.placeholder = "Select a selector or place the cursor on one...";
  input.setAttribute("aria-label", "CSS selector to find");

  const count = document.createElement("div");
  count.className = "selector-usage-count";
  count.textContent = "0 uses";

  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "btn btn-amber slim";
  prev.textContent = "Previous";

  const next = document.createElement("button");
  next.type = "button";
  next.className = "btn btn-amber slim";
  next.textContent = "Next";

  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn btn-red slim";
  close.textContent = "Close";

  toolbarRow.append(title, input, count, prev, next, close);

  const results = document.createElement("div");
  results.className = "selector-usage-results";
  results.setAttribute("role", "list");

  panel.append(toolbarRow, results);

  const insertionPoint = siteSearchState.panel || els.editorFindBar;
  if (insertionPoint?.parentElement) {
    insertionPoint.insertAdjacentElement("afterend", panel);
  } else {
    document.querySelector(".editor-header")?.insertAdjacentElement("afterend", panel);
  }

  selectorUsageState.panel = panel;
  selectorUsageState.input = input;
  selectorUsageState.count = count;
  selectorUsageState.results = results;

  selectorUsageState.openButton?.addEventListener("click", openSelectorUsage);
  close.addEventListener("click", () => closeSelectorUsage());
  prev.addEventListener("click", () => moveSelectorUsage(-1));
  next.addEventListener("click", () => moveSelectorUsage(1));

  input.addEventListener("input", () => {
    selectorUsageState.currentSelector = normalizeCssProblemSelector(input.value);
    selectorUsageState.activeIndex = -1;
    refreshSelectorUsage();
  });

  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      moveSelectorUsage(event.shiftKey ? -1 : 1);
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closeSelectorUsage();
    }
  });
}

function selectorUsageIndexToLineCh(text, index) {
  const before = String(text || "").slice(0, Math.max(0, Number(index) || 0));
  const line = (before.match(/\n/g) || []).length;
  const lastBreak = before.lastIndexOf("\n");
  return {
    line,
    ch: before.length - lastBreak - 1
  };
}

function findSelectorPartOffset(rawPrelude, selectorPart, searchStart = 0) {
  const raw = String(rawPrelude || "");
  const part = String(selectorPart || "").trim();
  if (!part) return Math.max(0, searchStart);

  const exact = raw.indexOf(part, Math.max(0, searchStart));
  if (exact >= 0) return exact;

  const tokens = part.split(/\s+/).filter(Boolean).map(token =>
    token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  );

  if (tokens.length) {
    try {
      const regex = new RegExp(tokens.join("\\s+"));
      const match = regex.exec(raw.slice(Math.max(0, searchStart)));
      if (match) return Math.max(0, searchStart) + match.index;
    } catch {
      // Exact location is only for highlighting. Falling back to the prelude start is safe.
    }
  }

  const firstCode = raw.search(/\S/);
  return firstCode >= 0 ? firstCode : 0;
}

function collectSelectorOccurrences(source) {
  const text = String(source.text || "");
  const occurrences = [];
  const stack = [{ type: "root", segmentStart: 0, selectorOccurrences: [] }];

  let quote = "";
  let escaped = false;
  let inComment = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i += 1;
      }
      continue;
    }

    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    const current = stack[stack.length - 1];

    if (ch === ";") {
      current.segmentStart = i + 1;
      continue;
    }

    if (ch === "{") {
      const rawPrelude = text.slice(current.segmentStart, i);
      const cleanPrelude = stripCssProblemComments(rawPrelude).trim();
      const lowerPrelude = cleanPrelude.toLowerCase();

      let type = "rule";
      if (/^@(?:-webkit-)?keyframes\b/.test(lowerPrelude)) type = "keyframes";
      else if (/^@(font-face|page|property|counter-style)\b/.test(lowerPrelude)) type = "declarations";
      else if (cleanPrelude.startsWith("@")) type = "container";
      else if (current.type === "keyframes") type = "keyframe-rule";

      const ruleOccurrences = [];

      if (type === "rule" && cleanPrelude) {
        const parts = splitSelectorList(cleanPrelude);
        let localSearchStart = 0;

        for (const selectorPart of parts) {
          const normalized = normalizeCssProblemSelector(selectorPart);
          if (!normalized) continue;

          const localOffset = findSelectorPartOffset(rawPrelude, selectorPart, localSearchStart);
          const absoluteStart = current.segmentStart + localOffset;
          const pos = selectorUsageIndexToLineCh(text, absoluteStart);

          const record = {
            sectionId: source.sectionId,
            sectionLabel: source.label,
            selector: normalized,
            rawSelector: selectorPart.trim(),
            line: pos.line,
            ch: pos.ch,
            length: Math.max(1, selectorPart.trim().length),
            startIndex: absoluteStart,
            endIndex: absoluteStart + Math.max(1, selectorPart.trim().length),
            preludeStart: current.segmentStart,
            openIndex: i,
            bodyStart: i + 1,
            bodyEnd: null,
            lineText: String(text.split(/\r?\n/)[pos.line] || "")
          };

          occurrences.push(record);
          ruleOccurrences.push(record);
          localSearchStart = Math.max(localSearchStart, localOffset + selectorPart.length);
        }
      }

      stack.push({
        type,
        segmentStart: i + 1,
        selectorOccurrences: ruleOccurrences
      });
      continue;
    }

    if (ch === "}") {
      if (stack.length > 1) {
        const finished = stack.pop();
        for (const record of finished.selectorOccurrences || []) {
          record.bodyEnd = i;
        }
        stack[stack.length - 1].segmentStart = i + 1;
      } else {
        current.segmentStart = i + 1;
      }
    }
  }

  return occurrences;
}

function getCssSelectorUsageSources() {
  syncCurrentCodeIntoSiteData();

  return globalLayout.sections.map(section => ({
    sectionId: section.id,
    label: section.label || section.id,
    kind: "CSS",
    text: String(siteData.cssBySection?.[section.id] || "")
  }));
}

function getSelectorFromCurrentEditor() {
  const section = getSectionById(currentSection);
  if (!section || !codeEditor) return "";

  if (codeEditor.somethingSelected()) {
    const selected = String(codeEditor.getSelection() || "").trim();
    if (selected && !selected.includes("\n") && !selected.includes("{") && !selected.includes("}")) {
      return normalizeCssProblemSelector(selected);
    }
  }

  syncCurrentCodeIntoSiteData();

  const source = {
    sectionId: section.id,
    label: section.label || section.id,
    kind: "CSS",
    text: codeEditor.getValue()
  };

  const occurrences = collectSelectorOccurrences(source);
  if (!occurrences.length) return "";

  const doc = codeEditor.getDoc();
  const cursorIndex = doc.indexFromPos(codeEditor.getCursor());

  let match = occurrences.find(item =>
    cursorIndex >= item.startIndex && cursorIndex <= item.endIndex
  );

  if (!match) {
    const samePrelude = occurrences.filter(item =>
      cursorIndex >= item.preludeStart && cursorIndex <= item.openIndex
    );

    if (samePrelude.length) {
      match = samePrelude.reduce((best, item) => {
        const distance = Math.abs(cursorIndex - item.startIndex);
        const bestDistance = Math.abs(cursorIndex - best.startIndex);
        return distance < bestDistance ? item : best;
      }, samePrelude[0]);
    }
  }

  if (!match) {
    const containing = occurrences.filter(item =>
      item.bodyEnd != null && cursorIndex >= item.bodyStart && cursorIndex <= item.bodyEnd
    );
    if (containing.length) match = containing[containing.length - 1];
  }

  return match?.selector || "";
}

function collectSelectorUsageMatches(selector) {
  const target = normalizeCssProblemSelector(selector);
  if (!target) return [];

  const matches = [];

  for (const source of getCssSelectorUsageSources()) {
    for (const occurrence of collectSelectorOccurrences(source)) {
      if (normalizeCssProblemSelector(occurrence.selector) === target) {
        matches.push(occurrence);
      }
    }
  }

  return matches;
}

function updateSelectorUsageActiveRow() {
  const list = selectorUsageState.results;
  if (!list) return;

  list.querySelectorAll(".selector-usage-result").forEach((row, index) => {
    row.classList.toggle("is-active", index === selectorUsageState.activeIndex);
  });

  list
    .querySelector(`.selector-usage-result[data-selector-usage-index="${selectorUsageState.activeIndex}"]`)
    ?.scrollIntoView({ block: "nearest" });
}

function renderSelectorUsageResults() {
  const results = selectorUsageState.results;
  if (!results) return;

  results.innerHTML = "";

  const selector = normalizeCssProblemSelector(selectorUsageState.input?.value || "");
  const total = selectorUsageState.matches.length;
  const sectionCount = new Set(selectorUsageState.matches.map(match => match.sectionId)).size;

  if (selectorUsageState.count) {
    selectorUsageState.count.textContent = total
      ? `${total} ${total === 1 ? "use" : "uses"} · ${sectionCount} ${sectionCount === 1 ? "section" : "sections"}`
      : "0 uses";
  }

  if (!selector) {
    const empty = document.createElement("div");
    empty.className = "selector-usage-empty";
    empty.textContent = "Select a CSS selector or put the cursor on one, then open Selector Usage.";
    results.appendChild(empty);
    return;
  }

  if (!total) {
    const empty = document.createElement("div");
    empty.className = "selector-usage-empty";
    empty.textContent = `No exact uses found for “${selector}”.`;
    results.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();

  selectorUsageState.matches.forEach((match, index) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "selector-usage-result";
    row.dataset.selectorUsageIndex = String(index);
    row.title = `Open ${match.sectionLabel}, line ${match.line + 1}`;

    const meta = document.createElement("div");
    meta.className = "selector-usage-meta";

    const location = document.createElement("span");
    location.textContent = `${match.sectionLabel} · line ${match.line + 1}`;

    const badge = document.createElement("span");
    badge.className = "selector-usage-badge";
    badge.textContent = index === 0 ? "First use" : "Usage";

    meta.append(location, badge);

    const code = document.createElement("div");
    code.className = "selector-usage-code";
    code.textContent = match.lineText || match.rawSelector || match.selector;

    row.append(meta, code);

    row.addEventListener("click", () => {
      selectorUsageState.activeIndex = index;
      updateSelectorUsageActiveRow();
      openSelectorUsageResult(index);
    });

    fragment.appendChild(row);
  });

  results.appendChild(fragment);
  updateSelectorUsageActiveRow();
}

function refreshSelectorUsage() {
  if (!selectorUsageState.panel || selectorUsageState.panel.hidden) return;

  const selector = normalizeCssProblemSelector(selectorUsageState.input?.value || "");
  selectorUsageState.currentSelector = selector;
  selectorUsageState.matches = collectSelectorUsageMatches(selector);

  if (!selectorUsageState.matches.length) {
    selectorUsageState.activeIndex = -1;
  } else if (selectorUsageState.activeIndex >= selectorUsageState.matches.length) {
    selectorUsageState.activeIndex = selectorUsageState.matches.length - 1;
  }

  renderSelectorUsageResults();
}

function openSelectorUsage() {
  buildSelectorUsageUi();
  if (!selectorUsageState.panel || !selectorUsageState.input) return;

  if (typeof rightToolsShowTab === "function") rightToolsShowTab("usage");

  if (!getSectionById(currentSection)) {
    setStatus("Selector Usage works from CSS sections.");
    return;
  }

  closeEditorFind(false);
  closeSiteSearch(false);
  closeProblemsPanel(false);

  const detected = getSelectorFromCurrentEditor();
  if (detected) {
    selectorUsageState.input.value = detected;
  }

  selectorUsageState.currentSelector = normalizeCssProblemSelector(selectorUsageState.input.value);
  selectorUsageState.activeIndex = -1;
  selectorUsageState.panel.hidden = false;
  refreshSelectorUsage();

  if (selectorUsageState.currentSelector) {
    selectorUsageState.input.focus({ preventScroll: true });
    selectorUsageState.input.select();
  } else {
    selectorUsageState.input.focus({ preventScroll: true });
  }
}

function closeSelectorUsage(focusEditor = true) {
  if (!selectorUsageState.panel) return;
  selectorUsageState.panel.hidden = true;

  if (focusEditor) {
    getEditorForCurrentSection()?.focus();
  }
}

function openSelectorUsageResult(index) {
  const total = selectorUsageState.matches.length;
  if (!total) return;

  const normalized = ((index % total) + total) % total;
  const match = selectorUsageState.matches[normalized];
  selectorUsageState.activeIndex = normalized;
  updateSelectorUsageActiveRow();

  switchSection(match.sectionId);

  setTimeout(() => {
    const editor = getEditorForCurrentSection();
    if (!editor) return;

    const doc = editor.getDoc();
    const line = Math.max(0, Math.min(match.line, doc.lineCount() - 1));
    const lineText = doc.getLine(line) || "";
    const fromCh = Math.max(0, Math.min(match.ch, lineText.length));
    const toCh = Math.max(fromCh, Math.min(fromCh + Math.max(1, match.length), lineText.length));
    const from = { line, ch: fromCh };
    const to = { line, ch: toCh };

    doc.setSelection(from, to);
    editor.scrollIntoView({ from, to }, 140);

    const coords = editor.charCoords(from, "local");
    const scroll = editor.getScrollInfo();
    editor.scrollTo(scroll.left, Math.max(0, coords.top - 90));
    editor.focus();
  }, 35);
}

function moveSelectorUsage(direction) {
  if (!selectorUsageState.panel || selectorUsageState.panel.hidden) {
    openSelectorUsage();
    return;
  }

  if (!selectorUsageState.matches.length) {
    refreshSelectorUsage();
    return;
  }

  const startIndex = selectorUsageState.activeIndex < 0
    ? (direction < 0 ? 0 : -1)
    : selectorUsageState.activeIndex;

  openSelectorUsageResult(startIndex + direction);
}

function initSelectorUsage() {
  buildSelectorUsageUi();

  codeEditor?.on("change", () => {
    if (selectorUsageState.panel?.hidden === false) {
      refreshSelectorUsage();
    }
  });

  document.addEventListener(
    "keydown",
    event => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
          (event.key === "F12" || event.code === "F12")) {
        if (getSectionById(currentSection)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          openSelectorUsage();
        }
        return;
      }

      if (event.key === "Escape" && selectorUsageState.panel?.hidden === false) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeSelectorUsage();
      }
    },
    true
  );
}


/* ====================================================================================================
   PROBLEMS PANEL
   ----------------------------------------------------------------------------------------------------
   Checks all CSS sections, Site Script, and Text Match Rules for high-confidence problems. It reports
   the section and line, and clicking a problem jumps directly to that code. The checker intentionally
   ignores the generic "selector" placeholder used by clean layouts when looking for duplicates.
   ==================================================================================================== */

function injectProblemsStyles() {
  if (document.getElementById("bss-problems-style")) return;

  const style = document.createElement("style");
  style.id = "bss-problems-style";
  style.textContent = `
    #problemsOpenBtn {
      white-space: nowrap;
    }

    #problemsOpenBtn.has-errors {
      border-color: #c90000 !important;
      box-shadow: inset 0 0 0 1px rgba(255, 0, 0, .18);
    }

    #problemsOpenBtn.has-warnings:not(.has-errors) {
      border-color: #b77b18 !important;
    }

    .problems-panel {
      display: grid;
      grid-template-columns: 1fr;
      gap: 8px;
      padding: 10px 16px 12px;
      border-bottom: 1px solid #5f2800;
      background: linear-gradient(180deg, #160900 0%, #080808 100%);
      box-sizing: border-box;
    }

    .problems-panel[hidden] {
      display: none !important;
    }

    .problems-toolbar {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
    }

    .problems-title {
      color: #f0e890;
      font-weight: 900;
      white-space: nowrap;
    }

    .problems-summary {
      flex: 1 1 260px;
      color: #e0b880;
      font-weight: 800;
    }

    .problems-list {
      max-height: 42vh;
      overflow: auto;
      border: 1px solid #3a2918;
      border-radius: 9px;
      background: #080808;
      scrollbar-width: thin;
    }

    .problems-empty {
      padding: 14px;
      color: #a8d9a8;
      font-weight: 700;
    }

    .problem-row {
      display: block;
      width: 100%;
      padding: 9px 11px 10px;
      border: 0;
      border-bottom: 1px solid #242424;
      background: transparent;
      color: #fff;
      -webkit-text-fill-color: #fff;
      text-align: left;
      cursor: pointer;
      box-sizing: border-box;
    }

    .problem-row:last-child {
      border-bottom: 0;
    }

    .problem-row:hover {
      background: #1b1208;
      filter: brightness(115%);
    }

    .problem-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 7px;
      margin-bottom: 4px;
      color: #e0b880;
      -webkit-text-fill-color: #e0b880;
      font-weight: 800;
      font-size: 13px;
    }

    .problem-severity {
      display: inline-block;
      min-width: 58px;
      padding: 2px 7px;
      border-radius: 999px;
      text-align: center;
      font-size: 11px;
      font-weight: 900;
      letter-spacing: .2px;
    }

    .problem-severity.error {
      background: #3b0000;
      color: #ff7777;
      -webkit-text-fill-color: #ff7777;
      border: 1px solid #861010;
    }

    .problem-severity.warning {
      background: #342000;
      color: #f3bf63;
      -webkit-text-fill-color: #f3bf63;
      border: 1px solid #805516;
    }

    .problem-message {
      color: #fff;
      -webkit-text-fill-color: #fff;
      font-weight: 700;
      line-height: 1.35;
    }

    .problem-code {
      margin-top: 5px;
      color: #bdbdbd;
      -webkit-text-fill-color: #bdbdbd;
      white-space: pre-wrap;
      overflow-wrap: anywhere;
      font: 12px/1.4 Consolas, "Courier New", monospace;
    }
  `;

  (document.head || document.documentElement).appendChild(style);
}

function buildProblemsUi() {
  if (problemsState.panel) return;

  injectProblemsStyles();

  const headerRight = document.querySelector(".header-right");
  if (headerRight && !document.getElementById("problemsOpenBtn")) {
    const button = document.createElement("button");
    button.id = "problemsOpenBtn";
    button.type = "button";
    button.className = "btn btn-amber slim";
    button.textContent = "Problems 0";
    button.title = "Check CSS, Site Script, and Text Match Rules";
    headerRight.insertBefore(button, els.helpBtn || headerRight.firstChild);
    problemsState.openButton = button;
  } else {
    problemsState.openButton = document.getElementById("problemsOpenBtn");
  }

  const panel = document.createElement("div");
  panel.id = "problemsPanel";
  panel.className = "problems-panel";
  panel.hidden = true;

  const toolbar = document.createElement("div");
  toolbar.className = "problems-toolbar";

  const title = document.createElement("div");
  title.className = "problems-title";
  title.textContent = "Problems";

  const summary = document.createElement("div");
  summary.className = "problems-summary";
  summary.textContent = "Checking...";

  const refresh = document.createElement("button");
  refresh.type = "button";
  refresh.className = "btn btn-amber slim";
  refresh.textContent = "Refresh";

  const close = document.createElement("button");
  close.type = "button";
  close.className = "btn btn-red slim";
  close.textContent = "Close";

  toolbar.append(title, summary, refresh, close);

  const list = document.createElement("div");
  list.className = "problems-list";
  list.setAttribute("role", "list");

  panel.append(toolbar, list);

  const insertionPoint = siteSearchState.panel || els.editorFindBar;
  if (insertionPoint?.parentElement) {
    insertionPoint.insertAdjacentElement("afterend", panel);
  } else {
    document.querySelector(".editor-header")?.insertAdjacentElement("afterend", panel);
  }

  problemsState.panel = panel;
  problemsState.list = list;
  problemsState.summary = summary;

  problemsState.openButton?.addEventListener("click", openProblemsPanel);
  refresh.addEventListener("click", refreshProblems);
  close.addEventListener("click", () => closeProblemsPanel());
}

function problemLineStarts(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "\n") starts.push(i + 1);
  }
  return starts;
}

function problemIndexToLine(starts, index) {
  let low = 0;
  let high = starts.length - 1;
  const target = Math.max(0, Number(index) || 0);

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (starts[mid] <= target) low = mid + 1;
    else high = mid - 1;
  }

  return Math.max(0, high);
}

function problemLineText(text, line) {
  return String(text || "").split(/\r?\n/)[Math.max(0, Number(line) || 0)] || "";
}

function addProblem(list, source, severity, message, line, ch = 0, length = 1, code = "") {
  list.push({
    sectionId: source.sectionId,
    sectionLabel: source.label,
    kind: source.kind,
    severity,
    message,
    line: Math.max(0, Number(line) || 0),
    ch: Math.max(0, Number(ch) || 0),
    length: Math.max(1, Number(length) || 1),
    lineText: code || problemLineText(source.text, line)
  });
}

function stripCssProblemComments(text) {
  return String(text || "").replace(/\/\*[\s\S]*?\*\//g, " ");
}

function normalizeCssProblemSelector(selectorText) {
  return stripCssProblemComments(selectorText)
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*,\s*/g, ", ");
}

function canonicalCssProblemBody(bodyText) {
  return stripCssProblemComments(bodyText)
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([:;,{}])\s*/g, "$1");
}

function findCssProblemColon(text) {
  let quote = "";
  let escaped = false;
  let round = 0;
  let square = 0;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (quote) {
      if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "(") round += 1;
    else if (ch === ")") round = Math.max(0, round - 1);
    else if (ch === "[") square += 1;
    else if (ch === "]") square = Math.max(0, square - 1);
    else if (ch === ":" && round === 0 && square === 0) return i;
  }

  return -1;
}

function cssProblemSelectorIsValid(selectorText) {
  const selectors = splitSelectorList(selectorText);
  if (!selectors.length) return false;

  return selectors.every(selector => {
    let candidate = String(selector || "").trim();
    if (!candidate) return false;

    // CSS nesting uses &, but querySelector() cannot validate it in isolation.
    candidate = candidate.replace(/&/g, "*");

    try {
      if (globalThis.CSS?.supports?.(`selector(${candidate})`)) return true;
    } catch {
      // Fall through to querySelector parsing.
    }

    try {
      document.querySelector(candidate);
      return true;
    } catch {
      return false;
    }
  });
}

function validateCssProblemDeclaration(rawChunk, chunkStart, source, starts, problems) {
  const cleaned = stripCssProblemComments(rawChunk).trim();
  if (!cleaned || cleaned.startsWith("@")) return;

  const leading = rawChunk.search(/\S/);
  const absoluteStart = chunkStart + Math.max(0, leading);
  const line = problemIndexToLine(starts, absoluteStart);
  const lineStart = starts[line] || 0;
  const ch = Math.max(0, absoluteStart - lineStart);
  const colon = findCssProblemColon(cleaned);

  if (colon < 0) {
    addProblem(
      problems,
      source,
      "error",
      "CSS declaration is missing a colon (expected property: value).",
      line,
      ch,
      Math.min(Math.max(1, cleaned.length), 80)
    );
    return;
  }

  const property = cleaned.slice(0, colon).trim();
  let value = cleaned.slice(colon + 1).trim();

  if (!/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z][A-Za-z0-9_-]*)$/.test(property)) {
    addProblem(
      problems,
      source,
      "error",
      `Invalid CSS property name “${property || "(blank)"}”.`,
      line,
      ch,
      Math.max(1, property.length)
    );
    return;
  }

  if (!value) {
    addProblem(
      problems,
      source,
      "error",
      `CSS property “${property}” has no value.`,
      line,
      ch,
      Math.max(1, cleaned.length)
    );
    return;
  }

  if (property.startsWith("--")) return;

  value = value.replace(/\s*!important\s*$/i, "").trim();
  if (!value) return;

  try {
    if (globalThis.CSS?.supports && !CSS.supports(property, value)) {
      addProblem(
        problems,
        source,
        "warning",
        `Unsupported or invalid CSS property/value: ${property}: ${value}`,
        line,
        ch,
        Math.max(1, property.length)
      );
    }
  } catch {
    // CSS.supports() is advisory only. Never let it break the checker.
  }
}

function collectCssProblems(source, selectorOccurrences, ruleOccurrences, problems) {
  const text = String(source.text || "");
  const starts = problemLineStarts(text);
  const stack = [{ type: "root", segmentStart: 0 }];
  let quote = "";
  let escaped = false;
  let inComment = false;

  const declarationBlockTypes = new Set(["rule", "declarations", "keyframe-rule"]);

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i += 1;
      }
      continue;
    }

    if (quote) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    const current = stack[stack.length - 1];

    if (ch === ";") {
      if (declarationBlockTypes.has(current.type)) {
        validateCssProblemDeclaration(
          text.slice(current.segmentStart, i),
          current.segmentStart,
          source,
          starts,
          problems
        );
      }
      current.segmentStart = i + 1;
      continue;
    }

    if (ch === "{") {
      const rawPrelude = text.slice(current.segmentStart, i);
      const cleanPrelude = stripCssProblemComments(rawPrelude).trim();
      const leadingInRaw = rawPrelude.search(/\S/);
      const preludeStart = current.segmentStart + Math.max(0, leadingInRaw);
      const line = problemIndexToLine(starts, preludeStart);
      const chInLine = Math.max(0, preludeStart - (starts[line] || 0));
      const lowerPrelude = cleanPrelude.toLowerCase();
      let type = "rule";

      if (/^@(?:-webkit-)?keyframes\b/.test(lowerPrelude)) type = "keyframes";
      else if (/^@(font-face|page|property|counter-style)\b/.test(lowerPrelude)) type = "declarations";
      else if (cleanPrelude.startsWith("@")) type = "container";
      else if (current.type === "keyframes") type = "keyframe-rule";

      let ruleRecord = null;

      if (type === "rule") {
        if (!cleanPrelude) {
          addProblem(problems, source, "error", "Missing CSS selector before opening brace.", line, chInLine, 1);
        } else if (!cssProblemSelectorIsValid(cleanPrelude)) {
          addProblem(
            problems,
            source,
            "error",
            `Invalid CSS selector: ${cleanPrelude}`,
            line,
            chInLine,
            Math.min(Math.max(1, cleanPrelude.length), 120)
          );
        }

        const normalized = normalizeCssProblemSelector(cleanPrelude);
        if (normalized) {
          const record = {
            source,
            selector: normalized,
            line,
            ch: chInLine,
            openIndex: i,
            bodyStart: i + 1
          };

          if (!selectorOccurrences.has(normalized)) selectorOccurrences.set(normalized, []);
          selectorOccurrences.get(normalized).push(record);
          ruleRecord = record;
        }
      }

      stack.push({
        type,
        segmentStart: i + 1,
        openIndex: i,
        line,
        ch: chInLine,
        ruleRecord
      });
      continue;
    }

    if (ch === "}") {
      if (stack.length === 1) {
        const line = problemIndexToLine(starts, i);
        addProblem(
          problems,
          source,
          "error",
          "Unmatched closing CSS brace }.",
          line,
          Math.max(0, i - (starts[line] || 0)),
          1
        );
        stack[0].segmentStart = i + 1;
        continue;
      }

      const finished = stack.pop();

      if (declarationBlockTypes.has(finished.type)) {
        validateCssProblemDeclaration(
          text.slice(finished.segmentStart, i),
          finished.segmentStart,
          source,
          starts,
          problems
        );
      }

      if (finished.ruleRecord) {
        const body = text.slice(finished.ruleRecord.bodyStart, i);
        const canonicalBody = canonicalCssProblemBody(body);
        if (canonicalBody) {
          const ruleKey = `${finished.ruleRecord.selector}|||${canonicalBody}`;
          if (!ruleOccurrences.has(ruleKey)) ruleOccurrences.set(ruleKey, []);
          ruleOccurrences.get(ruleKey).push(finished.ruleRecord);
        }
      }

      const parent = stack[stack.length - 1];
      parent.segmentStart = i + 1;
    }
  }

  if (inComment) {
    const idx = text.lastIndexOf("/*");
    const line = problemIndexToLine(starts, Math.max(0, idx));
    addProblem(problems, source, "error", "Unclosed CSS comment /* ...", line, 0, 2);
  }

  if (quote) {
    const line = Math.max(0, starts.length - 1);
    addProblem(problems, source, "error", `Unclosed CSS string (${quote}).`, line, 0, 1);
  }

  while (stack.length > 1) {
    const unclosed = stack.pop();
    addProblem(
      problems,
      source,
      "error",
      "Unclosed CSS block: missing }.",
      unclosed.line,
      unclosed.ch,
      1
    );
  }
}

function isGenericPlaceholderSelector(selectorText) {
  const selectors = splitSelectorList(selectorText);
  if (!selectors.length) return false;

  return selectors.every(part => {
    const text = String(part || "").trim();
    if (!text) return false;

    /*
     * Bama Site Styler intentionally uses the literal word "selector" as a
     * harmless placeholder in saved layouts/templates.  Variants such as
     * selector:hover, selector::before, selector[disabled], selector > *, etc.
     * are templates too, so duplicate warnings for them are just noise.
     */
    return /^selector(?=$|[\s>+~.#:\[])/i.test(text);
  });
}

function collectCssDuplicateProblems(selectorOccurrences, ruleOccurrences, problems) {
  for (const [selector, records] of selectorOccurrences.entries()) {
    if (!selector || isGenericPlaceholderSelector(selector)) continue;

    const bySection = new Map();
    for (const record of records) {
      if (!bySection.has(record.source.sectionId)) bySection.set(record.source.sectionId, []);
      bySection.get(record.source.sectionId).push(record);
    }

    for (const sectionRecords of bySection.values()) {
      if (sectionRecords.length < 2) continue;
      const first = sectionRecords[0];

      for (const duplicate of sectionRecords.slice(1)) {
        addProblem(
          problems,
          duplicate.source,
          "warning",
          `Duplicate selector in this section. First used on line ${first.line + 1}: ${selector}`,
          duplicate.line,
          duplicate.ch,
          Math.max(1, selector.length)
        );
      }
    }
  }

  for (const records of ruleOccurrences.values()) {
    if (records.length < 2) continue;
    const sections = new Set(records.map(record => record.source.sectionId));
    if (sections.size < 2) continue;

    const first = records[0];
    if (isGenericPlaceholderSelector(first.selector)) continue;

    for (const duplicate of records.slice(1)) {
      if (duplicate.source.sectionId === first.source.sectionId) continue;

      addProblem(
        problems,
        duplicate.source,
        "warning",
        `Identical CSS rule also exists in ${first.source.label}, line ${first.line + 1}.`,
        duplicate.line,
        duplicate.ch,
        Math.max(1, duplicate.selector.length)
      );
    }
  }
}

function collectJavaScriptProblems(source, problems) {
  const editor = siteScriptEditor;
  const text = String(source.text || "");
  if (!editor || !text.trim()) return;

  const opening = new Map([["(", ")"], ["[", "]"], ["{", "}"]]);
  const closing = new Map([[`)`, "("], [`]`, "["], [`}`, "{"]]);
  const stack = [];
  const seenErrors = new Set();

  for (let line = 0; line < editor.lineCount(); line += 1) {
    const tokens = typeof editor.getLineTokens === "function"
      ? editor.getLineTokens(line, true)
      : [];

    for (const token of tokens) {
      const type = String(token.type || "");

      if (type.includes("error")) {
        const key = `${line}:${token.start}`;
        if (!seenErrors.has(key)) {
          seenErrors.add(key);
          addProblem(
            problems,
            source,
            "error",
            "JavaScript token appears malformed or unterminated.",
            line,
            token.start,
            Math.max(1, token.end - token.start)
          );
        }
      }

      if (/(?:comment|string|regexp)/i.test(type)) continue;

      const tokenText = String(token.string || "");
      for (let offset = 0; offset < tokenText.length; offset += 1) {
        const ch = tokenText[offset];
        const column = (Number(token.start) || 0) + offset;

        if (opening.has(ch)) {
          stack.push({ ch, line, column });
          continue;
        }

        if (!closing.has(ch)) continue;

        const expectedOpen = closing.get(ch);
        const top = stack[stack.length - 1];

        if (!top || top.ch !== expectedOpen) {
          addProblem(
            problems,
            source,
            "error",
            `Unexpected JavaScript closing bracket “${ch}”.`,
            line,
            column,
            1
          );
          continue;
        }

        stack.pop();
      }
    }
  }

  for (const unclosed of stack.slice(-25)) {
    addProblem(
      problems,
      source,
      "error",
      `Unclosed JavaScript bracket “${unclosed.ch}”.`,
      unclosed.line,
      unclosed.column,
      1
    );
  }
}

function collectTextRuleProblems(source, problems) {
  const lines = String(source.text || "").split(/\r?\n/);

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const raw = lines[lineIndex];
    const trimmed = raw.trim();
    if (!trimmed || /^(?:\/\/|#|\/\*|\*)/.test(trimmed)) continue;

    const first = raw.indexOf(" | ");
    const last = raw.lastIndexOf(" | ");

    if (first < 0 || last <= first) {
      addProblem(
        problems,
        source,
        "error",
        "Text Match Rule must use: selector | regex | CSS declarations",
        lineIndex,
        0,
        Math.max(1, raw.length),
        raw
      );
      continue;
    }

    const selector = raw.slice(0, first).trim();
    const regexText = raw.slice(first + 3, last).trim();
    const declarations = raw.slice(last + 3).trim();

    if (!selector || !cssProblemSelectorIsValid(selector)) {
      addProblem(
        problems,
        source,
        "error",
        `Invalid Text Match selector: ${selector || "(blank)"}`,
        lineIndex,
        Math.max(0, raw.indexOf(selector)),
        Math.max(1, selector.length),
        raw
      );
    }

    try {
      new RegExp(regexText);
    } catch (error) {
      addProblem(
        problems,
        source,
        "error",
        `Invalid Text Match regular expression: ${error?.message || regexText}`,
        lineIndex,
        Math.max(0, first + 3),
        Math.max(1, regexText.length),
        raw
      );
    }

    if (!declarations) {
      addProblem(
        problems,
        source,
        "error",
        "Text Match Rule has no CSS declarations.",
        lineIndex,
        Math.max(0, last + 3),
        1,
        raw
      );
    }
  }
}

function collectAllProblems() {
  const sources = getSiteSearchSources();
  const problems = [];
  const selectorOccurrences = new Map();
  const ruleOccurrences = new Map();

  for (const source of sources) {
    if (source.kind === "CSS") {
      collectCssProblems(source, selectorOccurrences, ruleOccurrences, problems);
    } else if (source.kind === "JavaScript") {
      collectJavaScriptProblems(source, problems);
    } else if (source.kind === "Text Rules") {
      collectTextRuleProblems(source, problems);
    }
  }

  collectCssDuplicateProblems(selectorOccurrences, ruleOccurrences, problems);

  const severityRank = { error: 0, warning: 1 };
  problems.sort((a, b) => {
    const severity = (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9);
    if (severity) return severity;
    const section = String(a.sectionLabel).localeCompare(String(b.sectionLabel), undefined, { numeric: true });
    if (section) return section;
    return a.line - b.line || a.ch - b.ch;
  });

  return problems;
}

function updateProblemsButton() {
  const button = problemsState.openButton;
  if (!button) return;

  const errors = problemsState.problems.filter(problem => problem.severity === "error").length;
  const warnings = problemsState.problems.filter(problem => problem.severity === "warning").length;
  const total = errors + warnings;

  button.textContent = `Problems ${total}`;
  button.classList.toggle("has-errors", errors > 0);
  button.classList.toggle("has-warnings", warnings > 0);
  button.title = total
    ? `${errors} error${errors === 1 ? "" : "s"}, ${warnings} warning${warnings === 1 ? "" : "s"}`
    : "No problems found";
}

function renderProblems() {
  const list = problemsState.list;
  if (!list) return;

  const errors = problemsState.problems.filter(problem => problem.severity === "error").length;
  const warnings = problemsState.problems.filter(problem => problem.severity === "warning").length;

  if (problemsState.summary) {
    problemsState.summary.textContent = `${errors} error${errors === 1 ? "" : "s"} · ${warnings} warning${warnings === 1 ? "" : "s"}`;
  }

  list.innerHTML = "";

  if (!problemsState.problems.length) {
    const empty = document.createElement("div");
    empty.className = "problems-empty";
    empty.textContent = "No problems found. Everything looks clean.";
    list.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();

  problemsState.problems.forEach((problem, index) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "problem-row";
    row.dataset.problemIndex = String(index);
    row.title = `Open ${problem.sectionLabel}, line ${problem.line + 1}`;

    const meta = document.createElement("div");
    meta.className = "problem-meta";

    const severity = document.createElement("span");
    severity.className = `problem-severity ${problem.severity}`;
    severity.textContent = problem.severity === "error" ? "ERROR" : "WARNING";

    const location = document.createElement("span");
    location.textContent = `${problem.sectionLabel} · line ${problem.line + 1}`;

    const kind = document.createElement("span");
    kind.textContent = problem.kind;
    kind.style.opacity = ".7";

    meta.append(severity, location, kind);

    const message = document.createElement("div");
    message.className = "problem-message";
    message.textContent = problem.message;

    const code = document.createElement("div");
    code.className = "problem-code";
    code.textContent = String(problem.lineText || "").trim();

    row.append(meta, message);
    if (code.textContent) row.append(code);

    row.addEventListener("click", () => openProblem(index));
    fragment.appendChild(row);
  });

  list.appendChild(fragment);
}

function refreshProblems() {
  clearTimeout(problemsState.refreshTimer);
  problemsState.problems = collectAllProblems();
  updateProblemsButton();
  if (typeof updateRightToolsProblemsLabel === "function") updateRightToolsProblemsLabel();
  if (problemsState.panel?.hidden === false) renderProblems();
}

function scheduleProblemsRefresh() {
  clearTimeout(problemsState.refreshTimer);
  /* Give typing and section switching time to finish before scanning the whole site. */
  problemsState.refreshTimer = setTimeout(refreshProblems, 700);
}

function openProblemsPanel() {
  buildProblemsUi();
  if (typeof rightToolsShowTab === "function") rightToolsShowTab("problems");
  closeEditorFind(false);
  closeSiteSearch(false);
  closeSelectorUsage(false);

  /* Paint the panel immediately using the cached result, then refresh after the paint. */
  problemsState.panel.hidden = false;
  renderProblems();
  clearTimeout(problemsState.refreshTimer);
  problemsState.refreshTimer = setTimeout(refreshProblems, 25);
}

function closeProblemsPanel(focusEditor = true) {
  if (!problemsState.panel) return;
  problemsState.panel.hidden = true;
  if (focusEditor) getEditorForCurrentSection()?.focus();
}

function openProblem(index) {
  const problem = problemsState.problems[index];
  if (!problem) return;

  switchSection(problem.sectionId);

  setTimeout(() => {
    const editor = getEditorForCurrentSection();
    if (!editor) return;

    const doc = editor.getDoc();
    const line = Math.max(0, Math.min(problem.line, doc.lineCount() - 1));
    const lineText = doc.getLine(line) || "";
    const fromCh = Math.max(0, Math.min(problem.ch, lineText.length));
    const toCh = Math.max(fromCh, Math.min(fromCh + Math.max(1, problem.length), lineText.length));
    const from = { line, ch: fromCh };
    const to = { line, ch: toCh };

    doc.setSelection(from, to);
    editor.scrollIntoView({ from, to }, 140);

    const coords = editor.charCoords(from, "local");
    const scroll = editor.getScrollInfo();
    editor.scrollTo(scroll.left, Math.max(0, coords.top - 90));
    editor.focus();
  }, 35);
}

function initProblemsPanel() {
  buildProblemsUi();

  [codeEditor, siteScriptEditor, textRulesEditor].forEach(editor => {
    editor?.on("change", scheduleProblemsRefresh);
  });

  document.addEventListener(
    "keydown",
    event => {
      if (event.key === "Escape" && problemsState.panel?.hidden === false) {
        event.preventDefault();
        event.stopImmediatePropagation();
        closeProblemsPanel();
      }
    },
    true
  );
}

function splitSelectorList(selectorText) {
  const parts = [];
  let current = "";
  let roundDepth = 0;
  let squareDepth = 0;
  let quote = "";
  let escaped = false;

  for (let i = 0; i < selectorText.length; i += 1) {
    const ch = selectorText[i];

    if (escaped) {
      current += ch;
      escaped = false;
      continue;
    }

    if (ch === "\\") {
      current += ch;
      escaped = true;
      continue;
    }

    if (quote) {
      current += ch;
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
      continue;
    }

    if (ch === "(") {
      roundDepth += 1;
    } else if (ch === ")") {
      roundDepth = Math.max(0, roundDepth - 1);
    } else if (ch === "[") {
      squareDepth += 1;
    } else if (ch === "]") {
      squareDepth = Math.max(0, squareDepth - 1);
    }

    if (ch === "," && roundDepth === 0 && squareDepth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }

    current += ch;
  }

  if (current.trim()) parts.push(current.trim());
  return parts;
}

function compareSpecificityTuple(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function maxSpecificityTuple(list) {
  return list.reduce(
    (best, item) => compareSpecificityTuple(item, best) > 0 ? item : best,
    [0, 0, 0]
  );
}

function consumeCssEscape(text, index) {
  if (text[index] !== "\\") return index;

  let i = index + 1;
  if (i >= text.length) return i;

  let hexCount = 0;
  while (i < text.length && hexCount < 6 && /[0-9a-f]/i.test(text[i])) {
    i += 1;
    hexCount += 1;
  }

  if (hexCount > 0 && i < text.length && /[\t\n\f\r ]/.test(text[i])) {
    i += 1;
  } else if (hexCount === 0) {
    i += 1;
  }

  return i;
}

function isCssIdentStart(ch) {
  return !!ch && /[A-Za-z_\u0080-\uFFFF-]/.test(ch);
}

function isCssIdentChar(ch) {
  return !!ch && /[A-Za-z0-9_\u0080-\uFFFF-]/.test(ch);
}

function consumeCssIdentifier(text, index) {
  let i = index;

  if (text[i] === "-") i += 1;

  while (i < text.length) {
    if (text[i] === "\\") {
      i = consumeCssEscape(text, i);
      continue;
    }

    if (!isCssIdentChar(text[i])) break;
    i += 1;
  }

  return i;
}

function findMatchingCssToken(text, openIndex, openChar, closeChar) {
  let depth = 0;
  let quote = "";

  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];

    if (ch === "\\") {
      i = consumeCssEscape(text, i) - 1;
      continue;
    }

    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === openChar) {
      depth += 1;
    } else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }

  return text.length - 1;
}

function findNthOfSelector(args) {
  let roundDepth = 0;
  let squareDepth = 0;
  let quote = "";

  for (let i = 0; i < args.length; i += 1) {
    const ch = args[i];

    if (ch === "\\") {
      i = consumeCssEscape(args, i) - 1;
      continue;
    }

    if (quote) {
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "(") {
      roundDepth += 1;
    } else if (ch === ")") {
      roundDepth = Math.max(0, roundDepth - 1);
    } else if (ch === "[") {
      squareDepth += 1;
    } else if (ch === "]") {
      squareDepth = Math.max(0, squareDepth - 1);
    }

    if (roundDepth === 0 && squareDepth === 0 && /\s/.test(ch)) {
      let j = i;
      while (j < args.length && /\s/.test(args[j])) j += 1;

      if (
        args.slice(j, j + 2).toLowerCase() === "of" &&
        (j + 2 === args.length || /\s/.test(args[j + 2]))
      ) {
        let k = j + 2;
        while (k < args.length && /\s/.test(args[k])) k += 1;
        return args.slice(k);
      }
    }
  }

  return "";
}

function calculateSingleSelectorSpecificity(selector) {
  const text = String(selector || "")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/\{[\s\S]*$/g, " ")
    .replace(/^[\s,]+|[\s,]+$/g, " ");

  if (!text) return [0, 0, 0];

  let ids = 0;
  let classLevel = 0;
  let elements = 0;

  function addSpecificity(tuple) {
    ids += tuple[0];
    classLevel += tuple[1];
    elements += tuple[2];
  }

  for (let i = 0; i < text.length;) {
    const ch = text[i];

    if (/\s/.test(ch) || ch === ">" || ch === "+" || ch === "~" || ch === ",") {
      i += 1;
      continue;
    }

    if (ch === "&") {
      i += 1;
      continue;
    }

    if (ch === "*") {
      i += 1;
      if (text[i] === "|" && text[i + 1] !== "|") i += 1;
      continue;
    }

    if (ch === "#") {
      ids += 1;
      i = consumeCssIdentifier(text, i + 1);
      continue;
    }

    if (ch === ".") {
      classLevel += 1;
      i = consumeCssIdentifier(text, i + 1);
      continue;
    }

    if (ch === "[") {
      classLevel += 1;
      i = findMatchingCssToken(text, i, "[", "]") + 1;
      continue;
    }

    if (ch === ":") {
      const doubleColon = text[i + 1] === ":";
      i += doubleColon ? 2 : 1;

      const nameStart = i;
      i = consumeCssIdentifier(text, i);
      const name = text.slice(nameStart, i).toLowerCase();
      const hasFunction = text[i] === "(";

      if (doubleColon) {
        elements += 1;

        if (hasFunction) {
          const end = findMatchingCssToken(text, i, "(", ")");
          const args = text.slice(i + 1, end);

          if (name === "slotted") {
            addSpecificity(
              maxSpecificityTuple(
                splitSelectorList(args).map(calculateSingleSelectorSpecificity)
              )
            );
          }

          i = end + 1;
        }

        continue;
      }

      if (["before", "after", "first-line", "first-letter"].includes(name)) {
        elements += 1;
        if (hasFunction) i = findMatchingCssToken(text, i, "(", ")") + 1;
        continue;
      }

      if (!hasFunction) {
        classLevel += 1;
        continue;
      }

      const end = findMatchingCssToken(text, i, "(", ")");
      const args = text.slice(i + 1, end);

      if (name === "where") {
        // :where() always contributes zero specificity.
      } else if (["is", "not", "has"].includes(name)) {
        addSpecificity(
          maxSpecificityTuple(
            splitSelectorList(args).map(calculateSingleSelectorSpecificity)
          )
        );
      } else if (name === "nth-child" || name === "nth-last-child") {
        classLevel += 1;
        const ofSelector = findNthOfSelector(args);

        if (ofSelector) {
          addSpecificity(
            maxSpecificityTuple(
              splitSelectorList(ofSelector).map(calculateSingleSelectorSpecificity)
            )
          );
        }
      } else if (name === "host" || name === "host-context") {
        classLevel += 1;

        if (args.trim()) {
          addSpecificity(
            maxSpecificityTuple(
              splitSelectorList(args).map(calculateSingleSelectorSpecificity)
            )
          );
        }
      } else {
        classLevel += 1;
      }

      i = end + 1;
      continue;
    }

    if (ch === "|" && text[i + 1] === "|") {
      i += 2;
      continue;
    }

    if (ch === "|") {
      i += 1;
      continue;
    }

    if (isCssIdentStart(ch) || ch === "\\") {
      if (ch === "\\") {
        i = consumeCssEscape(text, i);
      } else {
        i = consumeCssIdentifier(text, i);
      }

      if (text[i] === "|" && text[i + 1] !== "|") {
        i += 1;
        continue;
      }

      elements += 1;
      continue;
    }

    i += 1;
  }

  return [ids, classLevel, elements];
}

function getLineSpecificity(line) {
  const trimmed = line.trim();
  if (!trimmed) return [0, 0, 0];

  const selectors = splitSelectorList(trimmed);
  return maxSpecificityTuple(
    selectors.map(selector => calculateSingleSelectorSpecificity(selector))
  );
}

function getAlphabeticalSelectorKey(line) {
  return line
    .trim()
    .replace(/\{\s*$/g, "")
    .replace(/,\s*$/g, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

function setTrailingSelectorComma(line, shouldHaveComma) {
  const indentMatch = line.match(/^\s*/);
  const indent = indentMatch ? indentMatch[0] : "";
  let body = line.slice(indent.length);

  // Preserve an inline comment after the selector, if one exists.
  // Example: .card, /* note */
  let trailingComment = "";
  const commentMatch = body.match(/(\s*\/\*[\s\S]*?\*\/\s*)$/);
  if (commentMatch) {
    trailingComment = commentMatch[1];
    body = body.slice(0, -trailingComment.length);
  }

  // Remove any old trailing commas/spaces, then rebuild the comma correctly.
  body = body.replace(/\s*,+\s*$/, "").replace(/\s+$/, "");

  return `${indent}${body}${shouldHaveComma ? "," : ""}${trailingComment}`;
}

function canNormalizeSelectorCommas(lines) {
  const nonBlank = lines.map(line => line.trim()).filter(Boolean);
  if (nonBlank.length < 2) return false;

  // Only normalize a clean selector-only selection. This keeps F9 from
  // accidentally adding commas to declarations, @rules, braces, or comments.
  return nonBlank.every(text => {
    if (text.startsWith("/*") || text.startsWith("//") || text.startsWith("@")) return false;
    if (/[{}]/.test(text)) return false;
    if (/;\s*(?:\/\*[\s\S]*?\*\/\s*)?$/.test(text)) return false;
    return true;
  });
}

function normalizeSortedSelectorCommas(sortedText) {
  const lines = sortedText.split("\n");
  if (!canNormalizeSelectorCommas(lines)) return sortedText;

  const selectorIndexes = [];
  lines.forEach((line, index) => {
    if (line.trim()) selectorIndexes.push(index);
  });

  selectorIndexes.forEach((lineIndex, position) => {
    const needsComma = position < selectorIndexes.length - 1;
    lines[lineIndex] = setTrailingSelectorComma(lines[lineIndex], needsComma);
  });

  return lines.join("\n");
}

function sortCssSelection(selection, normalizeCommas = false) {
  const lines = selection.split("\n");

  const sortable = lines.map((line, index) => ({
    line,
    index,
    trimmed: line.trim(),
    specificity: getLineSpecificity(line),
    alphaKey: getAlphabeticalSelectorKey(line)
  }));

  sortable.sort((a, b) => {
    if (!a.trimmed && !b.trimmed) return a.index - b.index;
    if (!a.trimmed) return 1;
    if (!b.trimmed) return -1;

    // Highest specificity first, lowest specificity last.
    const specificityOrder = compareSpecificityTuple(b.specificity, a.specificity);
    if (specificityOrder !== 0) return specificityOrder;

    // Strict alphabetical order within the same specificity level.
    if (a.alphaKey < b.alphaKey) return -1;
    if (a.alphaKey > b.alphaKey) return 1;

    // Stable fallback for identical lines.
    return a.index - b.index;
  });

  const sorted = sortable.map(item => item.line).join("\n");
  return normalizeCommas ? normalizeSortedSelectorCommas(sorted) : sorted;
}

function sortSelectionInEditor(cm) {
  if (!cm) return;

  const doc = cm.getDoc();
  const selection = doc.getSelection();

  if (!selection) {
    setStatus("Highlight something first, then press F9.");
    return;
  }

  const isCssEditor = cm === codeEditor;
  const sorted = sortCssSelection(selection, isCssEditor);
  doc.replaceSelection(sorted, "around");

  if (isCssEditor) {
    syncCurrentCodeIntoSiteData();
    renderColorSwatches();
  } else if (cm === textRulesEditor) {
    siteData.textRules = textRulesEditor.getValue();
  }

  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();
  setStatus(isCssEditor
    ? "Selectors cleaned and sorted by specificity, then alphabetically."
    : "Selection sorted by specificity, then alphabetically.");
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

  withProgrammaticEditorUpdate(() => {
    codeEditor.operation(() => {
      codeEditor.setValue(siteData.cssBySection[section.id] || "");
    });
  });
}

function updateSiteScriptEditor() {
  if (!siteScriptEditor) return;

  withProgrammaticEditorUpdate(() => {
    siteScriptEditor.operation(() => {
      siteScriptEditor.setValue(siteData.domScript || "");
    });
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
    sectionOrderVersion: 1,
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
  siteData.urlMatches = els.urlMatchesInput ? els.urlMatchesInput.value : siteData.urlMatches;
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
  siteData.urlMatches = els.urlMatchesInput ? els.urlMatchesInput.value : siteData.urlMatches;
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

function canUseScriptingApi() {
  return !!(chrome && chrome.scripting && typeof chrome.scripting.executeScript === "function");
}

function isInjectableUrl(url) {
  return /^https?:\/\//i.test(String(url || ""));
}

async function ensureContentScript(tabId) {
  const tab = await getTabById(tabId);

  if (!tab?.id || !isInjectableUrl(tab.url)) {
    console.warn("BSS injection skipped for non-web tab:", tab?.url);
    return false;
  }

  if (!canUseScriptingApi()) {
    console.warn("BSS injection unavailable: chrome.scripting.executeScript is missing. Check the manifest for the 'scripting' permission, then fully reload the extension.");
    setStatus("Missing scripting permission. Reload the extension.");
    return false;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: [CONTENT_SCRIPT_FILE, ELEMENT_PICKER_FILE]
    });
    return true;
  } catch (err) {
    console.warn("BSS injection failed:", err);
    return false;
  }
}

async function sendMessageToLinkedTab(message) {
  const tab = await resolveLinkedTab();

  if (!tab?.id) {
    console.warn("BSS no linked site tab found for message:", message?.type);
    setStatus("No matching site tab found.");
    return null;
  }

  linkedTabId = tab.id;
  updateLinkedUrlField(tab);

  try {
    return await chrome.tabs.sendMessage(tab.id, message);
  } catch (err) {
    const injected = await ensureContentScript(tab.id);
    if (!injected) {
      setStatus("Could not attach to that tab.");
      return null;
    }

    try {
      return await chrome.tabs.sendMessage(tab.id, message);
    } catch (retryErr) {
      console.warn("BSS sendMessage retry failed:", retryErr);
      setStatus("That tab is not ready yet. Reload it once.");
      return null;
    }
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

  const response = await sendMessageToLinkedTab({ type: "BSS_START_PICKER" });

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

/* =========================================================
   UNIVERSAL ICON LIBRARY
   ---------------------------------------------------------
   Icons are stored once in chrome.storage.local as data URLs.
   Site CSS refers to them by name with:

     --bama-icon: "star-off";

   content.js renders the stored image itself, so the target web
   site does not need permission to load an outside image host.
   ========================================================= */

function normalizeIconLibrary(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const name = String(value?.name || key || "").trim();
    const dataUrl = typeof value === "string"
      ? value
      : String(value?.dataUrl || value?.data || value?.src || "").trim();

    if (!name || !dataUrl.startsWith("data:")) continue;

    out[name] = {
      ...(typeof value === "object" && value ? value : {}),
      name,
      dataUrl
    };
  }

  return out;
}

function iconNameFromFileName(filename) {
  const base = String(filename || "icon")
    .replace(/\.[^.]+$/, "")
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return base || "icon";
}

function uniqueIconName(baseName, library = iconLibrary) {
  const wanted = String(baseName || "icon").trim() || "icon";
  if (!Object.prototype.hasOwnProperty.call(library, wanted)) return wanted;

  let n = 2;
  while (Object.prototype.hasOwnProperty.call(library, `${wanted}-${n}`)) n += 1;
  return `${wanted}-${n}`;
}


function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Could not read ${file?.name || "icon"}.`));
    reader.readAsDataURL(file);
  });
}

function loadImageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode icon image."));
    image.src = dataUrl;
  });
}

async function optimizeIconDataUrl(file) {
  const original = await readFileAsDataUrl(file);
  const mime = String(file?.type || "").toLowerCase();

  // Keep SVG intact. Raster icons are resized only when they are unusually
  // large, which keeps the icon library compact without hurting normal icons.
  if (mime === "image/svg+xml" || original.startsWith("data:image/svg+xml")) {
    return original;
  }

  let image;
  try {
    image = await loadImageFromDataUrl(original);
  } catch {
    return original;
  }

  const width = Math.max(1, Number(image.naturalWidth || image.width) || 1);
  const height = Math.max(1, Number(image.naturalHeight || image.height) || 1);
  const maxSide = 512;
  const scale = Math.min(1, maxSide / Math.max(width, height));

  if (scale >= 1 && file.size <= 350 * 1024) {
    return original;
  }

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) return original;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);

  try {
    return canvas.toDataURL("image/png");
  } catch {
    return original;
  }
}

async function saveIconLibrary(showStatus = true) {
  await chrome.storage.local.set({ [ICON_LIBRARY_KEY]: iconLibrary });
  renderIconLibrary();
  if (showStatus) setStatus("Icon Library saved.");
}

async function loadIconLibrary() {
  const result = await chrome.storage.local.get(ICON_LIBRARY_KEY);
  iconLibrary = normalizeIconLibrary(result[ICON_LIBRARY_KEY] || {});
  renderIconLibrary();
}

function renderIconLibrary() {
  const grid = els.iconLibraryGrid;
  const entries = Object.entries(iconLibrary)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { sensitivity: "base" }));

  if (els.iconLibraryCount) {
    els.iconLibraryCount.textContent = `${entries.length} icon${entries.length === 1 ? "" : "s"}`;
  }

  if (els.iconLibraryEmpty) {
    els.iconLibraryEmpty.classList.toggle("hidden", entries.length > 0);
  }

  if (!grid) return;

  grid.innerHTML = entries.map(([name, entry]) => {
    const safeName = escapeHtml(name);
    const safeSrc = escapeHtml(entry.dataUrl);
    return `
      <article class="icon-library-card" data-icon-name="${safeName}">
        <div class="icon-library-preview">
          <img src="${safeSrc}" alt="${safeName}">
        </div>
        <div class="icon-library-name" title="${safeName}">${safeName}</div>
        <code class="icon-library-code">--bama-icon: &quot;${safeName}&quot;;</code>
        <div class="icon-library-actions">
          <button type="button" class="icon-copy-btn" data-action="copy">Copy CSS</button>
          <button type="button" class="icon-rename-btn" data-action="rename">Rename</button>
          <button type="button" class="icon-delete-btn" data-action="delete">Delete</button>
        </div>
      </article>`;
  }).join("");
}

async function addIconFiles(files) {
  const list = Array.from(files || []).filter(file => String(file?.type || "").startsWith("image/"));
  if (!list.length) {
    setStatus("Choose one or more image files.");
    return;
  }

  setStatus(`Adding ${list.length} icon${list.length === 1 ? "" : "s"}...`);

  for (const file of list) {
    try {
      let suggested = iconNameFromFileName(file.name);

      if (list.length === 1) {
        const entered = window.prompt("Icon name used in CSS:", suggested);
        if (entered === null) continue;
        suggested = String(entered).trim() || suggested;
      }

      const name = uniqueIconName(suggested);
      const dataUrl = await optimizeIconDataUrl(file);

      iconLibrary[name] = {
        name,
        dataUrl,
        originalName: String(file.name || ""),
        mimeType: String(file.type || ""),
        addedAt: Date.now()
      };
    } catch (err) {
      console.error("BSS add icon failed:", file?.name, err);
      setStatus(`Could not add ${file?.name || "icon"}.`);
    }
  }

  await saveIconLibrary(false);
  setStatus(`Icon Library: ${Object.keys(iconLibrary).length} saved.`);
}

function openIconLibrary() {
  if (!els.iconLibraryModal) return;
  renderIconLibrary();
  els.iconLibraryModal.classList.remove("hidden");
}

function closeIconLibrary() {
  els.iconLibraryModal?.classList.add("hidden");
}

async function copyIconCss(name) {
  const text = `--bama-icon: "${name}";`;
  try {
    await navigator.clipboard.writeText(text);
    setStatus(`Copied ${name} CSS.`);
  } catch {
    setStatus(text);
  }
}

async function renameIcon(oldName) {
  const entry = iconLibrary[oldName];
  if (!entry) return;

  const entered = window.prompt("New icon name:", oldName);
  if (entered === null) return;

  const trimmed = String(entered).trim();
  if (!trimmed || trimmed === oldName) return;

  let newName = trimmed;
  if (Object.prototype.hasOwnProperty.call(iconLibrary, newName)) {
    const overwrite = window.confirm(`An icon named "${newName}" already exists. Replace it?`);
    if (!overwrite) return;
  }

  delete iconLibrary[oldName];
  iconLibrary[newName] = { ...entry, name: newName };
  await saveIconLibrary(false);
  setStatus(`Renamed ${oldName} to ${newName}.`);
}

async function deleteIcon(name) {
  if (!Object.prototype.hasOwnProperty.call(iconLibrary, name)) return;
  if (!window.confirm(`Delete icon "${name}"?`)) return;

  delete iconLibrary[name];
  await saveIconLibrary(false);
  setStatus(`Deleted ${name}.`);
}

async function handleIconLibraryClick(event) {
  const button = event.target.closest("button[data-action]");
  const card = event.target.closest("[data-icon-name]");
  if (!button || !card) return;

  const name = card.dataset.iconName || "";
  const action = button.dataset.action;

  if (action === "copy") await copyIconCss(name);
  if (action === "rename") await renameIcon(name);
  if (action === "delete") await deleteIcon(name);
}


function openBackupHandleDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(BACKUP_DB_NAME, BACKUP_DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(BACKUP_DB_STORE)) {
        db.createObjectStore(BACKUP_DB_STORE);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open backup handle database."));
  });
}

async function loadStoredBackupDirectoryHandle() {
  try {
    const db = await openBackupHandleDb();
    const handle = await new Promise((resolve, reject) => {
      const tx = db.transaction(BACKUP_DB_STORE, "readonly");
      const request = tx.objectStore(BACKUP_DB_STORE).get(BACKUP_DIR_KEY);
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error("Could not read backup folder."));
    });
    db.close();
    return handle;
  } catch (err) {
    console.warn("BSS could not load backup folder handle:", err);
    return null;
  }
}

async function storeBackupDirectoryHandle(handle) {
  const db = await openBackupHandleDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(BACKUP_DB_STORE, "readwrite");
    tx.objectStore(BACKUP_DB_STORE).put(handle, BACKUP_DIR_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("Could not remember backup folder."));
    tx.onabort = () => reject(tx.error || new Error("Could not remember backup folder."));
  });
  db.close();
}

async function getBackupPermissionState(handle = backupDirectoryHandle) {
  if (!handle) return "missing";

  try {
    if (typeof handle.queryPermission !== "function") return "granted";
    return await handle.queryPermission({ mode: "readwrite" });
  } catch (err) {
    console.warn("BSS backup permission check failed:", err);
    return "prompt";
  }
}

async function ensureBackupPermission(requestIfNeeded = false) {
  if (!backupDirectoryHandle) {
    backupPermissionState = "missing";
    return false;
  }

  let state = await getBackupPermissionState(backupDirectoryHandle);

  if (state !== "granted" && requestIfNeeded && typeof backupDirectoryHandle.requestPermission === "function") {
    try {
      state = await backupDirectoryHandle.requestPermission({ mode: "readwrite" });
    } catch (err) {
      console.warn("BSS backup permission request failed:", err);
    }
  }

  backupPermissionState = state;
  return state === "granted";
}

function backupDateStamp(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function backupHourStamp(date = new Date()) {
  const hour24 = date.getHours();
  const hour12 = hour24 % 12 || 12;
  const amPm = hour24 >= 12 ? "PM" : "AM";
  return `${backupDateStamp(date)} - ${String(hour12).padStart(2, "0")} ${amPm}`;
}

function backupFullStamp(date = new Date()) {
  const hour24 = date.getHours();
  const hour12 = hour24 % 12 || 12;
  const amPm = hour24 >= 12 ? "PM" : "AM";
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${backupDateStamp(date)} - ${String(hour12).padStart(2, "0")}-${minutes}-${seconds} ${amPm}`;
}

async function readBackupFolderText(filename) {
  try {
    const fileHandle = await backupDirectoryHandle.getFileHandle(filename);
    const file = await fileHandle.getFile();
    return await file.text();
  } catch (err) {
    if (err?.name === "NotFoundError") return null;
    throw err;
  }
}

async function writeBackupFolderText(filename, text) {
  const fileHandle = await backupDirectoryHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(text);
  await writable.close();
}

async function backupFolderFileExists(filename) {
  try {
    await backupDirectoryHandle.getFileHandle(filename);
    return true;
  } catch (err) {
    if (err?.name === "NotFoundError") return false;
    throw err;
  }
}

async function pruneBackupFiles(prefix, keepCount) {
  const names = [];

  try {
    for await (const [name, handle] of backupDirectoryHandle.entries()) {
      if (handle.kind === "file" && name.startsWith(prefix) && name.endsWith(".json")) {
        names.push(name);
      }
    }
  } catch (err) {
    console.warn("BSS could not scan backup folder:", err);
    return;
  }

  names.sort().reverse();
  for (const name of names.slice(keepCount)) {
    try {
      await backupDirectoryHandle.removeEntry(name);
    } catch (err) {
      console.warn(`BSS could not prune old backup ${name}:`, err);
    }
  }
}

async function getLatestExternalBackupTimestamp() {
  if (!backupDirectoryHandle) return 0;

  try {
    const text = await readBackupFolderText(AUTO_BACKUP_LATEST_FILE);
    if (!text) return 0;
    const parsed = JSON.parse(text);
    return Number(parsed?.exportedAt) || 0;
  } catch {
    return 0;
  }
}

function renderBackupFolderStatus() {
  if (!els.backupFolderStatus) return;

  els.backupFolderStatus.classList.toggle("needs-attention", backupPermissionState !== "granted");

  if (!backupDirectoryHandle) {
    els.backupFolderStatus.textContent = "Full backup folder: Not configured";
    if (els.chooseBackupFolderBtn) els.chooseBackupFolderBtn.textContent = "Choose Backup Folder";
    return;
  }

  if (els.chooseBackupFolderBtn) els.chooseBackupFolderBtn.textContent = "Change Backup Folder";

  if (backupPermissionState !== "granted") {
    els.backupFolderStatus.textContent = `Full backup folder: ${backupDirectoryHandle.name} - needs access`;
    return;
  }

  const lastText = lastExternalBackupAt
    ? ` - Last: ${new Date(lastExternalBackupAt).toLocaleString()}`
    : " - Ready";

  els.backupFolderStatus.textContent = `Full backup folder: ${backupDirectoryHandle.name}${lastText}`;
}

async function refreshBackupFolderStatus() {
  if (!backupDirectoryHandle) {
    backupPermissionState = "missing";
    lastExternalBackupAt = 0;
    renderBackupFolderStatus();
    return;
  }

  backupPermissionState = await getBackupPermissionState(backupDirectoryHandle);
  if (backupPermissionState === "granted") {
    lastExternalBackupAt = await getLatestExternalBackupTimestamp();
  }
  renderBackupFolderStatus();
}

async function buildAutomaticBackupText(reason) {
  const backup = await buildBackupObject();
  backup.automaticBackup = true;
  backup.backupReason = reason || "save";
  return {
    backup,
    text: JSON.stringify(backup, null, 2)
  };
}

async function writeAutomaticBackup(reason = "save", options = {}) {
  const { forceManualSnapshot = false } = options;

  if (!backupDirectoryHandle) {
    backupPermissionState = "missing";
    renderBackupFolderStatus();
    return { ok: false, reason: "not-configured" };
  }

  const allowed = await ensureBackupPermission(false);
  if (!allowed) {
    renderBackupFolderStatus();
    return { ok: false, reason: "permission" };
  }

  try {
    const { backup, text } = await buildAutomaticBackupText(reason);
    const now = new Date(backup.exportedAt);
    const oldLatestText = await readBackupFolderText(AUTO_BACKUP_LATEST_FILE);
    const snapshotText = oldLatestText || text;

    if (oldLatestText) {
      await writeBackupFolderText(AUTO_BACKUP_PREVIOUS_FILE, oldLatestText);
    }

    const hourlyName = `${AUTO_BACKUP_HOURLY_PREFIX}${backupHourStamp(now)}.json`;
    if (!(await backupFolderFileExists(hourlyName))) {
      await writeBackupFolderText(hourlyName, snapshotText);
    }

    const dailyName = `${AUTO_BACKUP_DAILY_PREFIX}${backupDateStamp(now)}.json`;
    if (!(await backupFolderFileExists(dailyName))) {
      await writeBackupFolderText(dailyName, snapshotText);
    }

    if (forceManualSnapshot) {
      const manualName = `${AUTO_BACKUP_MANUAL_PREFIX}${backupFullStamp(now)}.json`;
      await writeBackupFolderText(manualName, text);
    }

    await writeBackupFolderText(AUTO_BACKUP_LATEST_FILE, text);

    await Promise.all([
      pruneBackupFiles(AUTO_BACKUP_HOURLY_PREFIX, AUTO_BACKUP_MAX_HOURLY),
      pruneBackupFiles(AUTO_BACKUP_DAILY_PREFIX, AUTO_BACKUP_MAX_DAILY),
      pruneBackupFiles(AUTO_BACKUP_MANUAL_PREFIX, AUTO_BACKUP_MAX_MANUAL)
    ]);

    lastExternalBackupAt = backup.exportedAt;
    backupPermissionState = "granted";
    renderBackupFolderStatus();

    return { ok: true, exportedAt: backup.exportedAt };
  } catch (err) {
    console.error("BSS automatic backup failed:", err);
    backupPermissionState = await getBackupPermissionState(backupDirectoryHandle);
    renderBackupFolderStatus();
    return { ok: false, reason: "write-failed", error: err };
  }
}

async function chooseBackupFolder() {
  if (typeof window.showDirectoryPicker !== "function") {
    setStatus("Chrome cannot choose the full-backup folder here. Use Export Full Backup As...");
    return;
  }

  try {
    const handle = await window.showDirectoryPicker({
      id: "bama-site-styler-backup-folder",
      mode: "readwrite"
    });

    backupDirectoryHandle = handle;
    await storeBackupDirectoryHandle(handle);

    const allowed = await ensureBackupPermission(true);
    if (!allowed) {
      renderBackupFolderStatus();
      setStatus("Backup folder selected, but write access was not granted.");
      return;
    }

    const result = await writeAutomaticBackup("backup-folder-selected", { forceManualSnapshot: true });
    if (result.ok) {
      setStatus(`Backup folder set to ${handle.name}. First backup created.`);
    } else {
      setStatus("Backup folder selected, but the first backup could not be written.");
    }
  } catch (err) {
    if (err?.name === "AbortError") {
      setStatus("Backup folder unchanged.");
      return;
    }

    console.error("BSS choose backup folder failed:", err);
    setStatus("Could not select backup folder.");
  }
}

async function backupNow() {
  if (!backupDirectoryHandle) {
    setStatus("Choose the full-backup folder first.");
    return;
  }

  const allowed = await ensureBackupPermission(true);
  if (!allowed) {
    renderBackupFolderStatus();
    setStatus("Backup folder access was not granted.");
    return;
  }

  const result = await writeAutomaticBackup("manual-backup", { forceManualSnapshot: true });
  setStatus(result.ok ? "Full BSS backup created." : "Full BSS backup failed.");
}

async function initializeExternalBackup() {
  backupDirectoryHandle = await loadStoredBackupDirectoryHandle();
  await refreshBackupFolderStatus();
}

async function runPostSaveBackup(savedMessage, reason) {
  if (!backupDirectoryHandle) {
    setStatus(`${savedMessage} Full external backup is not configured yet.`);
    return;
  }

  const allowed = await ensureBackupPermission(false);
  if (!allowed) {
    setStatus(`${savedMessage} Full-backup folder needs access.`);
    renderBackupFolderStatus();
    return;
  }

  const result = await writeAutomaticBackup(reason);
  setStatus(result.ok ? `${savedMessage} Full backup updated.` : `${savedMessage} Full external backup failed.`);
}

function getBackupFileName() {
  const now = new Date();
  return `${BACKUP_FILE_PREFIX} - ${backupFullStamp(now)}.json`;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function buildBackupObject() {
  const result = await chrome.storage.local.get([SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY, ICON_LIBRARY_KEY]);
  return {
    backupType: "BamaSiteStylerBackup",
    version: 2,
    exportedAt: Date.now(),
    [SITE_STORAGE_KEY]: deepClone(result[SITE_STORAGE_KEY] || {}),
    [GLOBAL_LAYOUT_KEY]: deepClone(result[GLOBAL_LAYOUT_KEY] || collectGlobalLayoutRecord()),
    [ICON_LIBRARY_KEY]: deepClone(result[ICON_LIBRARY_KEY] || {})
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

  if (backupDirectoryHandle && (await ensureBackupPermission(false))) {
    await writeAutomaticBackup("before-import", { forceManualSnapshot: true });
  }

  await chrome.storage.local.set({
    [SITE_STORAGE_KEY]: parsed[SITE_STORAGE_KEY],
    [GLOBAL_LAYOUT_KEY]: parsed[GLOBAL_LAYOUT_KEY],
    [ICON_LIBRARY_KEY]: normalizeIconLibrary(parsed[ICON_LIBRARY_KEY] || {})
  });

  await loadAllData();
  switchSection("siteSettings");

  if (backupDirectoryHandle && (await ensureBackupPermission(false))) {
    await writeAutomaticBackup("after-import");
  }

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
  const result = await chrome.storage.local.get([SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY, ICON_LIBRARY_KEY]);
  const allSites = result[SITE_STORAGE_KEY] || {};
  const storedSite = allSites[currentHost] || null;
  const storedGlobal = result[GLOBAL_LAYOUT_KEY] || null;
  iconLibrary = normalizeIconLibrary(result[ICON_LIBRARY_KEY] || {});
  renderIconLibrary();

  const normalizedLayout = normalizeLayoutRecord(storedGlobal, storedSite);
  globalLayout.sections = normalizedLayout.sections.map(section => ({ ...section }));
  globalLayout.sectionOrderVersion = normalizedLayout.sectionOrderVersion;

  // One-time migration: establish a sensible default order, then let Manage Sections own it forever.
  if (globalLayout.sectionOrderVersion < 1) {
    globalLayout.sections = getStandardOrderedSections(globalLayout.sections);
    globalLayout.sectionOrderVersion = 1;

    const migratedLayoutRecord = {
      version: 2,
      sectionOrderVersion: 1,
      sections: globalLayout.sections.map(section => ({
        id: section.id,
        label: section.label,
        type: section.type
      })),
      templateCssBySection: { ...normalizedLayout.templateCssBySection },
      templateSectionNotes: { ...normalizedLayout.templateSectionNotes },
      templateTextRules: normalizedLayout.templateTextRules,
      templateDomScript: normalizedLayout.templateDomScript,
      templateScriptEnabled: normalizedLayout.templateScriptEnabled,
      templateScriptUseDollar: normalizedLayout.templateScriptUseDollar,
      templateScriptWatchDom: normalizedLayout.templateScriptWatchDom
    };

    await chrome.storage.local.set({ [GLOBAL_LAYOUT_KEY]: migratedLayoutRecord });
  }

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
  if (showStatus) setStatus("Default layout/template saved inside Chrome for new sites.");
}

async function saveSiteData(showStatus = true) {
  if (!currentHost) return;

  const result = await chrome.storage.local.get(SITE_STORAGE_KEY);
  const allSites = result[SITE_STORAGE_KEY] || {};
  allSites[currentHost] = collectSiteRecord();

  await chrome.storage.local.set({ [SITE_STORAGE_KEY]: allSites });
  dirtySite = false;
  updateSaveSiteButtonState();

  if (showStatus) setStatus(`Saved ${currentHost} inside Chrome.`);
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
  /* Save the section we are leaving before changing currentSection. */
  syncCurrentCodeIntoSiteData();
  closeEditorFind(false);
  currentSection = sectionId;

  buildSidebar();
  updateHeaderForSection(sectionId);
  updateSectionNotesButtonVisibility();

  let editorToRefresh = null;

  if (SECTION_META[sectionId]) {
    showPanel(SECTION_META[sectionId].panel);
    clearColorMarks();

    if (sectionId === "siteScript") {
      updateSiteScriptEditor();
      activeEditorKind = "script";
      editorToRefresh = siteScriptEditor;
    } else if (sectionId === "textRules") {
      activeEditorKind = "textRules";
      editorToRefresh = textRulesEditor;
    }
  } else {
    showPanel("codeEditor");
    updateCodeEditorFromSection();
    activeEditorKind = "code";
    editorToRefresh = codeEditor;
  }

  /*
   * Let the new panel paint first. Then do ONE CodeMirror refresh and ONE
   * navigator/color pass. The old path could do several of each per click.
   */
  requestAnimationFrame(() => {
    editorToRefresh?.refresh();

    if (getSectionById(currentSection)) {
      renderColorSwatches();
    }

    renderJumpTags();
  });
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
  ensurePrepareCleanLayoutButton();
  els.manageSectionsModal.classList.remove("hidden");
}

function closeManageSections() {
  els.manageSectionsModal.classList.add("hidden");
}


/* ====================================================================================================
   PREPARE CLEAN LAYOUT
   ----------------------------------------------------------------------------------------------------
   Converts every CSS rule selector in every CSS section to the harmless generic type selector
   "selector", while preserving declarations, comments, formatting, and rule-list at-rules such as
   @media and @supports. It also clears Site Script and Text Match Rules so Save Default Layout creates a
   genuinely fresh template for new sites.
   ==================================================================================================== */

function findCssOpenBrace(text, startIndex = 0) {
  let quote = "";
  let inComment = false;

  for (let i = Math.max(0, startIndex); i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "{") return i;
  }

  return -1;
}

/* ----------------------------------------------------------------------------------------------------
   findCssMatchingBrace()
   ---------------------------------------------------------------------------------------------------- */

function findCssMatchingBrace(text, openIndex) {
  let depth = 0;
  let quote = "";
  let inComment = false;

  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "{") depth++;
    if (ch === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }

  return -1;
}

/* ----------------------------------------------------------------------------------------------------
   findLastCssStatementSemicolon()
   ---------------------------------------------------------------------------------------------------- */

function findLastCssStatementSemicolon(text) {
  let quote = "";
  let inComment = false;
  let parenDepth = 0;
  let bracketDepth = 0;
  let last = -1;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i++;
      }
      continue;
    }

    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = "";
      continue;
    }

    if (ch === "/" && next === "*") {
      inComment = true;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "(") parenDepth++;
    else if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);
    else if (ch === "[") bracketDepth++;
    else if (ch === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    else if (ch === ";" && parenDepth === 0 && bracketDepth === 0) last = i;
  }

  return last;
}

/* ----------------------------------------------------------------------------------------------------
   splitCssHeaderTrivia()
   ---------------------------------------------------------------------------------------------------- */

function splitCssHeaderTrivia(header) {
  const leadingMatch = header.match(/^((?:\s|\/\*[\s\S]*?\*\/)*)/);
  const leading = leadingMatch?.[0] || "";
  const remainder = header.slice(leading.length);
  const trailingMatch = remainder.match(/\s*$/);
  const trailing = trailingMatch?.[0] || "";
  const core = remainder.slice(0, remainder.length - trailing.length);

  return { leading, core, trailing };
}

/* ----------------------------------------------------------------------------------------------------
   genericizeCssRuleList()
   ---------------------------------------------------------------------------------------------------- */

function genericizeCssRuleList(cssText) {
  const text = String(cssText || "");
  const groupAtRules = new Set([
    "media",
    "supports",
    "container",
    "layer",
    "scope",
    "document",
    "-moz-document"
  ]);

  let out = "";
  let cursor = 0;

  while (cursor < text.length) {
    const open = findCssOpenBrace(text, cursor);
    if (open === -1) {
      out += text.slice(cursor);
      break;
    }

    const close = findCssMatchingBrace(text, open);
    if (close === -1) {
      out += text.slice(cursor);
      break;
    }

    const rawHeader = text.slice(cursor, open);
    const lastSemicolon = findLastCssStatementSemicolon(rawHeader);
    const prefix = lastSemicolon >= 0 ? rawHeader.slice(0, lastSemicolon + 1) : "";
    const candidate = lastSemicolon >= 0 ? rawHeader.slice(lastSemicolon + 1) : rawHeader;
    const { leading, core, trailing } = splitCssHeaderTrivia(candidate);
    const trimmedCore = core.trim();
    const body = text.slice(open + 1, close);

    if (!trimmedCore) {
      out += rawHeader + "{" + body + "}";
      cursor = close + 1;
      continue;
    }

    if (trimmedCore.startsWith("@")) {
      const name = trimmedCore.match(/^@([\\w-]+)/)?.[1]?.toLowerCase() || "";
      out += rawHeader + "{";
      out += groupAtRules.has(name) ? genericizeCssRuleList(body) : body;
      out += "}";
      cursor = close + 1;
      continue;
    }

    out += prefix + leading + "selector" + trailing + "{" + body + "}";
    cursor = close + 1;
  }

  return out;
}

/* ----------------------------------------------------------------------------------------------------
   prepareCleanLayout()
   ---------------------------------------------------------------------------------------------------- */

function prepareCleanLayout() {
  const ok = window.confirm(
    "Prepare a clean global layout?\\n\\n" +
    "This will change the CURRENT site's editor data by:\\n" +
    "• replacing every CSS rule selector in every CSS section with: selector\\n" +
    "• clearing Site Script\\n" +
    "• clearing Text Match Rules\\n" +
    "• turning Site Script OFF\\n\\n" +
    "It will NOT click Save Default Layout for you. You can inspect everything first."
  );

  if (!ok) return;

  syncCurrentCodeIntoSiteData();

  for (const section of globalLayout.sections) {
    siteData.cssBySection[section.id] = genericizeCssRuleList(
      siteData.cssBySection[section.id] || ""
    );
  }

  siteData.domScript = "";
  siteData.textRules = "";
  siteData.scriptEnabled = false;
  siteData.scriptUseDollar = true;
  siteData.scriptWatchDom = false;

  if (siteScriptEditor) siteScriptEditor.setValue("");
  if (textRulesEditor) textRulesEditor.setValue("");

  if (els.scriptEnabledToggle) els.scriptEnabledToggle.checked = false;
  if (els.scriptUseDollarToggle) els.scriptUseDollarToggle.checked = true;
  if (els.scriptWatchDomToggle) els.scriptWatchDomToggle.checked = false;

  updateCodeEditorFromSection();
  renderJumpTags();
  markSiteDirty();
  scheduleAutoApply();
  scheduleLivePreview();

  setStatus('Clean layout prepared. Inspect it, then click "Save Default Layout" when ready.');
  closeManageSections();
}

/* ----------------------------------------------------------------------------------------------------
   ensurePrepareCleanLayoutButton()
   ---------------------------------------------------------------------------------------------------- */

function ensurePrepareCleanLayoutButton() {
  if (document.getElementById("prepareCleanLayoutBtn")) return;

  const actions = els.addSectionBtn?.parentElement;
  if (!actions) return;

  const button = document.createElement("button");
  button.id = "prepareCleanLayoutBtn";
  button.type = "button";
  button.className = "btn btn-blue";
  button.textContent = "Prepare Clean Layout";
  button.title = "Replace all CSS selectors with the generic selector and clear Site Script/Text Rules before saving a global layout.";
  button.addEventListener("click", prepareCleanLayout);

  actions.appendChild(button);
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
    if (backupDirectoryHandle) await ensureBackupPermission(true);
    await saveLayoutData(false);
    await runPostSaveBackup("Default layout/template saved inside Chrome.", "save-layout");
  });

  els.saveSiteBtn.addEventListener("click", async () => {
    if (backupDirectoryHandle) await ensureBackupPermission(true);
    await saveSiteData(false);
    await runPostSaveBackup(`Saved ${currentHost} inside Chrome.`, "save-site");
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

  els.chooseBackupFolderBtn?.addEventListener("click", async () => {
    await chooseBackupFolder();
  });

  els.backupNowBtn?.addEventListener("click", async () => {
    await backupNow();
  });

  els.exportBackupBtn?.addEventListener("click", async () => {
    await exportBackup();
  });

  els.importBackupBtn?.addEventListener("click", () => {
    els.importBackupInput?.click();
  });

  els.importBackupInput?.addEventListener("change", handleImportFileChange);

  els.iconLibraryBtn?.addEventListener("click", openIconLibrary);
  els.closeIconLibraryBtn?.addEventListener("click", closeIconLibrary);
  els.addIconBtn?.addEventListener("click", () => els.iconFileInput?.click());
  els.iconFileInput?.addEventListener("change", async event => {
    const input = event.target;
    await addIconFiles(input?.files || []);
    if (input) input.value = "";
  });
  els.iconLibraryGrid?.addEventListener("click", event => {
    void handleIconLibraryClick(event);
  });
  els.iconLibraryModal?.addEventListener("click", event => {
    if (event.target === els.iconLibraryModal) closeIconLibrary();
  });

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

  els.urlMatchesInput?.addEventListener("input", () => {
    siteData.urlMatches = els.urlMatchesInput.value;
    markSiteDirty();
    scheduleAutoApply();
  });

  els.urlMatchesInput?.addEventListener("change", () => {
    void refreshLinkedTabContext(true);
  });

  els.siteSummary.addEventListener("input", () => {
    siteData.siteSummary = els.siteSummary.value;
    markSiteDirty();
    scheduleAutoApply();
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

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !changes[ICON_LIBRARY_KEY]) return;
    iconLibrary = normalizeIconLibrary(changes[ICON_LIBRARY_KEY].newValue || {});
    renderIconLibrary();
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

  document.addEventListener(
    "keydown",
    e => {
      const key = String(e.key || "").toLowerCase();

      if ((e.ctrlKey || e.metaKey) && !e.altKey && key === "f") {
        const editor = getEditorForCurrentSection();
        if (editor) {
          e.preventDefault();
          e.stopImmediatePropagation();
          openEditorFind(editor);
          return;
        }
      }

      if (e.key === "F3" || e.code === "F3") {
        const editor = getEditorForCurrentSection();
        if (editor) {
          e.preventDefault();
          e.stopImmediatePropagation();
          editorFindState.editor = editor;
          if (els.editorFindBar?.hidden !== false) openEditorFind(editor);
          else moveEditorFind(e.shiftKey ? -1 : 1);
          return;
        }
      }

      // F9 sorts the highlighted selection before CodeMirror or Chrome can consume it.
      if (e.key === "F9" || e.code === "F9") {
        e.preventDefault();
        e.stopImmediatePropagation();
        sortSelectionInFocusedEditor();
        return;
      }

      if (e.key === "Escape") {
        if (els.editorFindBar?.hidden === false) {
          closeEditorFind();
          return;
        }
        if (!els.helpModal.classList.contains("hidden")) closeHelp();
        if (!els.manageSectionsModal.classList.contains("hidden")) closeManageSections();
        if (!els.sectionNotesModal.classList.contains("hidden")) closeSectionNotes();
        if (els.iconLibraryModal && !els.iconLibraryModal.classList.contains("hidden")) closeIconLibrary();
        if (isPickingElement) {
          void stopElementPicker(false);
        }
      }
    },
    true
  );
}


/* ====================================================================================================
   RIGHT-SIDE TOOLS PANEL
   ----------------------------------------------------------------------------------------------------
   Keeps navigation, Find/Search, Problems, and Selector Usage out of the vertical editor stack so the
   code area stays tall. Navigator stays visible at the top of the right panel; the other tools use tabs.
   The panel can be resized from its left edge or collapsed completely.
   ==================================================================================================== */

const RIGHT_TOOLS_STORAGE_KEY = "bssRightToolsPanelStateV1";
const rightToolsState = {
  panel: null,
  tabs: new Map(),
  bodies: new Map(),
  activeTab: "problems",
  collapsed: false,
  width: 340
};

function injectRightToolsStyles() {
  if (document.getElementById("bss-right-tools-style")) return;

  const style = document.createElement("style");
  style.id = "bss-right-tools-style";
  style.textContent = `
    .editor-shell.bss-has-right-tools {
      --bss-tools-w: 340px;
      grid-template-columns: var(--sidebar-w) minmax(0, 1fr) var(--bss-tools-w) !important;
    }

    .editor-shell.bss-has-right-tools.bss-tools-collapsed {
      --bss-tools-w: 46px !important;
    }

    .bss-right-tools {
      position: relative;
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      height: 100vh;
      overflow: hidden;
      border-left: 1px solid var(--line);
      background: #070707;
      color: var(--text);
    }

    .bss-right-tools-resizer {
      position: absolute;
      z-index: 12;
      top: 0;
      bottom: 0;
      left: -4px;
      width: 8px;
      cursor: ew-resize;
      touch-action: none;
    }

    .bss-right-tools-resizer:hover,
    .bss-right-tools.is-resizing .bss-right-tools-resizer {
      background: rgba(255, 154, 31, .22);
    }

    .bss-right-tools-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 58px;
      padding: 9px 10px 8px 12px;
      border-bottom: 1px solid var(--line);
      background: linear-gradient(180deg, #220000, #120000);
      flex: 0 0 auto;
    }

    .bss-right-tools-title {
      min-width: 0;
      color: #f0e890;
      font-size: 1.05rem;
      font-weight: 900;
      white-space: nowrap;
    }

    .bss-right-tools-collapse {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      flex: 0 0 auto;
      padding: 0;
      border: 1px solid #805016;
      border-radius: 8px;
      background: linear-gradient(180deg, var(--btn-amber-1), var(--btn-amber-2));
      color: #fff2bd;
      font: 900 24px/1 Arial, sans-serif;
      cursor: pointer;
    }

    .bss-right-navigator-fixed {
      flex: 0 1 44%;
      min-height: 150px;
      max-height: 46vh;
      overflow: auto;
      padding: 10px;
      border-bottom: 1px solid #4b2b08;
      background: #080808;
      scrollbar-width: thin;
      scrollbar-color: #70420a #0a0a0a;
    }

    .bss-right-tools-tabs {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      padding: 9px;
      border-bottom: 1px solid #4b2b08;
      background: #0b0b0b;
      flex: 0 0 auto;
    }

    .bss-right-tool-tab {
      min-width: 0;
      min-height: 34px;
      padding: 6px 7px;
      border: 1px solid #5a390d;
      border-radius: 8px;
      background: #17110a;
      color: #e0b880;
      -webkit-text-fill-color: #e0b880;
      font: 800 12px/1.15 "Segoe UI", Arial, sans-serif;
      cursor: pointer;
    }

    .bss-right-tool-tab:hover {
      filter: brightness(125%);
    }

    .bss-right-tool-tab.is-active {
      border-color: #b77217;
      background: #5a2d00;
      color: #fff;
      -webkit-text-fill-color: #fff;
    }

    .bss-right-tools-content {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      overflow: hidden;
    }

    .bss-right-tool-body {
      display: none;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      overflow: auto;
      padding: 10px;
      scrollbar-width: thin;
      scrollbar-color: #70420a #0a0a0a;
    }

    .bss-right-tool-body.is-active {
      display: block;
    }

    .bss-right-search-launchers {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 7px;
      margin-bottom: 10px;
    }

    .bss-right-tool-placeholder {
      padding: 10px;
      border: 1px solid #352510;
      border-radius: 8px;
      background: #0b0b0b;
      color: #a9a9a9;
      font-size: 13px;
      line-height: 1.4;
    }

    /* Hide the old launch buttons. Their keyboard shortcuts still work. */
    #siteSearchOpenBtn,
    #problemsOpenBtn,
    #selectorUsageOpenBtn,
    .editor-find-open-btn {
      display: none !important;
    }

    /* Navigator lives vertically in the right panel instead of above the editor. */
    .bss-right-tools .jump-tags-panel {
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      border-radius: 0 !important;
      background: transparent !important;
    }

    .bss-right-tools .bss-jump-navigator {
      display: flex !important;
      flex-direction: column !important;
      align-items: stretch !important;
      gap: 8px !important;
    }

    .bss-right-tools .bss-jump-navigator .jump-tags-list {
      display: flex !important;
      flex-direction: column !important;
      gap: 8px !important;
    }

    .bss-right-tools .jump-navigator-select {
      width: 100% !important;
      min-width: 0 !important;
    }

    .bss-right-tools .jump-navigator-count {
      margin-top: 2px;
      color: #8f8f8f !important;
      white-space: normal !important;
    }

    .bss-right-tools .jump-tags-title {
      display: block !important;
      margin: 0 0 8px !important;
      color: #f0e890 !important;
      -webkit-text-fill-color: #f0e890 !important;
      font-size: 13px !important;
      font-weight: 900 !important;
      line-height: 1.25 !important;
    }

    .bss-right-tools .jump-navigator-items {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
    }

    .bss-right-tools .jump-navigator-item {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-width: 0;
      padding: 6px 7px;
      border: 1px solid #3d2a10;
      border-radius: 6px;
      background: #101010;
      color: #e0b880;
      -webkit-text-fill-color: #e0b880;
      text-align: left;
      font: 700 12px/1.25 "Segoe UI", Arial, sans-serif;
      cursor: pointer;
    }

    .bss-right-tools .jump-navigator-item:hover {
      border-color: #805016;
      filter: brightness(125%);
    }

    .bss-right-tools .jump-navigator-item.is-active {
      border-color: #c77b13;
      background: #4b2600;
      color: #fff;
      -webkit-text-fill-color: #fff;
    }

    .bss-right-tools .jump-navigator-item-name {
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .bss-right-tools .jump-navigator-item-line {
      color: #969696;
      -webkit-text-fill-color: #969696;
      font-size: 11px;
      font-weight: 700;
    }

    .bss-right-tools .jump-navigator-item.is-active .jump-navigator-item-line {
      color: #f0e890;
      -webkit-text-fill-color: #f0e890;
    }

    /* Existing tool panels are now embedded cards in the side panel. */
    .bss-right-tools .editor-find-bar,
    .bss-right-tools .site-search-panel,
    .bss-right-tools .problems-panel,
    .bss-right-tools .selector-usage-panel {
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      border: 0 !important;
      background: transparent !important;
      box-sizing: border-box !important;
    }

    .bss-right-tools .editor-find-bar {
      flex-wrap: wrap !important;
      gap: 7px !important;
    }

    .bss-right-tools .editor-find-scope,
    .bss-right-tools #editorFindInput {
      flex: 1 1 100% !important;
      width: 100% !important;
      min-width: 0 !important;
      max-width: none !important;
    }

    .bss-right-tools .editor-find-count {
      min-width: 0 !important;
      margin-right: auto;
      text-align: left !important;
    }

    .bss-right-tools .site-search-toolbar,
    .bss-right-tools .selector-usage-toolbar,
    .bss-right-tools .problems-toolbar {
      align-items: stretch !important;
      gap: 7px !important;
    }

    .bss-right-tools .site-search-toolbar,
    .bss-right-tools .selector-usage-toolbar {
      display: flex !important;
      flex-wrap: wrap !important;
    }

    .bss-right-tools .site-search-scope,
    .bss-right-tools .selector-usage-title {
      flex: 1 1 100% !important;
    }

    .bss-right-tools .site-search-input,
    .bss-right-tools .selector-usage-input {
      flex: 1 1 100% !important;
      width: 100% !important;
      min-width: 0 !important;
      max-width: none !important;
    }

    .bss-right-tools .site-search-count,
    .bss-right-tools .selector-usage-count {
      min-width: 0 !important;
      flex: 1 1 100% !important;
      text-align: left !important;
    }

    .bss-right-tools .site-search-results,
    .bss-right-tools .selector-usage-results,
    .bss-right-tools .problems-list {
      max-height: none !important;
      margin-top: 9px;
    }

    .bss-right-tools .site-search-panel,
    .bss-right-tools .selector-usage-panel,
    .bss-right-tools .problems-panel {
      display: block;
    }

    .bss-right-tools .site-search-panel[hidden],
    .bss-right-tools .selector-usage-panel[hidden],
    .bss-right-tools .problems-panel[hidden],
    .bss-right-tools .editor-find-bar[hidden] {
      display: none !important;
    }

    .editor-shell.bss-tools-collapsed .bss-right-tools-title,
    .editor-shell.bss-tools-collapsed .bss-right-navigator-fixed,
    .editor-shell.bss-tools-collapsed .bss-right-tools-tabs,
    .editor-shell.bss-tools-collapsed .bss-right-tools-content,
    .editor-shell.bss-tools-collapsed .bss-right-tools-resizer {
      display: none !important;
    }

    .editor-shell.bss-tools-collapsed .bss-right-tools-head {
      justify-content: center;
      padding: 9px 5px;
    }

    .editor-shell.bss-tools-collapsed .bss-right-tools-collapse {
      width: 34px;
    }

    @media (max-width: 1100px) {
      .editor-shell.bss-has-right-tools:not(.bss-tools-collapsed) {
        --bss-tools-w: 290px;
      }
    }
  `;

  document.head.appendChild(style);
}

function loadRightToolsState() {
  try {
    const saved = JSON.parse(localStorage.getItem(RIGHT_TOOLS_STORAGE_KEY) || "{}");
    if (Number.isFinite(saved.width)) {
      rightToolsState.width = Math.max(260, Math.min(520, Number(saved.width)));
    }
    if (["search", "problems", "usage"].includes(saved.activeTab)) {
      rightToolsState.activeTab = saved.activeTab;
    } else if (saved.activeTab === "navigator") {
      /* v1 stored Navigator as a tab. Navigator is now permanently visible. */
      rightToolsState.activeTab = "problems";
    }
    rightToolsState.collapsed = saved.collapsed === true;
  } catch {}
}

function saveRightToolsState() {
  try {
    localStorage.setItem(RIGHT_TOOLS_STORAGE_KEY, JSON.stringify({
      width: rightToolsState.width,
      activeTab: rightToolsState.activeTab,
      collapsed: rightToolsState.collapsed
    }));
  } catch {}
}

function applyRightToolsSize() {
  const shell = document.querySelector(".editor-shell");
  if (!shell) return;

  shell.style.setProperty("--bss-tools-w", `${rightToolsState.width}px`);
  shell.classList.toggle("bss-tools-collapsed", rightToolsState.collapsed);

  const collapse = rightToolsState.panel?.querySelector(".bss-right-tools-collapse");
  if (collapse) {
    collapse.textContent = rightToolsState.collapsed ? "‹" : "›";
    collapse.title = rightToolsState.collapsed ? "Open tools panel" : "Collapse tools panel";
  }
}

function rightToolsShowTab(name) {
  if (!rightToolsState.panel) return;
  if (!rightToolsState.bodies.has(name)) return;

  const wasCollapsed = rightToolsState.collapsed;
  rightToolsState.activeTab = name;
  rightToolsState.collapsed = false;

  rightToolsState.tabs.forEach((button, key) => {
    button.classList.toggle("is-active", key === name);
  });

  rightToolsState.bodies.forEach((body, key) => {
    body.classList.toggle("is-active", key === name);
  });

  applyRightToolsSize();
  saveRightToolsState();

  /* Switching Search/Problems/Usage does not resize the editor. Refresh only if opening from collapsed. */
  if (wasCollapsed) refreshCurrentEditorLayout();
}

function moveToolPanelsIntoRightSide() {
  const navBody = document.getElementById("bssRightToolsNavigatorBody");
  const searchBody = rightToolsState.bodies.get("search");
  const problemsBody = rightToolsState.bodies.get("problems");
  const usageBody = rightToolsState.bodies.get("usage");

  if (navBody && els.jumpTagsPanel) {
    navBody.appendChild(els.jumpTagsPanel);
  }

  if (searchBody) {
    if (els.editorFindBar) searchBody.appendChild(els.editorFindBar);
    if (siteSearchState.panel) searchBody.appendChild(siteSearchState.panel);
  }

  if (problemsBody && problemsState.panel) {
    problemsBody.appendChild(problemsState.panel);
  }

  if (usageBody && selectorUsageState.panel) {
    usageBody.appendChild(selectorUsageState.panel);
  }
}

function updateRightToolsProblemsLabel() {
  const button = rightToolsState.tabs.get("problems");
  if (!button) return;
  const total = Array.isArray(problemsState.problems) ? problemsState.problems.length : 0;
  button.textContent = total ? `Problems ${total}` : "Problems";
}

function initRightToolsPanel() {
  if (document.getElementById("bssRightTools")) return;

  const shell = document.querySelector(".editor-shell");
  const main = document.querySelector(".main-panel");
  if (!shell || !main) return;

  injectRightToolsStyles();
  loadRightToolsState();

  shell.classList.add("bss-has-right-tools");

  const panel = document.createElement("aside");
  panel.id = "bssRightTools";
  panel.className = "bss-right-tools";

  const resizer = document.createElement("div");
  resizer.className = "bss-right-tools-resizer";
  resizer.title = "Drag to resize tools panel";

  const head = document.createElement("div");
  head.className = "bss-right-tools-head";

  const title = document.createElement("div");
  title.className = "bss-right-tools-title";
  title.textContent = "Tools";

  const collapse = document.createElement("button");
  collapse.type = "button";
  collapse.className = "bss-right-tools-collapse";

  head.append(title, collapse);

  /* Navigator stays visible all the time. Search / Problems / Usage live below it as tabs. */
  const navigatorFixed = document.createElement("section");
  navigatorFixed.className = "bss-right-navigator-fixed";

  const navigatorHost = document.createElement("div");
  navigatorHost.id = "bssRightToolsNavigatorBody";
  navigatorFixed.appendChild(navigatorHost);

  const tabs = document.createElement("div");
  tabs.className = "bss-right-tools-tabs";

  const content = document.createElement("div");
  content.className = "bss-right-tools-content";

  const specs = [
    ["search", "Search"],
    ["problems", "Problems"],
    ["usage", "Usage"]
  ];

  for (const [key, label] of specs) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "bss-right-tool-tab";
    tab.dataset.bssToolTab = key;
    tab.textContent = label;
    tabs.appendChild(tab);
    rightToolsState.tabs.set(key, tab);

    const body = document.createElement("div");
    body.className = "bss-right-tool-body";
    body.dataset.bssToolBody = key;
    content.appendChild(body);
    rightToolsState.bodies.set(key, body);
  }

  const searchBody = rightToolsState.bodies.get("search");
  if (searchBody) {
    const launchers = document.createElement("div");
    launchers.className = "bss-right-search-launchers";

    const findHere = document.createElement("button");
    findHere.type = "button";
    findHere.className = "btn btn-blue slim";
    findHere.textContent = "Find Here";
    findHere.title = "Find in the active editor (Ctrl+F)";

    const searchSite = document.createElement("button");
    searchSite.type = "button";
    searchSite.className = "btn btn-blue slim";
    searchSite.textContent = "Search Site";
    searchSite.title = "Search every section (Ctrl+Shift+F)";

    launchers.append(findHere, searchSite);
    searchBody.appendChild(launchers);

    findHere.addEventListener("click", () => openEditorFind());
    searchSite.addEventListener("click", openSiteSearch);
  }

  const usageBody = rightToolsState.bodies.get("usage");
  if (usageBody) {
    const helper = document.createElement("div");
    helper.className = "bss-right-tool-placeholder";
    helper.textContent = "Select a CSS selector or put the cursor on one, then open Usage. Alt+F12 works too.";
    usageBody.appendChild(helper);
  }

  panel.append(resizer, head, navigatorFixed, tabs, content);
  main.insertAdjacentElement("afterend", panel);
  rightToolsState.panel = panel;

  moveToolPanelsIntoRightSide();

  rightToolsState.tabs.get("search")?.addEventListener("click", () => {
    rightToolsShowTab("search");
  });

  rightToolsState.tabs.get("problems")?.addEventListener("click", () => {
    openProblemsPanel();
    updateRightToolsProblemsLabel();
  });

  rightToolsState.tabs.get("usage")?.addEventListener("click", () => {
    rightToolsShowTab("usage");
    if (getSectionById(currentSection)) openSelectorUsage();
  });

  collapse.addEventListener("click", () => {
    rightToolsState.collapsed = !rightToolsState.collapsed;
    applyRightToolsSize();
    saveRightToolsState();
    refreshCurrentEditorLayout();
  });

  resizer.addEventListener("pointerdown", event => {
    if (rightToolsState.collapsed) return;
    event.preventDefault();

    panel.classList.add("is-resizing");
    resizer.setPointerCapture?.(event.pointerId);

    const startX = event.clientX;
    const startWidth = panel.getBoundingClientRect().width;

    const onMove = moveEvent => {
      const delta = startX - moveEvent.clientX;
      rightToolsState.width = Math.max(260, Math.min(520, Math.round(startWidth + delta)));
      /* Resize the CSS grid live, but do not refresh every CodeMirror on every mouse pixel. */
      applyRightToolsSize();
    };

    const onUp = upEvent => {
      panel.classList.remove("is-resizing");
      resizer.releasePointerCapture?.(upEvent.pointerId);
      resizer.removeEventListener("pointermove", onMove);
      resizer.removeEventListener("pointerup", onUp);
      resizer.removeEventListener("pointercancel", onUp);
      saveRightToolsState();
      refreshCurrentEditorLayout();
    };

    resizer.addEventListener("pointermove", onMove);
    resizer.addEventListener("pointerup", onUp);
    resizer.addEventListener("pointercancel", onUp);
  });

  // Keep the right-side Problems badge synced with the existing checker.
  const problemButton = problemsState.openButton;
  if (problemButton) {
    new MutationObserver(updateRightToolsProblemsLabel).observe(problemButton, {
      childList: true,
      subtree: true,
      attributes: true
    });
  }

  const startCollapsed = rightToolsState.collapsed;
  rightToolsShowTab(rightToolsState.activeTab);
  rightToolsState.collapsed = startCollapsed;
  applyRightToolsSize();
  saveRightToolsState();
  updateRightToolsProblemsLabel();
  renderJumpTags();
  refreshCurrentEditorLayout();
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
  initEditorFind();
  initSiteSearch();
  initSelectorUsage();
  initProblemsPanel();
  initRightToolsPanel();
  bindEvents();
  await loadAllData();
  refreshProblems();
  await initializeExternalBackup();
  switchSection("siteSettings");
}

document.addEventListener("DOMContentLoaded", init);
