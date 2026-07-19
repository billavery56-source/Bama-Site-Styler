(() => {
  if (window.__BAMA_SITE_STYLER_CONTENT_LOADED__) {
    return;
  }
  window.__BAMA_SITE_STYLER_CONTENT_LOADED__ = true;

  function shouldSkipPage() {
    try {
      const protocol = String(location.protocol || "").toLowerCase();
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
  const ROOT_CLASS = "bama-styler-active";

  let observer = null;
  let applyTimer = null;
  let isDead = false;

  const host = location.hostname.toLowerCase();
  const pageUrl = location.href.toLowerCase();

  let previewCssText = "";
  let previewTextRulesText = "";
  let previewDomScript = "";
  let previewScriptEnabled = false;
  let previewScriptUseDollar = true;
  let previewScriptWatchDom = true;

  let savedRuntime = null;
  let previewRuntime = null;
  let bamaChaturbateRuntime = null;
  let bamaFacebookRuntime = null;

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

    cleanupRuntime(savedRuntime);
    cleanupRuntime(previewRuntime);
    cleanupRuntime(bamaChaturbateRuntime);
    cleanupRuntime(bamaFacebookRuntime);
    savedRuntime = null;
    previewRuntime = null;
    bamaChaturbateRuntime = null;
    bamaFacebookRuntime = null;
  }

  function contextAlive() {
    try {
      return !!chrome?.runtime?.id;
    } catch {
      return false;
    }
  }


  function normalizeMatchLine(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";

    try {
      const parsed = new URL(raw.includes("://") ? raw : `https://${raw}`);
      const parsedHost = String(parsed.hostname || "").trim().toLowerCase();
      const parsedPath = String(parsed.pathname || "").trim();

      if (!parsedHost) return raw.toLowerCase();
      if (parsedPath && parsedPath !== "/") return `${parsedHost}${parsedPath}`.replace(/\/+$/, "");
      return parsedHost;
    } catch {
      return raw.toLowerCase().replace(/^https?:\/\//, "").replace(/\/+$/, "");
    }
  }

  function getUrlMatchEntries(siteData) {
    return String(siteData?.urlMatches || siteData?.linkedUrls || siteData?.extraHosts || "")
      .split(/\r?\n|,/)
      .map(normalizeMatchLine)
      .filter(Boolean);
  }

  function wildcardToRegExp(pattern) {
    const escaped = String(pattern || "").replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    return new RegExp(`^${escaped}$`, "i");
  }

  function entryMatchesCurrentPage(entry) {
    const normalized = normalizeMatchLine(entry);
    if (!normalized) return false;

    if (normalized.includes("*")) {
      return wildcardToRegExp(normalized).test(host);
    }

    if (normalized.includes("/")) {
      const normalizedPage = pageUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "");
      return normalizedPage === normalized || normalizedPage.startsWith(`${normalized}/`);
    }

    return host === normalized;
  }

  function findMatchingSiteData(allSites) {
    if (!allSites || typeof allSites !== "object") return null;

    if (allSites[host]) return allSites[host];

    for (const [savedHost, siteData] of Object.entries(allSites)) {
      const normalizedSavedHost = normalizeMatchLine(savedHost);
      if (host === normalizedSavedHost) return siteData;

      const entries = getUrlMatchEntries(siteData);
      if (entries.some(entryMatchesCurrentPage)) return siteData;
    }

    return null;
  }

  function ensureRootClass() {
    if (document.documentElement) {
      document.documentElement.classList.add(ROOT_CLASS);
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
        // ignore bad regex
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
    return String(css || "");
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
          rules
            .map(rule => `html.${ROOT_CLASS} .${rule.className} { ${rule.declarations} }`)
            .join("\n")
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
          rules
            .map(rule => `html.${ROOT_CLASS} .${rule.className} { ${rule.declarations} }`)
            .join("\n")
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
      const siteData = findMatchingSiteData(allSites);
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
      try {
        fn();
      } catch {}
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
        elements.forEach(el => {
          el.textContent = value;
        });
        return api;
      },
      html(value) {
        if (value === undefined) return elements[0]?.innerHTML ?? "";
        elements.forEach(el => {
          if (el instanceof Element) el.innerHTML = value;
        });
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

    if (runDeclarativeStyleBlocks(source, runtime)) {
      return runtime;
    }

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

  function runDeclarativeStyleBlocks(source, runtime) {
    const raw = String(source || "");
    const blockPattern = /\/\*\s*BSS_STYLE_ID:\s*([^*]+?)\s*\*\/\s*\/\*\s*BSS_STYLE_START\s*\*\/([\s\S]*?)\/\*\s*BSS_STYLE_END\s*\*\//g;
    let matched = false;
    let match;

    while ((match = blockPattern.exec(raw))) {
      matched = true;
      const rawId = match[1].trim() || "site-script-style";
      const css = match[2].trim();
      const styleId = `bama-site-script-${cssEscapeSafe(rawId)}`;
      let style = document.getElementById(styleId);

      if (!style) {
        style = document.createElement("style");
        style.id = styleId;
        (document.head || document.documentElement).appendChild(style);
        runtime.cleanups.push(() => style.remove());
      }

      style.textContent = css;
    }

    return matched;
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

  function applyBamaFacebookHelpers() {
    cleanupRuntime(bamaFacebookRuntime);
    bamaFacebookRuntime = null;

    return;

    if (window.top !== window) return;
    if (!/(\.|^)facebook\.com$/i.test(host)) return;

    bamaFacebookRuntime = makeRuntime("bama-facebook");

    const HIDDEN_ATTR = "data-bama-facebook-ad-hidden";
    const TEXT_MARKER_PATTERN =
      /\b(ad|ads|sponsored|advertisement|paid partnership|suggested for you|suggested post|why am i seeing this|shop now|learn more|sign up|download|install|buy now)\b/i;
    const ATTR_MARKER_PATTERN =
      /sponsored|advertisement|adsmanager|\/ads\/|ad_id=|campaign_id=|utm_/i;
    const CTA_PATTERN = /\b(shop now|learn more|sign up|download|install|buy now|get offer|order now|subscribe)\b/i;
    const AD_STYLE_PATTERN = /\b(ad|ads|sponsored|paid partnership|advertisement)\b/i;

    function cleanText(value) {
      return String(value || "")
        .replace(/[\u200B-\u200D\uFEFF]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }

    function isVisible(el) {
      if (!(el instanceof HTMLElement)) return false;
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return (
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        Number(style.opacity) !== 0 &&
        rect.width > 0 &&
        rect.height > 0
      );
    }

    function visibleText(root) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const parent = node.parentElement;
          if (!parent || !isVisible(parent)) return NodeFilter.FILTER_REJECT;
          return cleanText(node.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      });

      const parts = [];
      while (walker.nextNode()) parts.push(walker.currentNode.nodeValue);
      return cleanText(parts.join(" "));
    }

    function attributeText(root) {
      const parts = [];
      root.querySelectorAll("[aria-label], [title], [href], [data-pagelet], [data-testid]").forEach((el) => {
        parts.push(
          el.getAttribute("aria-label"),
          el.getAttribute("title"),
          el.getAttribute("href"),
          el.getAttribute("data-pagelet"),
          el.getAttribute("data-testid")
        );
      });
      return cleanText(parts.join(" "));
    }

    function hasExternalDestination(root) {
      return Array.from(root.querySelectorAll("a[href]")).some((link) => {
        try {
          const url = new URL(link.href, location.href);
          if (/(\.|^)facebook\.com$/i.test(url.hostname)) return false;
          if (/(\.|^)fbcdn\.net$/i.test(url.hostname)) return false;
          if (/(\.|^)fbsbx\.com$/i.test(url.hostname)) return false;
          return /^https?:$/i.test(url.protocol);
        } catch {
          return false;
        }
      });
    }

    function shouldHideCard(card) {
      const text = visibleText(card);
      const attrs = attributeText(card);

      if (AD_STYLE_PATTERN.test(text) || ATTR_MARKER_PATTERN.test(attrs)) return true;

      return false;
    }

    function looksLikeAdMarker(value) {
      const raw = cleanText(value).toLowerCase();
      const lettersOnly = raw.replace(/[^a-z]/g, "");
      return /^(ad|sponsored)(\b|[^a-z])/i.test(raw) || lettersOnly === "ad" || lettersOnly === "sponsored";
    }

    function findBoundedCardFromMarker(node) {
      let current = node?.parentElement || null;
      let best = null;
      const main = document.querySelector('div[role="main"]');
      const mainWidth = main?.getBoundingClientRect?.().width || window.innerWidth;

      for (let depth = 0; current && current !== main && depth < 18; depth += 1) {
        const rect = current.getBoundingClientRect();

        if (
          rect.width >= 360 &&
          rect.width <= mainWidth + 80 &&
          rect.height >= 140 &&
          rect.height <= Math.max(window.innerHeight * 1.45, 1400)
        ) {
          best = current;
        }

        current = current.parentElement;
      }

      return best;
    }

    function hideStandaloneAdMarkers() {
      const main = document.querySelector('div[role="main"]');
      if (!main) return;

      const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          const text = cleanText(node.nodeValue);
          if (!looksLikeAdMarker(text)) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent || !isVisible(parent)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const markerNodes = [];
      while (markerNodes.length < 20) {
        const node = walker.nextNode();
        if (!node) break;
        markerNodes.push(node);
      }

      markerNodes.forEach((node) => {
        const card = findBoundedCardFromMarker(node);
        if (card) hideCard(card);
      });

      main.querySelectorAll("span, div, a").forEach((el) => {
        if (!(el instanceof HTMLElement) || !isVisible(el)) return;

        const rect = el.getBoundingClientRect();
        if (rect.width > 160 || rect.height > 80) return;

        const text = cleanText(visibleText(el) || el.textContent);
        if (!looksLikeAdMarker(text)) return;

        const card = findBoundedCardFromMarker(el);
        if (card) hideCard(card);
      });

    }

    function hideCard(card) {
      if (!(card instanceof HTMLElement) || card.getAttribute(HIDDEN_ATTR) === "true") return;
      if (
        !card.matches('[role="article"], div[data-pagelet*="FeedUnit"], div[role="complementary"] > div') &&
        !card.closest('div[role="main"]')
      ) {
        return;
      }
      card.setAttribute(HIDDEN_ATTR, "true");
      card.style.setProperty("display", "none", "important");
      card.style.setProperty("visibility", "hidden", "important");
      card.style.setProperty("height", "0", "important");
      card.style.setProperty("min-height", "0", "important");
      card.style.setProperty("overflow", "hidden", "important");
      card.style.setProperty("margin", "0", "important");
      card.style.setProperty("padding", "0", "important");
    }

    function scan() {
      document
        .querySelectorAll(
          [
            'div[role="feed"] [role="article"]',
            'div[role="main"] [role="article"]',
            'div[data-pagelet*="FeedUnit"]',
            'div[role="complementary"] > div:has(a[href])'
          ].join(",")
        )
        .forEach((candidate) => {
          if (!(candidate instanceof HTMLElement)) return;
          const card =
            candidate.closest('[role="article"]') ||
            candidate.closest('div[data-pagelet*="FeedUnit"]') ||
            candidate;

          if (!shouldHideCard(card)) return;
          hideCard(card);
        });

      hideStandaloneAdMarkers();
    }

    let scanTimer = 0;
    function scheduleScan() {
      if (scanTimer) return;
      scanTimer = setTimeout(() => {
        scanTimer = 0;
        requestAnimationFrame(scan);
      }, 250);
    }

    const obs = new MutationObserver(scheduleScan);
    obs.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
      attributeFilter: ["aria-label", "title", "href", "style", "class"]
    });

    const interval = setInterval(scan, 1500);
    bamaFacebookRuntime.cleanups.push(() => {
      clearTimeout(scanTimer);
      clearInterval(interval);
      obs.disconnect();
    });

    scan();
    console.log("[Bama Site Styler] Facebook ad cleaner active");
  }

  function applyBamaChaturbateHelpers(siteData) {
    cleanupRuntime(bamaChaturbateRuntime);
    bamaChaturbateRuntime = null;

    return;

    if (window.top !== window) return;
    if (!/(\.|^)chaturbate\.com$/i.test(host)) return;
    if (!siteData || siteData.enabled === false) return;

    bamaChaturbateRuntime = makeRuntime("bama-chaturbate");

    const autoIgnoreKeywords = [
      "ebony",
      "gaming",
      "nonnude",
      "nonude",
      "nude in prvt",
      "private",
      "pvt",
      "smoking",
      "ticket",
    ];
    const AUTO_IGNORE_CHECKED_ATTR = "data-bama-auto-ignore-checked";

    const keywordPattern = new RegExp(
      `(${autoIgnoreKeywords
        .filter(Boolean)
        .map((keyword) => String(keyword).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .sort((a, b) => b.length - a.length)
        .join("|")})`,
      "gi"
    );

    function textMatchesAutoIgnore(text) {
      const normalized = String(text || "").toLowerCase();
      return autoIgnoreKeywords.some((keyword) => normalized.includes(String(keyword).toLowerCase()));
    }

    function getCardText(card) {
      return [
        card.querySelector(".RoomCardSubject")?.textContent,
        card.querySelector(".roomCardSubject")?.textContent,
        card.querySelector(".bama-mc-card-subject")?.textContent,
        card.querySelector('[data-testid="room-card-subject"]')?.textContent,
        card.querySelector("[title]")?.getAttribute("title"),
        card.textContent
      ].filter(Boolean).join(" ");
    }

    function getMatchedKeywords(text) {
      const normalized = String(text || "").toLowerCase();
      return autoIgnoreKeywords.filter((keyword) => normalized.includes(String(keyword).toLowerCase()));
    }

    function highlightKeywordsInElement(root) {
      if (!root || root.nodeType !== Node.ELEMENT_NODE) return;

      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || !keywordPattern.test(node.nodeValue)) {
            keywordPattern.lastIndex = 0;
            return NodeFilter.FILTER_REJECT;
          }

          keywordPattern.lastIndex = 0;

          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (parent.closest(".bama-auto-ignore-keyword")) return NodeFilter.FILTER_REJECT;
          if (/^(script|style|textarea|input)$/i.test(parent.tagName)) return NodeFilter.FILTER_REJECT;

          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const textNodes = [];
      while (textNodes.length < 80) {
        const node = walker.nextNode();
        if (!node) break;
        textNodes.push(node);
      }

      textNodes.forEach((node) => {
        const frag = document.createDocumentFragment();
        const text = node.nodeValue;
        let lastIndex = 0;

        text.replace(keywordPattern, (match, _keyword, index) => {
          if (index > lastIndex) {
            frag.appendChild(document.createTextNode(text.slice(lastIndex, index)));
          }

          const mark = document.createElement("span");
          mark.className = "bama-auto-ignore-keyword";
          mark.textContent = match;
          mark.style.setProperty("color", "#f00", "important");
          mark.style.setProperty("font-weight", "700", "important");
          mark.style.setProperty("text-shadow", "0 0 4px rgba(255, 0, 0, 0.75)", "important");
          frag.appendChild(mark);

          lastIndex = index + match.length;
          return match;
        });

        keywordPattern.lastIndex = 0;

        if (lastIndex < text.length) {
          frag.appendChild(document.createTextNode(text.slice(lastIndex)));
        }

        node.parentNode?.replaceChild(frag, node);
      });
    }

    function highlightCardKeywords(card) {
      [
        ".RoomCardSubject",
        ".roomCardSubject",
        ".bama-mc-card-subject",
        '[data-testid="room-card-subject"]',
        "[data-saved-subject]",
        "[title]"
      ].forEach((selector) => {
        card.querySelectorAll(selector).forEach(highlightKeywordsInElement);
      });
    }

    function paintStar(star) {
      const svg = star.matches?.("svg") ? star : star.querySelector?.("svg");

      star.style.setProperty("opacity", "1", "important");

      if (svg) {
        svg.style.setProperty(
          "filter",
          "drop-shadow(0 0 4px #f00) drop-shadow(0 0 8px #f00)",
          "important"
        );

        svg.querySelectorAll("*").forEach((el) => {
          el.setAttribute("fill", "#f00");
          el.setAttribute("stroke", "#f00");
          el.setAttribute("opacity", "1");
          el.style.setProperty("fill", "#f00", "important");
          el.style.setProperty("stroke", "#f00", "important");
          el.style.setProperty("opacity", "1", "important");
        });

        return;
      }

      star.style.setProperty(
        "filter",
        "brightness(0) saturate(100%) invert(9%) sepia(100%) saturate(10000%) hue-rotate(0deg) brightness(260%) contrast(180%) drop-shadow(0 0 4px #f00) drop-shadow(0 0 8px #f00)",
        "important"
      );
    }

    function autoIgnoreByDescription() {
      document.querySelectorAll('li[data-testid="room-card"], [data-testid="room-card"]').forEach((card) => {
        if (card.getAttribute(AUTO_IGNORE_CHECKED_ATTR) === "true") return;
        card.setAttribute(AUTO_IGNORE_CHECKED_ATTR, "true");

        const text = getCardText(card);
        const matchedKeywords = getMatchedKeywords(text);
        if (!matchedKeywords.length) return;

        card.setAttribute("data-bama-auto-ignored", "true");
        card.setAttribute("data-bama-auto-ignore-keywords", matchedKeywords.join(","));
        highlightCardKeywords(card);

        const ignoredTarget =
          card.querySelector("[data-perm-state]") ||
          card.querySelector("a[data-room]") ||
          card;

        ignoredTarget.setAttribute("data-perm-state", "ignored");
      });
    }

    function paintIgnoredFollowStars() {
      document.querySelectorAll('[data-perm-state="ignored"]').forEach((ignoredEl) => {
        const card = ignoredEl.closest(
          'li[data-testid="room-card"], [data-testid="room-card"], li[class*="roomCard"], li[class*="RoomCard"]'
        );

        if (!card) return;

        card
          .querySelectorAll('[data-testid="follow-star"], .follow_star, [class*="followStar"], [class*="follow_star"]')
          .forEach(paintStar);
      });
    }

    function run() {
      autoIgnoreByDescription();
      paintIgnoredFollowStars();
    }

    let runTimer = 0;
    function scheduleRun() {
      if (runTimer) return;

      runTimer = setTimeout(() => {
        runTimer = 0;
        requestAnimationFrame(run);
      }, 250);
    }

    const obs = new MutationObserver(scheduleRun);

    obs.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-perm-state"]
    });

    bamaChaturbateRuntime.cleanups.push(() => {
      clearTimeout(runTimer);
      obs.disconnect();
    });
    run();

    console.log("[Bama Site Styler] Chaturbate ignored-star helper active", autoIgnoreKeywords);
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
      ensureRootClass();
      ensureStyleTag(SAVED_STYLE_ID);
      ensureStyleTag(PREVIEW_STYLE_ID);

      const data = await getAllData();
      if (isDead) return;

      const siteData = data?.siteData || null;
      const layout = data?.layout || null;

      applySavedLayer(siteData, layout);
      applyBamaFacebookHelpers();
      applyBamaChaturbateHelpers(siteData);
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

    ensureRootClass();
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
