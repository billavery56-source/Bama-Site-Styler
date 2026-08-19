(() => {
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
  let previewScriptWatchDom = true;

  let savedRuntime = null;
  let previewRuntime = null;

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

  function onDevToolsPointerMove() {
    rememberVisibleTransientNodes(false);
  }

  function onDevToolsWindowBlur() {
    armDevToolsHold();
  }

  function onDevToolsMouseLeave(event) {
    if (event.relatedTarget) return;
    armDevToolsHold();
  }

  function onDevToolsMouseOut(event) {
    if (event.relatedTarget) return;
    armDevToolsHold();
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
    document.addEventListener('pointermove', onDevToolsPointerMove, true);
    document.documentElement?.addEventListener('mouseleave', onDevToolsMouseLeave, true);
    document.addEventListener('mouseout', onDevToolsMouseOut, true);
    document.addEventListener('keydown', onDevToolsEscape, true);

    try {
      devtoolsTransientObserver = new MutationObserver(watchDevToolsTransientMutations);
      devtoolsTransientObserver.observe(document.documentElement || document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style', 'class', 'hidden', 'aria-hidden', 'data-state']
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
    document.removeEventListener('pointermove', onDevToolsPointerMove, true);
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

  function isContextDeadError(err) {
    const msg = String(err?.message || err || "").toLowerCase();
    return msg.includes("extension context invalidated");
  }

  function kill() {
    if (isDead) return;
    isDead = true;
    clearTimeout(applyTimer);

    if (observer) {
      observer.disconnect();
      observer = null;
    }

    stopDevToolsHoldHelper();

    cleanupRuntime(savedRuntime);
    cleanupRuntime(previewRuntime);
    savedRuntime = null;
    previewRuntime = null;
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

  function setStyleCss(id, css) {
    const styleEl = ensureStyleTag(id);
    styleEl.textContent = css || "";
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

  async function getAllData() {
    if (isDead) return null;
    if (!contextAlive()) {
      kill();
      return null;
    }

    try {
      const result = await chrome.storage.local.get([SITE_STORAGE_KEY, GLOBAL_LAYOUT_KEY]);
      const allSites = result[SITE_STORAGE_KEY] || {};
      const siteData = allSites[host] || null;
      const layout = result[GLOBAL_LAYOUT_KEY] || null;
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

  function runUserScript(source, runtime, options = {}) {
    cleanupRuntime(runtime);
    if (!source || !String(source).trim()) return runtime;

    const api = buildScriptApi(runtime);
    const $ = options.useDollar !== false ? api.$ : undefined;
    const $$ = api.$$;

    try {
      const fn = new Function("$", "$$", "api", source);
      fn($, $$, api);
    } catch (err) {
      console.error("[Bama Site Styler] Script error:", err);
    }

    if (options.watchDom !== false) {
      const obs = new MutationObserver(() => {
        try {
          const fn = new Function("$", "$$", "api", source);
          fn($, $$, api);
        } catch (err) {
          console.error("[Bama Site Styler] Script observer error:", err);
        }
      });

      obs.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true
      });
      runtime.observer = obs;
    }

    return runtime;
  }

  function getSavedScriptConfig(siteData) {
    return {
      source: String(siteData?.domScript || ""),
      enabled: !!siteData?.scriptEnabled,
      useDollar: siteData?.scriptUseDollar !== false,
      watchDom: siteData?.scriptWatchDom !== false
    };
  }

  function applySavedLayer(siteData, layout) {
    const enabled = !!siteData && siteData.enabled !== false;
    const savedRules = enabled ? parseTextRules(siteData.textRules || "", "bss-rule-") : [];

    if (!enabled) {
      clearStyleCss(SAVED_STYLE_ID);
      clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
      cleanupRuntime(savedRuntime);
      savedRuntime = null;
      return;
    }

    const css = buildSavedCss(layout, siteData, savedRules);
    setStyleCss(SAVED_STYLE_ID, css);

    clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
    applyTextRules(savedRules, SAVED_RULE_ATTR);
  }

  function applyPreviewLayer() {
    const previewRules = parseTextRules(previewTextRulesText || "", "bss-preview-rule-");
    const previewCss = buildPreviewCss(previewCssText || "", previewRules);

    setStyleCss(PREVIEW_STYLE_ID, previewCss);
    clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");

    if (previewRules.length) {
      applyTextRules(previewRules, PREVIEW_RULE_ATTR);
    }
  }

  function applySavedScript(siteData) {
    const cfg = getSavedScriptConfig(siteData);

    cleanupRuntime(savedRuntime);
    savedRuntime = null;

    if (!siteData || siteData.enabled === false || !cfg.enabled || !cfg.source.trim()) return;

    savedRuntime = makeRuntime("saved");
    runUserScript(cfg.source, savedRuntime, {
      useDollar: cfg.useDollar,
      watchDom: cfg.watchDom
    });
  }

  function applyPreviewScript() {
    cleanupRuntime(previewRuntime);
    previewRuntime = null;

    if (!previewScriptEnabled || !String(previewDomScript || "").trim()) return;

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

      const data = await getAllData();
      if (isDead) return;

      const siteData = data?.siteData || null;
      const layout = data?.layout || null;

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

  function startObserver() {
    if (isDead || !document.documentElement) return;

    if (observer) observer.disconnect();

    observer = new MutationObserver(records => {
      if (isDead) return;
      
      scheduleApply(150, false);
    });

    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true
    });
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
        previewScriptWatchDom = msg?.scriptWatchDom !== false;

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
        previewScriptWatchDom = true;

        clearStyleCss(PREVIEW_STYLE_ID);
        clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");
        cleanupRuntime(previewRuntime);
        previewRuntime = null;

        sendResponse?.({ ok: true });
        return false;
      }

      if (msg?.type === "BSS_DISABLE_ALL" || msg?.action === "bss:disable-all") {
        clearStyleCss(SAVED_STYLE_ID);
        clearStyleCss(PREVIEW_STYLE_ID);
        clearManagedClasses(SAVED_RULE_ATTR, "bss-rule-");
        clearManagedClasses(PREVIEW_RULE_ATTR, "bss-preview-rule-");
        cleanupRuntime(savedRuntime);
        cleanupRuntime(previewRuntime);
        savedRuntime = null;
        previewRuntime = null;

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
      if (!changes[SITE_STORAGE_KEY] && !changes[GLOBAL_LAYOUT_KEY]) return;
      scheduleApply(150, true);
    });
  } catch {
    kill();
  }

  window.addEventListener("pagehide", kill);
  window.addEventListener("beforeunload", kill);

  function init() {
    if (isDead) return;
    if (!contextAlive()) {
      kill();
      return;
    }

    ensureStyleTag(SAVED_STYLE_ID);
    ensureStyleTag(PREVIEW_STYLE_ID);

    
    void applyEverything({ rerunScripts: true });
    startObserver();
  }

  try {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
      init();
    }
  } catch {
    kill();
  }
})();

/* =========================================================
   BAMA SITE STYLER - DEVTOOLS TRANSIENT UI HOLD
   Keeps tooltips/popovers available for inspection.
   ========================================================= */

(() => {
    const BSS_DEVTOOLS_HOLD_KEY = "bssDevToolsHoldEnabled";

    document.addEventListener("keydown", event => {
        if (event.repeat || !event.ctrlKey || !event.shiftKey || event.altKey || event.code !== "KeyH") return;

        event.preventDefault();
        event.stopPropagation();

        const enabled = sessionStorage.getItem(BSS_DEVTOOLS_HOLD_KEY) === "1";
        sessionStorage.setItem(BSS_DEVTOOLS_HOLD_KEY, enabled ? "0" : "1");

        location.reload();
    }, true);

    // OFF by default. Ctrl+Shift+H toggles it for this tab.
    if (sessionStorage.getItem(BSS_DEVTOOLS_HOLD_KEY) !== "1") return;

    if (window.__bssDevToolsHoldInstalled) return;
    window.__bssDevToolsHoldInstalled = true;

    const HOLD_ATTR = "data-bss-devtools-held";
    const MAX_AGE = 6000;

    const SELECTOR = [
        "#mouse-over-popover",
        '[role="tooltip"]',
        '[role="menu"]',
        '[role="listbox"]',
        '[role="dialog"]',
        '[aria-modal="true"]',
        "[data-popper-placement]",
        "[data-radix-popper-content-wrapper]",
        '[id*="tooltip" i]',
        '[id*="popover" i]',
        '[id*="popper" i]',
        '[id*="mouse-over" i]',
        '[class*="tooltip" i]',
        '[class*="popover" i]',
        '[class*="popper" i]',
        ".MuiPopover-root",
        ".MuiPopper-root"
    ].join(",");

    let snapshot = null;
    let removedAt = 0;
    let heldElement = null;
    let scanTimer = null;

    function isVisible(el) {
        if (!(el instanceof Element)) return false;
        if (el.hasAttribute(HOLD_ATTR)) return false;

        try {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();

            return (
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                style.visibility !== "collapse" &&
                parseFloat(style.opacity || "1") > 0 &&
                rect.width > 1 &&
                rect.height > 1
            );
        } catch {
            return false;
        }
    }

    function remember(el) {
        if (!isVisible(el)) return;

        try {
            const rect = el.getBoundingClientRect();

            snapshot = {
                html: el.cloneNode(true),
                left: rect.left,
                top: rect.top,
                width: rect.width,
                height: rect.height
            };

            removedAt = 0;
        } catch {}
    }

    function scan(root = document) {
        const found = [];

        try {
            if (
                root instanceof Element &&
                root.matches(SELECTOR)
            ) {
                found.push(root);
            }

            if (root.querySelectorAll) {
                found.push(
                    ...root.querySelectorAll(SELECTOR)
                );
            }
        } catch {
            return;
        }

        /*
         * MakerWorld's popover gets priority.
         */
        const makerWorldPopover = found.find(
            el => el.id === "mouse-over-popover" && isVisible(el)
        );

        if (makerWorldPopover) {
            remember(makerWorldPopover);
            return;
        }

        for (const el of found) {
            if (isVisible(el)) {
                remember(el);
            }
        }
    }

    function scheduleScan() {
        clearTimeout(scanTimer);

        scanTimer = setTimeout(() => {
            scan(document);
        }, 0);
    }

    function clearHeld() {
        if (!heldElement) return;

        try {
            heldElement.remove();
        } catch {}

        heldElement = null;
    }

    function holdLast() {
        if (!snapshot) return;

        if (
            removedAt &&
            Date.now() - removedAt > MAX_AGE
        ) {
            return;
        }

        clearHeld();

        try {
            const clone = snapshot.html.cloneNode(true);

            clone.setAttribute(HOLD_ATTR, "true");
            clone.removeAttribute("hidden");
            clone.removeAttribute("inert");
            clone.setAttribute("aria-hidden", "false");

            const style = clone.style;

            style.setProperty(
                "display",
                "block",
                "important"
            );

            style.setProperty(
                "visibility",
                "visible",
                "important"
            );

            style.setProperty(
                "opacity",
                "1",
                "important"
            );

            style.setProperty(
                "pointer-events",
                "auto",
                "important"
            );

            style.setProperty(
                "position",
                "fixed",
                "important"
            );

            style.setProperty(
                "left",
                Math.max(0, snapshot.left) + "px",
                "important"
            );

            style.setProperty(
                "top",
                Math.max(0, snapshot.top) + "px",
                "important"
            );

            style.setProperty(
                "right",
                "auto",
                "important"
            );

            style.setProperty(
                "bottom",
                "auto",
                "important"
            );

            style.setProperty(
                "width",
                snapshot.width + "px",
                "important"
            );

            style.setProperty(
                "min-height",
                snapshot.height + "px",
                "important"
            );

            style.setProperty(
                "max-height",
                "none",
                "important"
            );

            style.setProperty(
                "transform",
                "none",
                "important"
            );

            style.setProperty(
                "z-index",
                "2147483646",
                "important"
            );

            (document.body || document.documentElement)
                .appendChild(clone);

            heldElement = clone;

        } catch {}
    }

    function containsTransient(node) {
        if (!(node instanceof Element)) return false;
        if (node.hasAttribute(HOLD_ATTR)) return false;

        try {
            if (node.matches(SELECTOR)) {
                return true;
            }

            return !!node.querySelector(SELECTOR);

        } catch {
            return false;
        }
    }

    const observer = new MutationObserver(records => {

        for (const record of records) {

            if (record.type === "childList") {

                for (const added of record.addedNodes) {
                    if (!(added instanceof Element)) continue;
                    if (added.hasAttribute(HOLD_ATTR)) continue;

                    scan(added);
                }

                for (const removed of record.removedNodes) {

                    if (containsTransient(removed)) {
                        removedAt = Date.now();
                    }
                }
            }

            if (
                record.type === "attributes" &&
                record.target instanceof Element
            ) {
                try {
                    if (!record.target.matches(SELECTOR)) {
                        continue;
                    }

                    if (isVisible(record.target)) {
                        remember(record.target);
                    } else {
                        removedAt = Date.now();
                    }

                } catch {}
            }
        }
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: [
            "class",
            "style",
            "hidden",
            "aria-hidden"
        ]
    });

    /*
     * Keep updating our copy while hovering around
     * dynamic controls.
     */
    document.addEventListener(
        "pointerover",
        scheduleScan,
        true
    );

    /*
     * Here's the important part:
     *
     * The popup may ALREADY have disappeared by the time
     * the mouse reaches DevTools. We remember the last one
     * for several seconds and restore it here.
     */
    document.documentElement.addEventListener(
        "mouseleave",
        event => {
            if (event.relatedTarget) return;

            holdLast();
        },
        true
    );

    window.addEventListener(
        "blur",
        holdLast,
        true
    );

    /*
     * Coming back to the webpage releases our frozen copy.
     */
    document.documentElement.addEventListener(
        "mouseenter",
        clearHeld,
        true
    );

    window.addEventListener(
        "focus",
        clearHeld,
        true
    );

    /*
     * ESC also removes anything we're holding.
     */
    document.addEventListener(
        "keydown",
        event => {
            if (event.key === "Escape") {
                clearHeld();
            }
        },
        true
    );

    scan(document);

})();
