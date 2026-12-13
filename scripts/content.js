(() => {
  /* =========================================================
     SINGLE-INSTANCE GUARD
     ---------------------------------------------------------
     The editor can occasionally inject content.js manually when
     reconnecting to a tab. Do not allow more than one live BSS
     content runtime in the same page/frame.
     ========================================================= */

  const BSS_INSTANCE_KEY = "__BAMA_SITE_STYLER_CONTENT_INSTANCE__";

  try {
    const existingInstance = globalThis[BSS_INSTANCE_KEY];

    if (existingInstance?.active) {
      return;
    }

    globalThis[BSS_INSTANCE_KEY] = {
      active: true,
      startedAt: Date.now()
    };
  } catch {
    // If the guard itself cannot be stored, continue normally.
  }

  function shouldSkipPage() {
    try {
      const protocol = String(location.protocol || "").toLowerCase();
      const hostname = String(location.hostname || "").toLowerCase();
      const href = String(location.href || "").toLowerCase();

      const blockedProtocols = new Set([
        "chrome:",
        "chrome-devtools:",
        "devtools:",
        "edge:",
        "about:",
        "view-source:",
        "moz-extension:",
        "chrome-extension:"
      ]);

      if (blockedProtocols.has(protocol)) return true;
      if (href.startsWith("chrome-devtools://")) return true;
      if (hostname === "devtools") return true;
      if (!(document instanceof HTMLDocument)) return true;
      if (!document.documentElement) return true;

      return false;
    } catch {
      return true;
    }
  }

  if (shouldSkipPage()) {
    return;
  }

  const SITE_STORAGE_KEY = "siteStylesByHost";
  const GLOBAL_LAYOUT_KEY = "bssGlobalLayout";
  const ICON_LIBRARY_KEY = "bamaIconLibrary";

  const SAVED_STYLE_ID = "bama-site-styler-style";
  const PREVIEW_STYLE_ID = "bama-site-styler-preview-style";

  const SAVED_RULE_ATTR = "data-bss-rules";
  const PREVIEW_RULE_ATTR = "data-bss-preview-rules";
  const ROOT_SCOPE_CLASS = "bama-styler-active";

  let observer = null;
  let applyTimer = null;
  let isDead = false;

  const host = location.hostname;

  let previewCssText = "";
  let previewTextRulesText = "";
  let previewDomScript = "";
  let previewScriptEnabled = false;
  let previewScriptUseDollar = true;
  let previewScriptWatchDom = false;

  let savedRuntime = null;
  let previewRuntime = null;

  // Cache the currently applied site/layout data so ordinary page DOM changes
  // can refresh only dynamic BSS features (text rules + replacement icons)
  // without rebuilding the entire saved/preview layer.
  let activeSiteData = null;
  let activeLayout = null;
  let userScriptsWarningShown = false;

  // Universal replacement-icon engine. Icons are stored in extension storage
  // as data URLs and rendered into canvas overlays, so the page never needs
  // to fetch the icon from an outside image host. This avoids site CSP /
  // hotlink restrictions for Bama Site Styler icons.
  let currentIconLibrary = {};
  let iconLibraryLoaded = false;
  let savedIconAssignments = new Map();
  let previewIconAssignments = new Map();
  const iconOverlayStates = new Map();
  const iconBitmapCache = new Map();
  let iconResizeObserver = null;

  /* =========================================================
     DEVTOOLS HOLD HELPER - V2
     ---------------------------------------------------------
     Dynamic tooltips often disappear BEFORE the pointer reaches
     DevTools. V2 remembers visible transient UI continuously,
     queues recently-removed UI, and restores it when the pointer
     leaves the page / the page loses focus.

     No debugger pause is used. Held copies stay until Escape,
     reload, or a newer held transient replaces them.
     ========================================================= */

  const DEVTOOLS_HOLD_ATTR = "data-bss-devtools-held";
  const DEVTOOLS_RECENT_VISIBLE_MS = 2500;
  const DEVTOOLS_PENDING_MS = 1800;
  const DEVTOOLS_HOLD_ARM_MS = 10000;
  const DEVTOOLS_SCAN_THROTTLE_MS = 80;

  const DEVTOOLS_TRANSIENT_SELECTOR = [
    '#mouse-over-popover',
    '[role="tooltip"]',
    '[role="menu"]',
    '[role="listbox"]',
    '[role="dialog"]',
    '[aria-modal="true"]',
    '[data-popper-placement]',
    '[data-radix-popper-content-wrapper]',
    '[data-floating-ui-portal]',
    '[id*="tooltip" i]',
    '[id*="popover" i]',
    '[id*="popper" i]',
    '[id*="mouse-over" i]',
    '[class*="tooltip" i]',
    '[class*="popover" i]',
    '[class*="popper" i]',
    '[class*="dropdown-menu" i]',
    '[class*="dropdown-content" i]',
    '.MuiPopover-root',
    '.MuiPopper-root'
  ].join(',');

  let devtoolsHoldStarted = false;
  let devtoolsHoldArmedUntil = 0;
  let devtoolsLastScanAt = 0;

  const devtoolsRecentVisible = new WeakMap();
  const devtoolsPendingRemoved = new Set();
  const devtoolsHeldClones = new Set();

  function isVisibleForDevToolsHold(el) {
    if (!(el instanceof Element)) return false;
    if (el.closest?.(`[${DEVTOOLS_HOLD_ATTR}]`)) return false;

    try {
      const style = getComputedStyle(el);
      if (style.display === 'none') return false;
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      if (Number(style.opacity || 1) === 0) return false;

      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    } catch {
      return false;
    }
  }

  function markVisibleTransient(el, now = Date.now()) {
    if (!(el instanceof Element)) return;
    if (!isVisibleForDevToolsHold(el)) return;

    try {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      devtoolsRecentVisible.set(el, {
        seenAt: now,
        rect: {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height
        },
        display: style.display && style.display !== 'none' ? style.display : 'block',
        visibility: style.visibility && style.visibility !== 'hidden' ? style.visibility : 'visible',
        opacity: style.opacity && style.opacity !== '0' ? style.opacity : '1'
      });
    } catch {
      devtoolsRecentVisible.set(el, {
        seenAt: now,
        rect: null,
        display: 'block',
        visibility: 'visible',
        opacity: '1'
      });
    }
  }

  function rememberVisibleTransientNodes(force = false) {
    const now = Date.now();
    if (!force && now - devtoolsLastScanAt < DEVTOOLS_SCAN_THROTTLE_MS) return;
    devtoolsLastScanAt = now;

    let nodes = [];
    try {
      nodes = Array.from(document.querySelectorAll(DEVTOOLS_TRANSIENT_SELECTOR));
    } catch {
      return;
    }

    for (const el of nodes) {
      markVisibleTransient(el, now);
    }
  }

  function clearDevToolsHeldClones() {
    for (const clone of Array.from(devtoolsHeldClones)) {
      try {
        clone.remove();
      } catch {
        // ignore
      }
    }
    devtoolsHeldClones.clear();
  }

  function clearExpiredPendingRemoved() {
    const now = Date.now();
    for (const item of Array.from(devtoolsPendingRemoved)) {
      if (now - item.removedAt <= DEVTOOLS_PENDING_MS) continue;
      devtoolsPendingRemoved.delete(item);
    }
  }

  function findRecentTransientInRemovedNode(node) {
    if (!(node instanceof Element)) return null;
    if (node.hasAttribute(DEVTOOLS_HOLD_ATTR)) return null;

    const now = Date.now();

    try {
      if (node.matches(DEVTOOLS_TRANSIENT_SELECTOR)) {
        const info = devtoolsRecentVisible.get(node);
        if (info && now - info.seenAt <= DEVTOOLS_RECENT_VISIBLE_MS) {
          return { transient: node, info };
        }
      }
    } catch {
      // ignore
    }

    try {
      const matches = node.querySelectorAll(DEVTOOLS_TRANSIENT_SELECTOR);
      for (const match of matches) {
        const info = devtoolsRecentVisible.get(match);
        if (info && now - info.seenAt <= DEVTOOLS_RECENT_VISIBLE_MS) {
          return { transient: match, info };
        }
      }
    } catch {
      // ignore
    }

    return null;
  }

  function queueRemovedTransient(record, removedNode) {
    const found = findRecentTransientInRemovedNode(removedNode);
    if (!found) return;

    const parent = record.target;
    if (!(parent instanceof Node)) return;

    devtoolsPendingRemoved.add({
      removedAt: Date.now(),
      sourceNode: removedNode,
      transient: found.transient,
      info: found.info,
      parent,
      nextSibling: record.nextSibling || null
    });

    clearExpiredPendingRemoved();

    // If the page already blurred/left, restore immediately.
    if (Date.now() <= devtoolsHoldArmedUntil) {
      restorePendingTransientUi();
    }
  }

  function makeHeldClone(item) {
    let clone;
    try {
      // Clone the whole removed branch, not just the matched child.
      // This preserves portal/wrapper structure that many UI libraries need.
      clone = item.sourceNode.cloneNode(true);
    } catch {
      return null;
    }

    if (!(clone instanceof Element)) return null;
    clone.setAttribute(DEVTOOLS_HOLD_ATTR, 'true');

    // A held inspection copy must never steal the mouse and cause more UI churn.
    try {
      clone.style.setProperty('pointer-events', 'none', 'important');
    } catch {
      // ignore
    }

    // If the removed branch itself is the transient node, force it visible.
    let heldTransient = null;
    try {
      heldTransient = clone.matches(DEVTOOLS_TRANSIENT_SELECTOR)
        ? clone
        : clone.querySelector(DEVTOOLS_TRANSIENT_SELECTOR);
    } catch {
      heldTransient = null;
    }

    if (heldTransient instanceof Element) {
      try {
        heldTransient.style.setProperty('display', item.info?.display || 'block', 'important');
        heldTransient.style.setProperty('visibility', 'visible', 'important');
        heldTransient.style.setProperty('opacity', item.info?.opacity || '1', 'important');
        heldTransient.style.setProperty('pointer-events', 'none', 'important');
      } catch {
        // ignore
      }
    }

    return clone;
  }

  function restorePendingTransientUi() {
    clearExpiredPendingRemoved();
    if (!devtoolsPendingRemoved.size) return;

    // Keep the newest useful transient only. This avoids a trail of old menus.
    const items = Array.from(devtoolsPendingRemoved)
      .sort((a, b) => b.removedAt - a.removedAt);

    const item = items[0];
    devtoolsPendingRemoved.clear();

    const parent = item.parent;
    if (!(parent instanceof Node) || !parent.isConnected) return;

    const clone = makeHeldClone(item);
    if (!clone) return;

    clearDevToolsHeldClones();

    try {
      const before = item.nextSibling && item.nextSibling.parentNode === parent
        ? item.nextSibling
        : null;
      parent.insertBefore(clone, before);
      devtoolsHeldClones.add(clone);
    } catch {
      // ignore
    }
  }

  function armDevToolsHold() {
    rememberVisibleTransientNodes(true);
    devtoolsHoldArmedUntil = Date.now() + DEVTOOLS_HOLD_ARM_MS;
    restorePendingTransientUi();
  }

  function onDevToolsWindowBlur() {
    armDevToolsHold();
  }

  function onDevToolsMouseLeave(event) {
    if (event.relatedTarget) return;
    armDevToolsHold();
  }

  function onDevToolsMouseOut(event) {
    // Capture the transient UI before the page's own mouseout handler can hide it.
    rememberVisibleTransientNodes(false);
    if (!event.relatedTarget) {
      armDevToolsHold();
    }
  }

  function onDevToolsEscape(event) {
    if (event.key !== 'Escape') return;
    devtoolsPendingRemoved.clear();
    clearDevToolsHeldClones();
  }

  function watchDevToolsTransientMutations(records) {
    const now = Date.now();

    for (const record of records) {
      if (record.type === 'childList') {
        for (const addedNode of record.addedNodes || []) {
          if (!(addedNode instanceof Element)) continue;
          if (addedNode.hasAttribute(DEVTOOLS_HOLD_ATTR)) continue;

          try {
            if (addedNode.matches(DEVTOOLS_TRANSIENT_SELECTOR)) {
              markVisibleTransient(addedNode, now);
            }
            for (const match of addedNode.querySelectorAll(DEVTOOLS_TRANSIENT_SELECTOR)) {
              markVisibleTransient(match, now);
            }
          } catch {
            // ignore
          }
        }

        for (const removedNode of record.removedNodes || []) {
          queueRemovedTransient(record, removedNode);
        }
      }

      if (record.type === 'attributes' && record.target instanceof Element) {
        try {
          if (record.target.matches(DEVTOOLS_TRANSIENT_SELECTOR)) {
            markVisibleTransient(record.target, now);
          }
        } catch {
          // ignore
        }
      }
    }
  }

  let devtoolsTransientObserver = null;

  function startDevToolsHoldHelper() {
    if (devtoolsHoldStarted) return;
    devtoolsHoldStarted = true;

    window.addEventListener('blur', onDevToolsWindowBlur, true);
    document.documentElement?.addEventListener('mouseleave', onDevToolsMouseLeave, true);
    document.addEventListener('mouseout', onDevToolsMouseOut, true);
    document.addEventListener('keydown', onDevToolsEscape, true);

    try {
      devtoolsTransientObserver = new MutationObserver(watchDevToolsTransientMutations);
      // Child-list changes are enough to catch most tooltips/popovers.
      // Do NOT watch class/style attributes across the entire page: video sites
      // mutate those constantly and that can cause severe playback buffering.
      devtoolsTransientObserver.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true
      });
    } catch {
      devtoolsTransientObserver = null;
    }

    rememberVisibleTransientNodes(true);
  }

  function stopDevToolsHoldHelper() {
    if (!devtoolsHoldStarted) return;
    devtoolsHoldStarted = false;

    window.removeEventListener('blur', onDevToolsWindowBlur, true);
    document.documentElement?.removeEventListener('mouseleave', onDevToolsMouseLeave, true);
    document.removeEventListener('mouseout', onDevToolsMouseOut, true);
    document.removeEventListener('keydown', onDevToolsEscape, true);

    if (devtoolsTransientObserver) {
      devtoolsTransientObserver.disconnect();
      devtoolsTransientObserver = null;
    }

    devtoolsPendingRemoved.clear();
    clearDevToolsHeldClones();
  }

  const DEVTOOLS_HOLD_TOGGLE_ATTR = "data-bss-devtools-hold-status";

  function showDevToolsHoldStatus(enabled) {
    try {
      document.querySelector(`[${DEVTOOLS_HOLD_TOGGLE_ATTR}]`)?.remove();

      const badge = document.createElement("div");
      badge.setAttribute(DEVTOOLS_HOLD_TOGGLE_ATTR, "true");
      badge.textContent = enabled
        ? "Bama DevTools Hold: ON"
        : "Bama DevTools Hold: OFF";

      badge.style.setProperty("position", "fixed", "important");
      badge.style.setProperty("right", "18px", "important");
      badge.style.setProperty("bottom", "18px", "important");
      badge.style.setProperty("z-index", "2147483647", "important");
      badge.style.setProperty("padding", "10px 14px", "important");
      badge.style.setProperty("border", "2px solid #e0b880", "important");
      badge.style.setProperty("border-radius", "8px", "important");
      badge.style.setProperty("background", "#151515", "important");
      badge.style.setProperty("color", enabled ? "#7CFC00" : "#ff6666", "important");
      badge.style.setProperty("font", "700 14px/1.2 Arial, sans-serif", "important");
      badge.style.setProperty("box-shadow", "0 4px 16px rgba(0,0,0,.45)", "important");
      badge.style.setProperty("pointer-events", "none", "important");

      (document.body || document.documentElement).appendChild(badge);
      setTimeout(() => badge.remove(), 1800);
    } catch {
      // Status badge is optional.
    }
  }

  function toggleDevToolsHoldHelper() {
    if (devtoolsHoldStarted) {
      stopDevToolsHoldHelper();
      showDevToolsHoldStatus(false);
    } else {
      startDevToolsHoldHelper();
      showDevToolsHoldStatus(true);
    }
  }

  function onDevToolsHoldShortcut(event) {
    // Manual, per-page toggle. OFF again automatically after a reload.
    if (
      event.ctrlKey &&
      event.shiftKey &&
      !event.altKey &&
      (event.code === "KeyH" || String(event.key).toLowerCase() === "h")
    ) {
      event.preventDefault();
      event.stopPropagation();
      toggleDevToolsHoldHelper();
    }
  }

  function isContextDeadError(err) {
    const msg = String(err?.message || err || "").toLowerCase();
    return msg.includes("extension context invalidated");
  }

  function kill(options = {}) {
    if (isDead) return;
    isDead = true;

    const skipUserScriptCleanup = options?.skipUserScriptCleanup === true;

    try {
      const instance = globalThis[BSS_INSTANCE_KEY];
      if (instance) {
        instance.active = false;
        instance.stoppedAt = Date.now();
      }
    } catch {}
    clearTimeout(applyTimer);

    if (observer) {
      observer.disconnect();
      observer = null;
    }

    stopDevToolsHoldHelper();
    document.removeEventListener("keydown", onDevToolsHoldShortcut, true);

    cleanupRuntime(savedRuntime);
    cleanupRuntime(previewRuntime);
    savedRuntime = null;
    previewRuntime = null;

    if (!skipUserScriptCleanup) {
      try { stopUserScript("saved"); } catch {}
      try { stopUserScript("preview"); } catch {}
    }

    clearAllBamaIconOverlays();
    try { iconResizeObserver?.disconnect(); } catch {}
    iconResizeObserver = null;
    resetIconBitmapCache();
  }

  function contextAlive() {
    try {
      return !!chrome?.runtime?.id;
    } catch {
      return false;
    }
  }

  function ensureStyleTag(id) {
    let styleEl = document.getElementById(id);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = id;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    return styleEl;
  }

  function ensureIconHelperStyle() {
    const id = "bama-site-styler-icon-helper-style";
    let styleEl = document.getElementById(id);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = id;
      styleEl.textContent = `
        [data-bss-icon-host][data-bss-icon-needs-position] {
          position: relative;
        }
        [data-bss-icon-overlay],
        [data-bss-icon-svg-overlay] {
          box-sizing: border-box !important;
        }
        [data-bss-icon-svg-overlay] > svg {
          display: block !important;
          width: 100% !important;
          height: 100% !important;
          max-width: 100% !important;
          max-height: 100% !important;
        }
      `;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    return styleEl;
  }

  function setStyleCss(id, css) {
    const styleEl = ensureStyleTag(id);
    const nextCss = css || "";
    if (styleEl.textContent !== nextCss) {
      styleEl.textContent = nextCss;
    }
  }

  function clearStyleCss(id) {
    const styleEl = document.getElementById(id);
    if (styleEl) {
      styleEl.textContent = "";
    }
  }

  function cssEscapeSafe(value) {
    if (window.CSS?.escape) return window.CSS.escape(value);
    return String(value).replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  function parseTextRules(raw, classPrefix = "bss-rule-") {
    if (!raw || !raw.trim()) return [];

    const lines = raw
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean)
      .filter(line => !line.startsWith("//") && !line.startsWith("/*") && !line.startsWith("#"));

    const rules = [];

    for (const line of lines) {
      const parts = line.split("|").map(part => part.trim());
      if (parts.length < 3) continue;

      const [selector, regexSource, declarations] = parts;
      if (!selector || !regexSource || !declarations) continue;

      try {
        rules.push({
          selector,
          regex: new RegExp(regexSource),
          declarations,
          className: `${classPrefix}${cssEscapeSafe(selector + "_" + regexSource)}`,
          id: `${selector}|${regexSource}`
        });
      } catch {
        // ignore
      }
    }

    return rules;
  }

  function clearManagedClasses(attrName, classPrefix) {
    const nodes = document.querySelectorAll(`[${attrName}]`);
    for (const node of nodes) {
      for (const cls of Array.from(node.classList)) {
        if (cls.startsWith(classPrefix)) {
          node.classList.remove(cls);
        }
      }
      node.removeAttribute(attrName);
    }
  }

  function normalizeLayoutSections(globalLayout) {
    if (globalLayout && Array.isArray(globalLayout.sections)) {
      return globalLayout.sections
        .map(section => ({
          id: String(section?.id || "").trim(),
          label: String(section?.label || "").trim(),
          type: section?.type === "custom" ? "custom" : "builtin"
        }))
        .filter(section => section.id);
    }

    return [
      { id: "backgrounds", label: "Background Settings", type: "builtin" },
      { id: "fonts", label: "Font Settings", type: "builtin" },
      { id: "fontColors", label: "Font Color Settings", type: "builtin" },
      { id: "sizes", label: "Sizes / Spacing", type: "builtin" },
      { id: "images", label: "Image Settings", type: "builtin" },
      { id: "icons", label: "New Icons", type: "builtin" },
      { id: "cssMisc", label: "Misc CSS", type: "builtin" }
    ];
  }

  function normalizeSiteCssBySection(siteData) {
    const cssBySection = {};

    if (siteData?.cssBySection && typeof siteData.cssBySection === "object") {
      for (const [key, value] of Object.entries(siteData.cssBySection)) {
        cssBySection[key] = value || "";
      }
      return cssBySection;
    }

    if (Array.isArray(siteData?.sections)) {
      for (const section of siteData.sections) {
        if (section?.id) {
          cssBySection[String(section.id)] = section.css || "";
        }
      }
      return cssBySection;
    }

    cssBySection.backgrounds = siteData?.backgrounds || "";
    cssBySection.fonts = siteData?.fonts || "";
    cssBySection.fontColors = siteData?.fontColors || "";
    cssBySection.sizes = siteData?.sizes || "";
    cssBySection.images = siteData?.images || "";
    cssBySection.icons = siteData?.icons || "";
    cssBySection.cssMisc = siteData?.cssMisc || "";
    return cssBySection;
  }


  function scopeCss(css) {
    if (!css || !String(css).trim()) return "";

    const source = String(css);
    const out = [];
    let i = 0;
    const len = source.length;

    function skipWhitespace() {
      while (i < len && /\s/.test(source[i])) i += 1;
    }

    while (i < len) {
      skipWhitespace();
      if (i >= len) break;

      if (source[i] === "/" && source[i + 1] === "*") {
        const commentStart = i;
        i += 2;
        while (i < len && !(source[i - 1] === "*" && source[i] === "/")) {
          i += 1;
        }
        i += 1;
        out.push(source.slice(commentStart, Math.min(i, len)));
        continue;
      }

      const selectorStart = i;
      while (i < len && source[i] !== "{") i += 1;
      if (i >= len) {
        out.push(source.slice(selectorStart));
        break;
      }

      const selector = source.slice(selectorStart, i).trim();
      i += 1;
      const bodyStart = i;

      let depth = 1;
      while (i < len && depth > 0) {
        if (source[i] === "/" && source[i + 1] === "*") {
          i += 2;
          while (i < len && !(source[i - 1] === "*" && source[i] === "/")) {
            i += 1;
          }
          i += 1;
          continue;
        }

        if (source[i] === "{") depth += 1;
        else if (source[i] === "}") depth -= 1;
        i += 1;
      }

      const body = source.slice(bodyStart, i - 1);

      if (!selector) continue;

      if (selector.startsWith("@")) {
        if (/^@keyframes/i.test(selector) || /^@font-face/i.test(selector) || /^@property/i.test(selector)) {
          out.push(`${selector} {${body}}`);
        } else {
          out.push(`${selector} {${scopeCss(body)}}`);
        }
        continue;
      }

      const scopedSelector = selector
        .split(",")
        .map(s => s.trim())
        .filter(Boolean)
        .map(s => {
          if (s.startsWith(`html.${ROOT_SCOPE_CLASS}`)) return s;
          if (s === "html") return `html.${ROOT_SCOPE_CLASS}`;
          return `html.${ROOT_SCOPE_CLASS} ${s}`;
        })
        .join(", ");

      if (scopedSelector) {
        out.push(`${scopedSelector} {${body}}`);
      }
    }

    return out.join("\n");
  }

  /* =========================================================
     BAMA REPLACEMENT ICON ENGINE
     ---------------------------------------------------------
     Use this valid CSS custom property inside any normal rule:

       --bama-icon: "star-off";

     Optional helpers:
       --bama-icon-fit: contain | cover | stretch;
       --bama-icon-padding: 2px;
       --bama-icon-opacity: 1;
       --bama-icon-z: 10;

     The CSS itself remains valid. We read the selector + icon name, then
     render the stored image into a canvas overlay. The page does not load
     an external image URL, which makes the replacement far more resistant
     to Content-Security-Policy and image-hotlink blocking.
     ========================================================= */

  function getRawSiteCss(layout, siteData) {
    const parts = [];
    const sections = normalizeLayoutSections(layout);
    const cssBySection = normalizeSiteCssBySection(siteData || {});

    for (const section of sections) {
      const css = cssBySection[section.id] || "";
      if (String(css).trim()) parts.push(String(css));
    }

    return parts.join("\n\n");
  }

  function readBamaIconDeclaration(body, propName) {
    const escaped = String(propName).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = String(body || "").match(new RegExp(`${escaped}\\s*:\\s*([^;}]*)`, "i"));
    if (!match) return "";
    return String(match[1] || "")
      .replace(/\s*!important\s*$/i, "")
      .trim();
  }

  function unquoteCssValue(value) {
    let out = String(value || "").trim();
    if (
      out.length >= 2 &&
      ((out.startsWith('"') && out.endsWith('"')) ||
        (out.startsWith("'") && out.endsWith("'")))
    ) {
      out = out.slice(1, -1);
    }
    return out.trim();
  }

  function parseBamaIconNumber(value, fallback, { min = -Infinity, max = Infinity } = {}) {
    const n = Number.parseFloat(String(value || "").replace(/px$/i, "").trim());
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function extractBamaIconRules(cssText) {
    const source = String(cssText || "");
    if (!source.includes("--bama-icon")) return [];

    const rules = [];
    let i = 0;
    const len = source.length;

    function skipWhitespaceAndComments() {
      while (i < len) {
        if (/\s/.test(source[i])) {
          i += 1;
          continue;
        }
        if (source[i] === "/" && source[i + 1] === "*") {
          i += 2;
          while (i < len && !(source[i - 1] === "*" && source[i] === "/")) i += 1;
          if (i < len) i += 1;
          continue;
        }
        break;
      }
    }

    while (i < len) {
      skipWhitespaceAndComments();
      if (i >= len) break;

      const selectorStart = i;
      let quote = "";
      let parenDepth = 0;

      while (i < len) {
        const ch = source[i];

        if (quote) {
          if (ch === "\\") {
            i += 2;
            continue;
          }
          if (ch === quote) quote = "";
          i += 1;
          continue;
        }

        if (ch === '"' || ch === "'") {
          quote = ch;
          i += 1;
          continue;
        }

        if (ch === "(") parenDepth += 1;
        else if (ch === ")" && parenDepth > 0) parenDepth -= 1;
        else if (ch === "{" && parenDepth === 0) break;

        i += 1;
      }

      if (i >= len) break;

      const selector = source.slice(selectorStart, i).trim();
      i += 1;
      const bodyStart = i;
      let depth = 1;
      quote = "";

      while (i < len && depth > 0) {
        const ch = source[i];

        if (quote) {
          if (ch === "\\") {
            i += 2;
            continue;
          }
          if (ch === quote) quote = "";
          i += 1;
          continue;
        }

        if (ch === '"' || ch === "'") {
          quote = ch;
          i += 1;
          continue;
        }

        if (ch === "/" && source[i + 1] === "*") {
          i += 2;
          while (i < len && !(source[i - 1] === "*" && source[i] === "/")) i += 1;
          if (i < len) i += 1;
          continue;
        }

        if (ch === "{") depth += 1;
        else if (ch === "}") depth -= 1;
        i += 1;
      }

      const body = source.slice(bodyStart, Math.max(bodyStart, i - 1));
      if (!selector || selector.startsWith("@")) continue;

      const rawName = unquoteCssValue(readBamaIconDeclaration(body, "--bama-icon"));
      if (!rawName || /^(none|off|false)$/i.test(rawName)) continue;

      const fitRaw = unquoteCssValue(readBamaIconDeclaration(body, "--bama-icon-fit")).toLowerCase();
      const fit = ["contain", "cover", "stretch"].includes(fitRaw) ? fitRaw : "contain";
      const padding = parseBamaIconNumber(
        readBamaIconDeclaration(body, "--bama-icon-padding"),
        0,
        { min: 0, max: 200 }
      );
      const opacity = parseBamaIconNumber(
        readBamaIconDeclaration(body, "--bama-icon-opacity"),
        1,
        { min: 0, max: 1 }
      );
      const zIndex = Math.round(
        parseBamaIconNumber(readBamaIconDeclaration(body, "--bama-icon-z"), 10, {
          min: -2147483648,
          max: 2147483647
        })
      );

      rules.push({
        selector,
        iconName: rawName,
        fit,
        padding,
        opacity,
        zIndex
      });
    }

    return rules;
  }

  function normalizeIconLibrary(rawLibrary) {
    if (!rawLibrary) return {};

    if (Array.isArray(rawLibrary)) {
      const out = {};
      for (const item of rawLibrary) {
        const name = String(item?.name || item?.id || "").trim();
        if (name) out[name] = item;
      }
      return out;
    }

    return typeof rawLibrary === "object" ? rawLibrary : {};
  }

  function resolveIconEntry(iconName) {
    const library = normalizeIconLibrary(currentIconLibrary);
    const wanted = String(iconName || "").trim();
    if (!wanted) return null;

    let entry = library[wanted];
    if (entry == null) {
      const lower = wanted.toLowerCase();
      const key = Object.keys(library).find(name => name.toLowerCase() === lower);
      if (key) entry = library[key];
    }

    if (typeof entry === "string") {
      return entry.startsWith("data:") ? { name: wanted, dataUrl: entry } : null;
    }

    const dataUrl = String(entry?.dataUrl || entry?.data || entry?.src || "").trim();
    if (!dataUrl.startsWith("data:")) return null;

    return {
      ...entry,
      name: String(entry?.name || wanted),
      dataUrl
    };
  }

  function canContainIconCanvas(node) {
    if (!(node instanceof Element)) return false;
    if (node instanceof SVGElement) return false;
    const tag = String(node.tagName || "").toUpperCase();
    return !new Set([
      "AREA", "BASE", "BR", "COL", "EMBED", "HR", "IMG", "INPUT", "LINK",
      "META", "PARAM", "SOURCE", "TRACK", "WBR"
    ]).has(tag);
  }

  function getIconHost(node) {
    if (!(node instanceof Element)) return null;
    if (canContainIconCanvas(node)) return node;
    return node.parentElement || null;
  }

  function collectBamaIconAssignments(cssText) {
    const assignments = new Map();
    const rules = extractBamaIconRules(cssText);

    for (const rule of rules) {
      let nodes = [];
      try {
        nodes = Array.from(document.querySelectorAll(rule.selector));
      } catch {
        continue;
      }

      for (const node of nodes) {
        const hostEl = getIconHost(node);
        if (!hostEl) continue;
        assignments.set(hostEl, { ...rule, target: node, host: hostEl });
      }
    }

    return assignments;
  }

  // Prefer the browser's parsed CSSOM for icon rules. This is more reliable
  // than re-parsing a large user stylesheet ourselves and automatically handles
  // :has(), comma selectors, @media/@supports nesting, comments, and other
  // modern CSS that Bama Site Styler already applies successfully.
  function collectBamaIconAssignmentsFromStyleTag(styleId) {
    const assignments = new Map();
    const styleEl = document.getElementById(styleId);
    const sheet = styleEl?.sheet;
    if (!sheet) return assignments;

    function addStyleRule(rule) {
      const selector = String(rule?.selectorText || '').trim();
      const style = rule?.style;
      if (!selector || !style) return;

      const rawName = unquoteCssValue(style.getPropertyValue('--bama-icon'));
      if (!rawName || /^(none|off|false)$/i.test(rawName)) return;

      const fitRaw = unquoteCssValue(style.getPropertyValue('--bama-icon-fit')).toLowerCase();
      const assignment = {
        selector,
        iconName: rawName,
        fit: ['contain', 'cover', 'stretch'].includes(fitRaw) ? fitRaw : 'contain',
        padding: parseBamaIconNumber(style.getPropertyValue('--bama-icon-padding'), 0, { min: 0, max: 200 }),
        opacity: parseBamaIconNumber(style.getPropertyValue('--bama-icon-opacity'), 1, { min: 0, max: 1 }),
        zIndex: Math.round(parseBamaIconNumber(style.getPropertyValue('--bama-icon-z'), 10, {
          min: -2147483648,
          max: 2147483647
        }))
      };

      let nodes = [];
      try {
        nodes = Array.from(document.querySelectorAll(selector));
      } catch {
        return;
      }

      for (const node of nodes) {
        const hostEl = getIconHost(node);
        if (!hostEl) continue;
        assignments.set(hostEl, { ...assignment, target: node, host: hostEl });
      }
    }

    function walkRules(ruleList) {
      if (!ruleList) return;
      for (const rule of Array.from(ruleList)) {
        if (rule?.selectorText && rule?.style) addStyleRule(rule);
        try {
          if (rule?.cssRules?.length) walkRules(rule.cssRules);
        } catch {}
      }
    }

    try {
      walkRules(sheet.cssRules);
    } catch {}

    return assignments;
  }

  function mergeBamaIconAssignments(primary, fallback) {
    const merged = new Map(fallback || []);
    for (const [hostEl, assignment] of primary || []) {
      merged.set(hostEl, assignment);
    }
    return merged;
  }

  function resetIconBitmapCache() {
    for (const promise of iconBitmapCache.values()) {
      Promise.resolve(promise)
        .then(bitmap => {
          try { bitmap?.close?.(); } catch {}
        })
        .catch(() => {});
    }
    iconBitmapCache.clear();
  }

  function dataUrlToBlob(dataUrl) {
    const source = String(dataUrl || "");
    const comma = source.indexOf(",");
    if (comma < 0 || !source.startsWith("data:")) throw new Error("Invalid icon data URL");

    const meta = source.slice(5, comma);
    const payload = source.slice(comma + 1);
    const isBase64 = /;base64(?:;|$)/i.test(meta);
    const mimeType = (meta.split(";")[0] || "application/octet-stream").trim();

    if (isBase64) {
      const binary = atob(payload.replace(/\s+/g, ""));
      const bytes = new Uint8Array(binary.length);
      for (let j = 0; j < binary.length; j += 1) bytes[j] = binary.charCodeAt(j);
      return new Blob([bytes], { type: mimeType });
    }

    return new Blob([decodeURIComponent(payload)], { type: mimeType });
  }

  function svgTextFromDataUrl(dataUrl) {
    const source = String(dataUrl || "");
    const comma = source.indexOf(",");
    if (comma < 0 || !/^data:image\/svg\+xml/i.test(source)) return "";

    const meta = source.slice(5, comma);
    const payload = source.slice(comma + 1);
    if (/;base64(?:;|$)/i.test(meta)) {
      try {
        const binary = atob(payload.replace(/\s+/g, ""));
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        return new TextDecoder("utf-8").decode(bytes);
      } catch {
        return "";
      }
    }

    try { return decodeURIComponent(payload); }
    catch { return payload; }
  }

  function buildInlineSvg(dataUrl, fit = "contain") {
    const svgText = svgTextFromDataUrl(dataUrl);
    if (!svgText) return null;

    try {
      const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
      if (doc.querySelector("parsererror")) return null;
      const sourceSvg = doc.documentElement;
      if (!sourceSvg || String(sourceSvg.localName).toLowerCase() !== "svg") return null;

      const svg = document.importNode(sourceSvg, true);
      svg.removeAttribute("width");
      svg.removeAttribute("height");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      svg.setAttribute(
        "preserveAspectRatio",
        fit === "stretch" ? "none" : fit === "cover" ? "xMidYMid slice" : "xMidYMid meet"
      );
      return svg;
    } catch {
      return null;
    }
  }

  async function imageBitmapFromDataUrl(dataUrl) {
    const key = String(dataUrl || "");
    if (!key) throw new Error("Missing icon data");
    if (iconBitmapCache.has(key)) return iconBitmapCache.get(key);

    const promise = (async () => {
      const blob = dataUrlToBlob(key);
      try {
        return await createImageBitmap(blob);
      } catch (firstError) {
        const blobUrl = URL.createObjectURL(blob);
        try {
          const image = new Image();
          image.decoding = "async";
          image.src = blobUrl;
          if (typeof image.decode === "function") await image.decode();
          else {
            await new Promise((resolve, reject) => {
              image.onload = resolve;
              image.onerror = reject;
            });
          }
          return await createImageBitmap(image);
        } finally {
          URL.revokeObjectURL(blobUrl);
        }
      }
    })();

    iconBitmapCache.set(key, promise);
    promise.catch(() => {
      if (iconBitmapCache.get(key) === promise) iconBitmapCache.delete(key);
    });
    return promise;
  }

  function ensureIconResizeObserver() {
    if (iconResizeObserver || typeof ResizeObserver !== "function") return;

    iconResizeObserver = new ResizeObserver(entries => {
      for (const entry of entries) {
        const state = iconOverlayStates.get(entry.target);
        if (state) void drawBamaIconState(state);
      }
    });
  }

  function removeBamaIconOverlay(hostEl) {
    const state = iconOverlayStates.get(hostEl);
    if (!state) return;

    try { iconResizeObserver?.unobserve(hostEl); } catch {}
    try { state.canvas?.remove(); } catch {}
    try { state.svgOverlay?.remove(); } catch {}

    hostEl.removeAttribute("data-bss-icon-host");
    hostEl.removeAttribute("data-bss-icon-needs-position");
    iconOverlayStates.delete(hostEl);
  }

  function ensureBamaIconOverlay(hostEl) {
    let state = iconOverlayStates.get(hostEl);
    if (state?.canvas?.isConnected) return state;

    if (state) removeBamaIconOverlay(hostEl);

    const canvas = document.createElement("canvas");
    canvas.setAttribute("data-bss-icon-overlay", "");
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      display: "block",
      pointerEvents: "none",
      margin: "0",
      padding: "0",
      border: "0",
      background: "transparent"
    });

    const svgOverlay = document.createElement("span");
    svgOverlay.setAttribute("data-bss-icon-svg-overlay", "");
    svgOverlay.setAttribute("aria-hidden", "true");
    Object.assign(svgOverlay.style, {
      position: "absolute",
      inset: "0",
      width: "100%",
      height: "100%",
      display: "none",
      pointerEvents: "none",
      margin: "0",
      padding: "0",
      border: "0",
      background: "transparent"
    });

    hostEl.setAttribute("data-bss-icon-host", "");
    try {
      if (getComputedStyle(hostEl).position === "static") {
        hostEl.setAttribute("data-bss-icon-needs-position", "");
      }
    } catch {}

    try {
      hostEl.appendChild(canvas);
      hostEl.appendChild(svgOverlay);
    } catch {
      return null;
    }

    state = {
      host: hostEl,
      canvas,
      svgOverlay,
      assignment: null,
      iconEntry: null,
      drawToken: 0
    };

    iconOverlayStates.set(hostEl, state);
    ensureIconResizeObserver();
    try { iconResizeObserver?.observe(hostEl); } catch {}
    return state;
  }

  async function drawBamaIconState(state) {
    if (!state?.host?.isConnected || !state?.canvas?.isConnected) return;
    const assignment = state.assignment;
    const iconEntry = state.iconEntry;
    if (!assignment || !iconEntry?.dataUrl) return;

    const token = ++state.drawToken;
    const canvas = state.canvas;
    const svgOverlay = state.svgOverlay;
    const hostEl = state.host;

    const dataUrl = String(iconEntry.dataUrl || "");
    const isSvg = /^data:image\/svg\+xml/i.test(dataUrl);

    if (isSvg && svgOverlay) {
      // Use the SVG data URL as a CSS background instead of inserting an <svg>.
      // This is important because site CSS often hides the site's original SVG
      // (for example `.some-icon svg { opacity: 0 }`). An inline replacement SVG
      // would match that same selector and disappear too.
      const padding = Math.max(0, Number(assignment.padding) || 0);

      canvas.style.display = "none";
      svgOverlay.style.display = "block";
      svgOverlay.style.zIndex = String(assignment.zIndex ?? 10);
      svgOverlay.style.opacity = String(assignment.opacity ?? 1);
      svgOverlay.style.inset = `${padding}px`;
      svgOverlay.style.width = "auto";
      svgOverlay.style.height = "auto";
      svgOverlay.style.padding = "0";
      svgOverlay.style.backgroundImage = `url("${dataUrl.replace(/"/g, '%22')}")`;
      svgOverlay.style.backgroundRepeat = "no-repeat";
      svgOverlay.style.backgroundPosition = "center";
      svgOverlay.style.backgroundSize = assignment.fit === "stretch"
        ? "100% 100%"
        : assignment.fit === "cover" ? "cover" : "contain";
      svgOverlay.replaceChildren();
      return;
    }

    if (svgOverlay) {
      svgOverlay.style.display = "none";
      svgOverlay.style.backgroundImage = "none";
      svgOverlay.style.inset = "0";
      svgOverlay.replaceChildren();
    }
    canvas.style.display = "block";

    let width = Math.max(1, Math.round(hostEl.clientWidth || hostEl.getBoundingClientRect().width || 1));
    let height = Math.max(1, Math.round(hostEl.clientHeight || hostEl.getBoundingClientRect().height || 1));
    const dpr = Math.max(1, Math.min(4, Number(window.devicePixelRatio) || 1));
    const pixelWidth = Math.max(1, Math.round(width * dpr));
    const pixelHeight = Math.max(1, Math.round(height * dpr));

    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    canvas.style.zIndex = String(assignment.zIndex ?? 10);
    canvas.style.opacity = String(assignment.opacity ?? 1);

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;
    ctx.clearRect(0, 0, pixelWidth, pixelHeight);

    let bitmap;
    try {
      bitmap = await imageBitmapFromDataUrl(iconEntry.dataUrl);
    } catch (err) {
      if (token === state.drawToken) {
        console.warn(`[Bama Site Styler] Could not render icon "${assignment.iconName}".`, err);
      }
      return;
    }

    if (token !== state.drawToken || !state.canvas?.isConnected) return;

    const padding = Math.max(0, Number(assignment.padding) || 0) * dpr;
    const availW = Math.max(1, pixelWidth - padding * 2);
    const availH = Math.max(1, pixelHeight - padding * 2);
    const sourceW = Math.max(1, Number(bitmap.width) || 1);
    const sourceH = Math.max(1, Number(bitmap.height) || 1);

    let drawW = availW;
    let drawH = availH;

    if (assignment.fit !== "stretch") {
      const scale = assignment.fit === "cover"
        ? Math.max(availW / sourceW, availH / sourceH)
        : Math.min(availW / sourceW, availH / sourceH);
      drawW = sourceW * scale;
      drawH = sourceH * scale;
    }

    const x = (pixelWidth - drawW) / 2;
    const y = (pixelHeight - drawH) / 2;
    ctx.clearRect(0, 0, pixelWidth, pixelHeight);
    ctx.drawImage(bitmap, x, y, drawW, drawH);
  }

  function renderBamaIconOverlays() {
    const desired = new Map(savedIconAssignments);
    for (const [hostEl, assignment] of previewIconAssignments) {
      desired.set(hostEl, assignment);
    }

    for (const [hostEl] of Array.from(iconOverlayStates.entries())) {
      if (!hostEl.isConnected || !desired.has(hostEl)) {
        removeBamaIconOverlay(hostEl);
      }
    }

    for (const [hostEl, assignment] of desired) {
      if (!hostEl?.isConnected) continue;
      const iconEntry = resolveIconEntry(assignment.iconName);
      if (!iconEntry) {
        removeBamaIconOverlay(hostEl);
        try { hostEl.setAttribute("data-bss-icon-missing", String(assignment.iconName || "")); } catch {}
        continue;
      }

      try { hostEl.removeAttribute("data-bss-icon-missing"); } catch {}
      const state = ensureBamaIconOverlay(hostEl);
      if (!state) continue;

      const previousName = state.assignment?.iconName || "";
      const previousData = state.iconEntry?.dataUrl || "";
      const previousOptions = state.assignment
        ? `${state.assignment.fit}|${state.assignment.padding}|${state.assignment.opacity}|${state.assignment.zIndex}`
        : "";
      const nextOptions = `${assignment.fit}|${assignment.padding}|${assignment.opacity}|${assignment.zIndex}`;

      state.assignment = assignment;
      state.iconEntry = iconEntry;

      if (
        previousName !== assignment.iconName ||
        previousData !== iconEntry.dataUrl ||
        previousOptions !== nextOptions ||
        !state.canvas.width ||
        !state.canvas.height
      ) {
        void drawBamaIconState(state);
      }
    }
  }

  function applySavedBamaIcons(layout, siteData) {
    const enabled = !!siteData && siteData.enabled !== false;
    if (!enabled) {
      savedIconAssignments = new Map();
      renderBamaIconOverlays();
      return;
    }

    // CSSOM is authoritative because it is exactly what Chrome parsed/applied.
    // Keep the original raw-CSS parser as a fallback for unusual environments.
    const cssomAssignments = collectBamaIconAssignmentsFromStyleTag(SAVED_STYLE_ID);
    const rawAssignments = collectBamaIconAssignments(getRawSiteCss(layout, siteData));
    savedIconAssignments = mergeBamaIconAssignments(cssomAssignments, rawAssignments);
    renderBamaIconOverlays();
  }

  function applyPreviewBamaIcons() {
    const cssomAssignments = collectBamaIconAssignmentsFromStyleTag(PREVIEW_STYLE_ID);
    const rawAssignments = collectBamaIconAssignments(previewCssText || "");
    previewIconAssignments = mergeBamaIconAssignments(cssomAssignments, rawAssignments);
    renderBamaIconOverlays();
  }

  function clearAllBamaIconOverlays() {
    savedIconAssignments = new Map();
    previewIconAssignments = new Map();
    for (const hostEl of Array.from(iconOverlayStates.keys())) {
      removeBamaIconOverlay(hostEl);
    }
  }

  function buildSavedCss(layout, siteData, rules) {
    const parts = [];
    const sections = normalizeLayoutSections(layout);
    const cssBySection = normalizeSiteCssBySection(siteData || {});

    for (const section of sections) {
      const css = cssBySection[section.id] || "";
      if (css.trim()) {
        parts.push(`/* ${section.label || section.id} */\n${scopeCss(css)}`);
      }
    }

    if (rules.length) {
      parts.push(
        "/* Text Match Rule Classes */\n" +
          rules.map(rule => `html.${ROOT_SCOPE_CLASS} .${rule.className} { ${rule.declarations} }`).join("\n")
      );
    }

    return parts.join("\n\n");
  }

  function buildPreviewCss(cssText, rules) {
    const parts = [];

    if (cssText && cssText.trim()) {
      parts.push(`/* Live Preview CSS */\n${scopeCss(cssText)}`);
    }

    if (rules.length) {
      parts.push(
        "/* Live Preview Text Match Rule Classes */\n" +
          rules.map(rule => `html.${ROOT_SCOPE_CLASS} .${rule.className} { ${rule.declarations} }`).join("\n")
      );
    }

    return parts.join("\n\n");
  }

  function applyTextRules(rules, attrName) {
    for (const rule of rules) {
      let nodes = [];
      try {
        nodes = document.querySelectorAll(rule.selector);
      } catch {
        continue;
      }

      for (const node of nodes) {
        const text = (node.textContent || "").trim();
        const match = rule.regex.test(text);

        if (match) {
          node.classList.add(rule.className);
          const existing = (node.getAttribute(attrName) || "").split("||").filter(Boolean);
          if (!existing.includes(rule.id)) existing.push(rule.id);
          node.setAttribute(attrName, existing.join("||"));
        } else {
          node.classList.remove(rule.className);
          const existing = (node.getAttribute(attrName) || "")
            .split("||")
            .filter(Boolean)
            .filter(id => id !== rule.id);

          if (existing.length) node.setAttribute(attrName, existing.join("||"));
          else node.removeAttribute(attrName);
        }
      }
    }
  }

  function normalizeLinkedMatchLines(siteData) {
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

  function normalizeHostForMatch(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/^www\./, "")
      .replace(/\.+$/, "");
  }

  function getLinkedMatchScore(ruleText) {
    let rule = String(ruleText || "")
      .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "")
      .trim();
    if (!rule) return -1;

    const pageUrl = new URL(location.href);
    const pageHost = normalizeHostForMatch(pageUrl.hostname);
    const pagePath = `${pageUrl.pathname || "/"}${pageUrl.search || ""}`;

    // Allow comments in the Shared Style URLs / Hostnames box.
    if (rule.startsWith("#") || rule.startsWith("//")) return -1;

    // Wildcard host, such as *.example.com or *.example.com/products
    if (rule.startsWith("*.")) {
      const withoutWildcard = rule.slice(2);
      const slash = withoutWildcard.indexOf("/");
      const rawHost = slash === -1 ? withoutWildcard : withoutWildcard.slice(0, slash);
      const wantedPath = slash === -1 ? "" : withoutWildcard.slice(slash);
      const wantedHost = normalizeHostForMatch(rawHost);

      if (!wantedHost) return -1;
      const hostMatches = pageHost === wantedHost || pageHost.endsWith(`.${wantedHost}`);
      if (!hostMatches) return -1;
      if (wantedPath && !pagePath.startsWith(wantedPath)) return -1;

      return wantedPath ? 7000 + wantedPath.length : 3000 + wantedHost.length;
    }

    // A plain hostname/path is easier to type, so temporarily give it a
    // scheme and parse it as a URL. Full http:// and https:// URLs also work.
    let parsed = null;
    try {
      parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(rule) ? rule : `https://${rule}`);
    } catch {
      return -1;
    }

    const wantedHost = normalizeHostForMatch(parsed.hostname);
    if (!wantedHost || pageHost !== wantedHost) return -1;

    let wantedPath = parsed.pathname || "/";
    const hasExplicitPath = wantedPath !== "/" || !!parsed.search;

    if (hasExplicitPath) {
      const wanted = `${wantedPath}${parsed.search || ""}`;
      if (!pagePath.startsWith(wanted)) return -1;
      return 10000 + wanted.length;
    }

    return 5000 + wantedHost.length;
  }

  function findSiteDataForCurrentPage(allSites) {
    if (!allSites || typeof allSites !== "object") return null;

    // Explicit linked-site rules are authoritative. If a site is listed under
    // another site's Shared Style URLs / Hostnames, it inherits that source
    // site's styling even when the linked hostname already has its own saved
    // BSS record. Removing the link immediately restores the hostname's own
    // saved style.
    let bestSiteData = null;
    let bestScore = -1;

    for (const siteData of Object.values(allSites)) {
      if (!siteData || typeof siteData !== "object") continue;

      for (const rule of normalizeLinkedMatchLines(siteData)) {
        const score = getLinkedMatchScore(rule);
        if (score > bestScore) {
          bestScore = score;
          bestSiteData = siteData;
        }
      }
    }

    if (bestSiteData) return bestSiteData;

    // No explicit linked rule matched, so use the hostname's own saved style.
    return allSites[host] || null;
  }

  async function getAllData() {
    if (isDead) return null;
    if (!contextAlive()) {
      kill();
      return null;
    }

    try {
      const keys = [SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY];
      if (!iconLibraryLoaded) keys.push(ICON_LIBRARY_KEY);

      const result = await chrome.storage.local.get(keys);
      const allSites = result[SITE_STORAGE_KEY] || {};
      const siteData = findSiteDataForCurrentPage(allSites);
      const layout = result[GLOBAL_LAYOUT_KEY] || null;

      if (!iconLibraryLoaded && Object.prototype.hasOwnProperty.call(result, ICON_LIBRARY_KEY)) {
        currentIconLibrary = normalizeIconLibrary(result[ICON_LIBRARY_KEY] || {});
        iconLibraryLoaded = true;
      } else if (!iconLibraryLoaded) {
        currentIconLibrary = {};
        iconLibraryLoaded = true;
      }

      return { siteData, layout };
    } catch (err) {
      if (isContextDeadError(err)) {
        kill();
        return null;
      }
      return null;
    }
  }

  function cleanupRuntime(runtime) {
    if (!runtime) return;
    try {
      runtime.observer?.disconnect();
    } catch {}
    for (const fn of runtime.cleanups || []) {
      try { fn(); } catch {}
    }
  }

  function makeRuntime(label) {
    return {
      label,
      cleanups: [],
      observer: null
    };
  }

  function toElements(input, context = document) {
    if (input == null) return [];
    if (typeof input === "string") {
      try {
        return Array.from((context || document).querySelectorAll(input));
      } catch {
        return [];
      }
    }
    if (input instanceof Element || input === window || input === document) return [input];
    if (Array.isArray(input)) return input.flatMap(item => toElements(item, context));
    if (typeof input.length === "number") return Array.from(input).flatMap(item => toElements(item, context));
    return [];
  }

  function setStyleValue(el, prop, value, priority) {
    if (!(el instanceof Element) || !prop) return;
    const raw = String(value ?? "");
    const hasImportant = /\s*!important\s*$/i.test(raw);
    const finalValue = raw.replace(/\s*!important\s*$/i, "").trim();
    const finalPriority = priority || (hasImportant ? "important" : "");
    el.style.setProperty(prop, finalValue, finalPriority);
  }

  function makeCollection(elements) {
    const api = {
      elements,
      length: elements.length,
      each(fn) {
        elements.forEach((el, index) => fn.call(el, index, el));
        return api;
      },
      css(name, value, priority) {
        if (typeof name === "object" && name) {
          Object.entries(name).forEach(([k, v]) => {
            elements.forEach(el => setStyleValue(el, k, v, priority));
          });
          return api;
        }
        if (value === undefined) {
          const el = elements[0];
          return el instanceof Element ? getComputedStyle(el).getPropertyValue(name) : "";
        }
        elements.forEach(el => setStyleValue(el, name, value, priority));
        return api;
      },
      attr(name, value) {
        if (value === undefined) return elements[0]?.getAttribute?.(name) ?? null;
        elements.forEach(el => el instanceof Element && el.setAttribute(name, value));
        return api;
      },
      removeAttr(name) {
        elements.forEach(el => el instanceof Element && el.removeAttribute(name));
        return api;
      },
      addClass(className) {
        elements.forEach(el => el instanceof Element && el.classList.add(...String(className).split(/\s+/).filter(Boolean)));
        return api;
      },
      removeClass(className) {
        elements.forEach(el => el instanceof Element && el.classList.remove(...String(className).split(/\s+/).filter(Boolean)));
        return api;
      },
      toggleClass(className, force) {
        elements.forEach(el => el instanceof Element && el.classList.toggle(className, force));
        return api;
      },
      text(value) {
        if (value === undefined) return elements.map(el => el.textContent || "").join("");
        elements.forEach(el => { el.textContent = value; });
        return api;
      },
      html(value) {
        if (value === undefined) return elements[0]?.innerHTML ?? "";
        elements.forEach(el => { if (el instanceof Element) el.innerHTML = value; });
        return api;
      },
      find(selector) {
        return makeCollection(elements.flatMap(el => toElements(selector, el)));
      },
      parent() {
        return makeCollection(elements.map(el => el.parentElement).filter(Boolean));
      },
      children(selector = "") {
        const kids = elements.flatMap(el => Array.from(el.children || []));
        if (!selector) return makeCollection(kids);
        return makeCollection(kids.filter(el => el.matches?.(selector)));
      },
      closest(selector) {
        return makeCollection(elements.map(el => el.closest?.(selector)).filter(Boolean));
      },
      on(type, handler, options) {
        elements.forEach(el => {
          el.addEventListener(type, handler, options);
        });
        return api;
      },
      off(type, handler, options) {
        elements.forEach(el => {
          el.removeEventListener(type, handler, options);
        });
        return api;
      },
      first() {
        return makeCollection(elements.length ? [elements[0]] : []);
      },
      eq(index) {
        return makeCollection(elements[index] ? [elements[index]] : []);
      },
      get(index) {
        return index == null ? elements.slice() : (elements[index] || null);
      }
    };
    return api;
  }

  function makeDollar(runtime) {
    const dollar = function(selector, context) {
      return makeCollection(toElements(selector, context));
    };
    dollar.all = selector => Array.from(document.querySelectorAll(selector));
    dollar.one = selector => document.querySelector(selector);
    dollar.ready = fn => {
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", fn, { once: true });
      } else {
        fn();
      }
    };
    return dollar;
  }

  function buildScriptApi(runtime) {
    const api = {
      $: makeDollar(runtime),
      $$: selector => Array.from(document.querySelectorAll(selector)),
      one: selector => document.querySelector(selector),
      all: selector => Array.from(document.querySelectorAll(selector)),
      setStyle(el, prop, value, priority = "") {
        setStyleValue(el, prop, value, priority);
      },
      setStyles(target, styles, priority = "") {
        toElements(target).forEach(el => {
          Object.entries(styles || {}).forEach(([prop, value]) => setStyleValue(el, prop, value, priority));
        });
      },
      observe(callback, options = {}) {
        const obs = new MutationObserver(mutations => callback(mutations));
        obs.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: false,
          ...options
        });
        runtime.cleanups.push(() => obs.disconnect());
        return obs;
      },
      on(target, type, handler, options) {
        const nodes = toElements(target);
        nodes.forEach(node => node.addEventListener(type, handler, options));
        runtime.cleanups.push(() => nodes.forEach(node => node.removeEventListener(type, handler, options)));
      },
      off(target, type, handler, options) {
        const nodes = toElements(target);
        nodes.forEach(node => node.removeEventListener(type, handler, options));
      },
      waitFor(selector, callback, options = {}) {
        const existing = document.querySelector(selector);
        if (existing) {
          callback(existing);
          if (options.once !== false) return null;
        }

        const obs = new MutationObserver(() => {
          const found = document.querySelector(selector);
          if (!found) return;
          callback(found);
          if (options.once !== false) obs.disconnect();
        });

        obs.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: !!options.attributes
        });

        runtime.cleanups.push(() => obs.disconnect());
        return obs;
      },
      log(...args) {
        console.log("[BSS Site Script]", ...args);
      },
      cleanup(fn) {
        if (typeof fn === "function") runtime.cleanups.push(fn);
      }
    };
    return api;
  }

  function sendUserScriptMessage(payload) {
    if (!contextAlive()) return;

    try {
      const result = chrome.runtime.sendMessage({
        type: "BSS_USER_SCRIPT",
        ...payload
      });

      Promise.resolve(result)
        .then(response => {
          if (response?.ok) {
            userScriptsWarningShown = false;
            return;
          }

          if (response?.error === "BSS_USER_SCRIPTS_DISABLED") {
            if (!userScriptsWarningShown) {
              userScriptsWarningShown = true;
              console.error(
                "[Bama Site Styler] Site Script is enabled, but Chrome's Allow User Scripts permission is OFF. " +
                "Open chrome://extensions â†’ Bama Site Styler â†’ Details â†’ enable Allow User Scripts, then reload this page."
              );
            }
            return;
          }

          if (response?.message) {
            console.error("[Bama Site Styler] Site Script engine error:", response.message);
          }
        })
        .catch(err => {
          if (!isContextDeadError(err)) {
            console.error("[Bama Site Styler] Site Script message failed:", err);
          }
        });
    } catch (err) {
      if (!isContextDeadError(err)) {
        console.error("[Bama Site Styler] Site Script message failed:", err);
      }
    }
  }

  function stopUserScript(runtimeKey) {
    sendUserScriptMessage({
      action: "cleanup",
      runtimeKey
    });
  }

  function runUserScript(source, runtime, options = {}) {
    if (!source || !String(source).trim()) {
      stopUserScript(runtime?.label || "saved");
      return runtime;
    }

    sendUserScriptMessage({
      action: "run",
      runtimeKey: runtime?.label || "saved",
      source: String(source),
      useDollar: options.useDollar !== false,
      watchDom: options.watchDom === true
    });

    return runtime;
  }

  function getSavedScriptConfig(siteData) {
    return {
      source: String(siteData?.domScript || ""),
      enabled: !!siteData?.scriptEnabled,
      useDollar: siteData?.scriptUseDollar !== false,
      watchDom: siteData?.scriptWatchDom === true
    };
  }

  function applySavedLayer(siteData, layout) {
    const enabled = !!siteData && siteData.enabled !== false;
    const savedRules = enabled ? parseTextRules(siteData.textRules || "", "bss-rule-") : [];

    if (!enabled) {
      clearStyleCss(SAVED_STYLE_ID);
      clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
      savedIconAssignments = new Map();
      renderBamaIconOverlays();
      cleanupRuntime(savedRuntime);
      savedRuntime = null;
      return;
    }

    const css = buildSavedCss(layout, siteData, savedRules);
    setStyleCss(SAVED_STYLE_ID, css);

    clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
    applyTextRules(savedRules, SAVED_RULE_ATTR);
    applySavedBamaIcons(layout, siteData);
  }

  function applyPreviewLayer() {
    const previewRules = parseTextRules(previewTextRulesText || "", "bss-preview-rule-");
    const previewCss = buildPreviewCss(previewCssText || "", previewRules);

    setStyleCss(PREVIEW_STYLE_ID, previewCss);
    clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");

    if (previewRules.length) {
      applyTextRules(previewRules, PREVIEW_RULE_ATTR);
    }

    applyPreviewBamaIcons();
  }

  function applySavedScript(siteData) {
    const cfg = getSavedScriptConfig(siteData);

    cleanupRuntime(savedRuntime);
    savedRuntime = null;

    if (!siteData || siteData.enabled === false || !cfg.enabled || !cfg.source.trim()) {
      stopUserScript("saved");
      return;
    }

    savedRuntime = makeRuntime("saved");
    runUserScript(cfg.source, savedRuntime, {
      useDollar: cfg.useDollar,
      watchDom: cfg.watchDom
    });
  }

  function applyPreviewScript() {
    cleanupRuntime(previewRuntime);
    previewRuntime = null;

    if (!previewScriptEnabled || !String(previewDomScript || "").trim()) {
      stopUserScript("preview");
      return;
    }

    previewRuntime = makeRuntime("preview");
    runUserScript(previewDomScript, previewRuntime, {
      useDollar: previewScriptUseDollar,
      watchDom: previewScriptWatchDom
    });
  }

  async function applyEverything({ rerunScripts = false } = {}) {
    if (isDead) return;

    if (!contextAlive()) {
      kill();
      return;
    }

    try {
      ensureStyleTag(SAVED_STYLE_ID);
      ensureStyleTag(PREVIEW_STYLE_ID);
      ensureIconHelperStyle();

      const data = await getAllData();
      if (isDead) return;

      const siteData = data?.siteData || null;
      const layout = data?.layout || null;

      activeSiteData = siteData;
      activeLayout = layout;

      document.documentElement.classList.add(ROOT_SCOPE_CLASS);
      applySavedLayer(siteData, layout);
      applyPreviewLayer();

      if (rerunScripts) {
        applySavedScript(siteData);
        applyPreviewScript();
      }
    } catch (err) {
      if (isContextDeadError(err)) {
        kill();
      }
    }
  }

  function scheduleApply(wait = 150, rerunScripts = false) {
    if (isDead) return;
    clearTimeout(applyTimer);
    applyTimer = setTimeout(() => {
      if (isDead) return;
      void applyEverything({ rerunScripts });
    }, wait);
  }

  /*________________________________________________________________________________________________________________________________________*/

  /* mark: DYNAMIC PAGE REFRESH */

  function refreshDynamicPageFeatures() {
    if (isDead) return;

    const siteData = activeSiteData;
    const layout = activeLayout;

    if (siteData && siteData.enabled !== false) {
      const savedRules = parseTextRules(
        siteData.textRules || "",
        "bss-rule-"
      );

      if (savedRules.length) {
        applyTextRules(
          savedRules,
          SAVED_RULE_ATTR
        );
      }

      applySavedBamaIcons(
        layout,
        siteData
      );
    }

    const previewRules = parseTextRules(
      previewTextRulesText || "",
      "bss-preview-rule-"
    );

    if (previewRules.length) {
      applyTextRules(
        previewRules,
        PREVIEW_RULE_ATTR
      );
    }

    applyPreviewBamaIcons();
  }


  /*________________________________________________________________________________________________________________________________________*/

  /* mark: BSS OWNED MUTATION */

  function isBssOwnedMutationNode(node) {
    const element =
      node instanceof Element
        ? node
        : node?.parentElement;

    if (!element) {
      return false;
    }

    if (
      element.id === SAVED_STYLE_ID ||
      element.id === PREVIEW_STYLE_ID ||
      element.id === "bama-site-styler-icon-helper-style"
    ) {
      return true;
    }

    return !!element.closest?.(
      [
        "[data-bss-icon-overlay]",
        "[data-bss-devtools-held]"
      ].join(",")
    );
  }


  /*________________________________________________________________________________________________________________________________________*/

  /* mark: START OBSERVER */

  function startObserver() {
    if (
      isDead ||
      !document.documentElement
    ) {
      return;
    }

    if (observer) {
      observer.disconnect();
    }

    observer =
      new MutationObserver(records => {
        if (isDead) {
          return;
        }

        const hasRealPageMutation =
          records.some(record => {
            if (
              isBssOwnedMutationNode(
                record.target
              )
            ) {
              return false;
            }

            const changedNodes = [
              ...Array.from(
                record.addedNodes || []
              ),
              ...Array.from(
                record.removedNodes || []
              )
            ];

            if (changedNodes.length) {
              return changedNodes.some(
                node =>
                  !isBssOwnedMutationNode(
                    node
                  )
              );
            }

            return (
              record.type ===
              "characterData"
            );
          });

        if (!hasRealPageMutation) {
          return;
        }

        clearTimeout(
          applyTimer
        );

        applyTimer =
          setTimeout(() => {
            if (isDead) {
              return;
            }

            refreshDynamicPageFeatures();
          }, 180);
      });

    observer.observe(
      document.documentElement,
      {
        childList: true,
        subtree: true,
        characterData: true
      }
    );
  }

  try {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (isDead) {
        sendResponse?.({ ok: false, error: "dead" });
        return false;
      }

      if (msg?.type === "BSS_REAPPLY") {
        (async () => {
          try {
            await applyEverything({ rerunScripts: true });
            sendResponse({ ok: true });
          } catch {
            sendResponse({ ok: false, error: "apply_failed" });
          }
        })();
        return true;
      }

      if (msg?.type === "BSS_SET_PREVIEW" || msg?.action === "bss:set-preview-css") {
        previewCssText = String(msg?.css || "");
        previewTextRulesText = String(msg?.textRules || "");
        previewDomScript = String(msg?.domScript || "");
        previewScriptEnabled = !!msg?.scriptEnabled;
        previewScriptUseDollar = msg?.scriptUseDollar !== false;
        previewScriptWatchDom = msg?.scriptWatchDom === true;

        applyPreviewLayer();
        applyPreviewScript();
        sendResponse?.({ ok: true });
        return false;
      }

      if (msg?.type === "BSS_CLEAR_PREVIEW" || msg?.action === "bss:clear-preview") {
        previewCssText = "";
        previewTextRulesText = "";
        previewDomScript = "";
        previewScriptEnabled = false;
        previewScriptUseDollar = true;
        previewScriptWatchDom = false;

        clearStyleCss(PREVIEW_STYLE_ID);
        clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");
        previewIconAssignments = new Map();
        renderBamaIconOverlays();
        cleanupRuntime(previewRuntime);
        previewRuntime = null;
        stopUserScript("preview");

        sendResponse?.({ ok: true });
        return false;
      }

      if (msg?.type === "BSS_DISABLE_ALL" || msg?.action === "bss:disable-all") {
        clearStyleCss(SAVED_STYLE_ID);
        clearStyleCss(PREVIEW_STYLE_ID);
        clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
        clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");
        clearAllBamaIconOverlays();
        cleanupRuntime(savedRuntime);
        cleanupRuntime(previewRuntime);
        savedRuntime = null;
        previewRuntime = null;
        stopUserScript("saved");
        stopUserScript("preview");

        sendResponse?.({ ok: true });
        return false;
      }

      return false;
    });
  } catch {
    kill();
  }

  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (isDead) return;
      if (areaName !== "local") return;

      if (changes[ICON_LIBRARY_KEY]) {
        currentIconLibrary = normalizeIconLibrary(changes[ICON_LIBRARY_KEY].newValue || {});
        iconLibraryLoaded = true;
        resetIconBitmapCache();
      }

      if (!changes[SITE_STORAGE_KEY] && !changes[GLOBAL_LAYOUT_KEY] && !changes[ICON_LIBRARY_KEY]) return;
      scheduleApply(150, true);
    });
  } catch {
    kill();
  }

  // The page and its USER_SCRIPT world are destroyed automatically during
  // navigation/unload. Do not send a cleanup request at that point because the
  // frame may disappear between sendMessage() and userScripts.execute().
  window.addEventListener("pagehide", () => kill({ skipUserScriptCleanup: true }));
  window.addEventListener("beforeunload", () => kill({ skipUserScriptCleanup: true }));

  function init() {
    if (isDead) return;
    if (!contextAlive()) {
      kill();
      return;
    }

    ensureStyleTag(SAVED_STYLE_ID);
    ensureStyleTag(PREVIEW_STYLE_ID);
    ensureIconHelperStyle();

    // DevTools Freeze is handled by background.js.
// Do NOT install the old page-level Ctrl+Shift+H handler.
// Do NOT run the whole-page MutationObserver â€” it caused video stuttering.

// document.addEventListener("keydown", onDevToolsHoldShortcut, true);

void applyEverything({ rerunScripts: true });

// startObserver(); // intentionally disabled for performance
  }

  try {
    /*
     * PERFORMANCE / FLASH-OF-UNSTYLED-CONTENT FIX
     *
     * manifest.json now loads this file at document_start. Apply the saved CSS
     * immediately so the page is styled while it is being created. Site Script
     * still waits for DOMContentLoaded, preserving the timing existing scripts
     * were written for.
     */
    document.documentElement.classList.add(ROOT_SCOPE_CLASS);
    ensureStyleTag(SAVED_STYLE_ID);
    ensureStyleTag(PREVIEW_STYLE_ID);

    if (document.readyState === "loading") {
      void applyEverything({ rerunScripts: false });
      document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
      init();
    }
  } catch {
    kill();
  }
})();
