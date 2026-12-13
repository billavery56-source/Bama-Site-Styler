const STORAGE_KEY = "siteStylesByHost";
const EDITOR_PAGE = "editor.html";

const els = {
  siteName: document.getElementById("siteName"),
  enabledToggle: document.getElementById("enabledToggle"),
  openEditorBtn: document.getElementById("openEditorBtn"),
  saveToggleBtn: document.getElementById("saveToggleBtn"),
  status: document.getElementById("status")
};

let currentTab = null;
let currentHost = "";
let currentUrl = "";
let currentStyleHost = "";

/*________________________________________________________________________________________________________________________________________*/

function normalizeSharedHost(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^www\./, "")
    .replace(/\.+$/, "");
}

/*________________________________________________________________________________________________________________________________________*/

function normalizeSharedStyleRules(siteData) {
  const raw = siteData?.urlMatches
    ?? siteData?.linkedUrls
    ?? siteData?.extraLinkedUrls
    ?? siteData?.urlMatchesText
    ?? siteData?.linkedHosts
    ?? "";

  const values = Array.isArray(raw) ? raw : String(raw || "").split(/\r?\n/);

  return values
    .map(value => String(value || "").trim())
    .filter(Boolean);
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

function findStyleRecordForPage(allSites, pageUrlText, pageHost) {
  let bestStyleHost = "";
  let bestSiteData = null;
  let bestScore = -1;

  for (const [styleHost, siteData] of Object.entries(allSites || {})) {
    if (!siteData || typeof siteData !== "object") continue;

    for (const rule of normalizeSharedStyleRules(siteData)) {
      const score = getSharedStyleMatchScore(rule, pageUrlText);
      if (score > bestScore) {
        bestScore = score;
        bestStyleHost = styleHost;
        bestSiteData = siteData;
      }
    }
  }

  if (bestSiteData) {
    return {
      styleHost: bestStyleHost,
      siteData: bestSiteData,
      isShared: normalizeSharedHost(bestStyleHost) !== normalizeSharedHost(pageHost)
    };
  }

  const ownEntry = Object.entries(allSites || {}).find(([styleHost]) =>
    normalizeSharedHost(styleHost) === normalizeSharedHost(pageHost)
  );

  return {
    styleHost: ownEntry?.[0] || pageHost,
    siteData: ownEntry?.[1] || {},
    isShared: false
  };
}

function setStatus(message) {
  els.status.textContent = message;
}

function canEditUrl(url) {
  return Boolean(
    url &&
    !url.startsWith("chrome://") &&
    !url.startsWith("edge://") &&
    !url.startsWith("about:") &&
    !url.startsWith("chrome-extension://")
  );
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({
    active: true,
    currentWindow: true
  });
  return tabs[0] || null;
}

function getHostFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

async function loadCurrentSite() {
  currentTab = await getActiveTab();
  currentUrl = currentTab?.url || "";
  currentHost = getHostFromUrl(currentUrl);

  if (!canEditUrl(currentUrl) || !currentHost) {
    els.siteName.textContent = "This page is not editable";
    els.enabledToggle.disabled = true;
    els.saveToggleBtn.disabled = true;
    els.openEditorBtn.disabled = true;
    setStatus("Open a regular website tab.");
    return;
  }

  els.siteName.textContent = currentHost;

  const data = await chrome.storage.local.get(STORAGE_KEY);
  const allSites = data[STORAGE_KEY] || {};
  const resolved = findStyleRecordForPage(allSites, currentUrl, currentHost);
  const siteData = resolved.siteData;
  currentStyleHost = resolved.styleHost || currentHost;

  els.enabledToggle.checked = siteData.enabled !== false;
  setStatus(resolved.isShared ? `Shared style from ${currentStyleHost}.` : "Ready.");
}

async function saveEnabledState() {
  if (!currentStyleHost) return;

  const data = await chrome.storage.local.get(STORAGE_KEY);
  const allSites = data[STORAGE_KEY] || {};
  const existing = allSites[currentStyleHost] || {};

  allSites[currentStyleHost] = {
    ...existing,
    enabled: els.enabledToggle.checked,
    updatedAt: Date.now()
  };

  await chrome.storage.local.set({ [STORAGE_KEY]: allSites });

  try {
    await chrome.tabs.sendMessage(currentTab.id, { type: "BSS_REAPPLY" });
  } catch (err) {
    console.warn("Popup reapply failed:", err);
  }

  setStatus("Saved.");
}

async function openEditor() {
  if (!currentStyleHost) return;

  const url = chrome.runtime.getURL(
    `${EDITOR_PAGE}?host=${encodeURIComponent(currentStyleHost)}&tabId=${encodeURIComponent(currentTab.id || "")}`
  );
  await chrome.tabs.create({ url });
}

els.saveToggleBtn.addEventListener("click", saveEnabledState);
els.openEditorBtn.addEventListener("click", openEditor);
document.addEventListener("DOMContentLoaded", loadCurrentSite);
