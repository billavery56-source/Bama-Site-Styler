/* =========================================================
   BAMA SITE STYLER
   Safe DevTools Freeze

   Ctrl+Shift+H
     - Creates an inspectable COPY of the open dropdown
     - Does NOT move/change React's real DOM
     - Keeps JavaScript and Instant Preview running
     - Press again to remove the frozen copy

   DevTools search:
     bss-freeze
   ========================================================= */

async function getActiveWebTab() {
  const win = await chrome.windows.getLastFocused({
    populate: true,
    windowTypes: ["normal"]
  });

  const tab = win?.tabs?.find(t => t.active);

  return (
    tab?.id &&
    /^https?:\/\//i.test(String(tab.url || ""))
  )
    ? tab
    : null;
}


function toggleSafeDevToolsFreeze() {
  const ROOT_ID = "bss-freeze";

  const FROZEN_ATTR =
    "data-bss-devtools-frozen";

  const BADGE_ID =
    "bss-freeze-message";


  /* -------------------------------------------------------
     Status message
     ------------------------------------------------------- */

  function show(message, good = true) {
    document.getElementById(BADGE_ID)?.remove();

    const badge =
      document.createElement("div");

    badge.id = BADGE_ID;
    badge.textContent = message;

    badge.style.cssText = `
      position: fixed !important;
      right: 18px !important;
      bottom: 18px !important;
      z-index: 2147483647 !important;

      padding: 10px 14px !important;

      background: #151515 !important;
      color: ${good ? "#7CFC00" : "#ff6666"} !important;

      border: 2px solid currentColor !important;
      border-radius: 8px !important;

      box-shadow: 0 5px 20px #000a !important;

      font: 700 14px Arial, sans-serif !important;

      pointer-events: none !important;
    `;

    (
      document.body ||
      document.documentElement
    ).appendChild(badge);

    setTimeout(
      () => {
        try {
          badge.remove();
        } catch {}
      },
      2600
    );
  }


  /* -------------------------------------------------------
     Ctrl+Shift+H again = remove frozen copy
     ------------------------------------------------------- */

  const existing =
    document.getElementById(ROOT_ID);

  if (existing) {
    existing.remove();

    show(
      "Bama Freeze: OFF",
      false
    );

    return {
      frozen: false
    };
  }


  /* -------------------------------------------------------
     Find visible floating UI under mouse
     ------------------------------------------------------- */

  function visible(el) {
    if (!(el instanceof Element)) {
      return false;
    }

    if (
      el === document.body ||
      el === document.documentElement
    ) {
      return false;
    }

    if (
      [
        "VIDEO",
        "AUDIO",
        "CANVAS",
        "IFRAME"
      ].includes(el.tagName)
    ) {
      return false;
    }

    const style =
      getComputedStyle(el);

    const rect =
      el.getBoundingClientRect();

    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      Number(style.opacity || 1) > 0.01 &&
      rect.width > 2 &&
      rect.height > 2
    );
  }


  function score(el) {
    if (!visible(el)) {
      return -999999;
    }

    const style =
      getComputedStyle(el);

    const rect =
      el.getBoundingClientRect();

    let points = 0;


    if (style.position === "fixed") {
      points += 130;
    } else if (
      style.position === "absolute"
    ) {
      points += 110;
    } else if (
      style.position === "sticky"
    ) {
      points += 25;
    }


    const z =
      parseInt(style.zIndex, 10);

    if (
      Number.isFinite(z) &&
      z > 0
    ) {
      points += 35;
    }


    const role =
      String(
        el.getAttribute("role") || ""
      ).toLowerCase();


    if (
      [
        "menu",
        "listbox",
        "dialog",
        "tooltip",
        "tree",
        "grid"
      ].includes(role)
    ) {
      points += 70;
    }


    if (
      el.hasAttribute("popover") ||
      el.hasAttribute("aria-modal") ||
      el.hasAttribute(
        "data-popper-placement"
      ) ||
      el.getAttribute(
        "data-state"
      ) === "open"
    ) {
      points += 55;
    }


    if (
      rect.width >= 150 &&
      rect.height >= 50
    ) {
      points += 30;
    }


    if (el.children.length >= 3) {
      points += 20;
    }


    if (el.children.length >= 8) {
      points += 10;
    }


    const ratio =
      (
        rect.width *
        rect.height
      ) /
      Math.max(
        1,
        innerWidth * innerHeight
      );


    if (ratio > 0.75) {
      points -= 250;
    }


    return points;
  }


  /*
   * :hover = whatever is underneath your mouse
   * at the instant Ctrl+Shift+H is pressed.
   */

  const hovered =
    Array.from(
      document.querySelectorAll(":hover")
    ).filter(visible);


  let target = null;
  let best = -999999;


  for (const candidate of hovered) {
    const candidateScore =
      score(candidate);

    if (candidateScore >= best) {
      best =
        candidateScore;

      target =
        candidate;
    }
  }


  if (!(target instanceof Element)) {
    show(
      "Nothing found to freeze",
      false
    );

    return {
      frozen: false
    };
  }


  /* -------------------------------------------------------
     Capture its current position
     ------------------------------------------------------- */

  const rect =
    target.getBoundingClientRect();

  const computed =
    getComputedStyle(target);


  /* -------------------------------------------------------
     Build frozen container
     ------------------------------------------------------- */

  const root =
    document.createElement("div");

  root.id = ROOT_ID;

  root.setAttribute(
    "data-bss-freeze-root",
    "true"
  );


  root.style.cssText = `
    position: fixed !important;

    left: ${rect.left}px !important;
    top: ${rect.top}px !important;

    width: ${rect.width}px !important;
    height: ${rect.height}px !important;

    margin: 0 !important;
    padding: 0 !important;

    border: 0 !important;

    overflow: visible !important;

    z-index: 2147483646 !important;

    pointer-events: none !important;
  `;


  /* -------------------------------------------------------
     Clone the HTML.

     IMPORTANT:
     We do NOT move or modify the real website element.
     ------------------------------------------------------- */

  const copy =
    target.cloneNode(true);


  copy.setAttribute(
    FROZEN_ATTR,
    "true"
  );


  /*
   * Keep its original IDs/classes/data attributes so
   * DevTools shows useful selectors and Bama Site Styler's
   * CSS can still style the frozen copy.
   */


  copy.style.setProperty(
    "position",
    "relative",
    "important"
  );


  copy.style.setProperty(
    "left",
    "0",
    "important"
  );


  copy.style.setProperty(
    "top",
    "0",
    "important"
  );


  copy.style.setProperty(
    "right",
    "auto",
    "important"
  );


  copy.style.setProperty(
    "bottom",
    "auto",
    "important"
  );


  copy.style.setProperty(
    "width",
    `${rect.width}px`,
    "important"
  );


  copy.style.setProperty(
    "min-width",
    `${rect.width}px`,
    "important"
  );


  copy.style.setProperty(
    "height",
    `${rect.height}px`,
    "important"
  );


  copy.style.setProperty(
    "margin",
    "0",
    "important"
  );


  copy.style.setProperty(
    "display",
    computed.display === "none"
      ? "block"
      : computed.display,
    "important"
  );


  copy.style.setProperty(
    "visibility",
    "visible",
    "important"
  );


  copy.style.setProperty(
    "opacity",
    "1",
    "important"
  );


  copy.style.setProperty(
    "transform",
    "none",
    "important"
  );


  copy.style.setProperty(
    "transition",
    "none",
    "important"
  );


  copy.style.setProperty(
    "animation",
    "none",
    "important"
  );


  /*
   * VERY IMPORTANT:
   *
   * The frozen copy can never steal your mouse.
   */

  copy.style.setProperty(
    "pointer-events",
    "none",
    "important"
  );


  copy.removeAttribute("hidden");


  if (
    copy.getAttribute(
      "aria-hidden"
    ) === "true"
  ) {
    copy.setAttribute(
      "aria-hidden",
      "false"
    );
  }


  root.appendChild(copy);


  (
    document.body ||
    document.documentElement
  ).appendChild(root);


  /* -------------------------------------------------------
     Friendly label
     ------------------------------------------------------- */

  let label =
    target.tagName.toLowerCase();


  if (target.id) {
    label +=
      `#${target.id}`;
  } else if (
    target.classList.length
  ) {
    label +=
      "." +
      Array.from(
        target.classList
      )
        .slice(0, 3)
        .join(".");
  }


  show(
    `Frozen — DevTools Ctrl+F → bss-freeze`
  );


  return {
    frozen: true,
    label
  };
}


/* =========================================================
   CHROME SHORTCUT
   ========================================================= */

chrome.commands.onCommand.addListener(
  async command => {

    if (
      command !==
      "bss-devtools-freeze"
    ) {
      return;
    }


    try {
      const tab =
        await getActiveWebTab();


      if (!tab) {
        throw new Error(
          "No active normal webpage found."
        );
      }


      const result =
        await chrome.scripting.executeScript({
          target: {
            tabId: tab.id
          },

          world: "MAIN",

          func:
            toggleSafeDevToolsFreeze
        });


      console.log(
        "Bama Safe Freeze:",
        result?.[0]?.result
      );

    } catch (error) {
      console.error(
        "Bama DevTools Freeze ERROR:",
        error
      );
    }
  }
);

/* =========================================================
   SITE SCRIPT ENGINE - MV3 / CSP SAFE
   ---------------------------------------------------------
   Site Script source is user-provided JavaScript. MV3 blocks
   eval() / new Function() in extension and page contexts.

   chrome.userScripts is the Chrome API specifically intended
   for executing user-provided code. USER_SCRIPT world is also
   exempt from the host page's Content Security Policy.
   ========================================================= */

const BSS_USER_SCRIPT_WORLD_ID = "bama-site-styler";

function bssNormalizeRuntimeKey(value) {
  const raw = String(value || "saved").toLowerCase();
  return raw === "preview" ? "preview" : "saved";
}

function bssRuntimeGlobalKey(runtimeKey) {
  return `__BAMA_SITE_STYLER_${bssNormalizeRuntimeKey(runtimeKey).toUpperCase()}_RUNTIME__`;
}

function bssBuildCleanupCode(runtimeKey) {
  const globalKey = JSON.stringify(bssRuntimeGlobalKey(runtimeKey));

  return `(() => {
    const key = ${globalKey};
    const runtime = globalThis[key];
    if (!runtime) return;

    try {
      if (typeof runtime.cleanup === "function") runtime.cleanup();
    } catch (error) {
      console.error("[Bama Site Styler] Site Script cleanup error:", error);
    }

    try { delete globalThis[key]; } catch { globalThis[key] = null; }
  })();`;
}

function bssBuildSiteScriptCode({ source, runtimeKey, useDollar, watchDom }) {
  const globalKey = JSON.stringify(bssRuntimeGlobalKey(runtimeKey));
  const userSource = String(source || "");
  const dollarEnabled = useDollar !== false ? "true" : "false";
  const watchEnabled = watchDom !== false ? "true" : "false";

  return `(() => {
    const RUNTIME_KEY = ${globalKey};
    const USE_DOLLAR = ${dollarEnabled};
    const WATCH_DOM = ${watchEnabled};

    const NativeMutationObserver = globalThis.MutationObserver;
    const nativeSetTimeout = globalThis.setTimeout.bind(globalThis);
    const nativeClearTimeout = globalThis.clearTimeout.bind(globalThis);

    const previous = globalThis[RUNTIME_KEY];
    if (previous && typeof previous.cleanup === "function") {
      try { previous.cleanup(); } catch {}
    }

    const runtime = {
      cleanups: [],
      userObservers: new Set(),
      outerObserver: null,
      rerunTimer: null,
      stopped: false,
      cleanup: null
    };

    globalThis[RUNTIME_KEY] = runtime;

    function toElements(input, context = document) {
      if (input == null) return [];

      if (typeof input === "string") {
        try {
          return Array.from((context || document).querySelectorAll(input));
        } catch {
          return [];
        }
      }

      if (input instanceof Element || input === window || input === document) {
        return [input];
      }

      if (Array.isArray(input)) {
        return input.flatMap(item => toElements(item, context));
      }

      if (typeof input.length === "number") {
        return Array.from(input).flatMap(item => toElements(item, context));
      }

      return [];
    }

    function setStyleValue(el, prop, value, priority = "") {
      if (!(el instanceof Element) || !prop) return;

      const raw = String(value ?? "");
      const hasImportant = /\\s*!important\\s*$/i.test(raw);
      const finalValue = raw.replace(/\\s*!important\\s*$/i, "").trim();
      const finalPriority = priority || (hasImportant ? "important" : "");

      el.style.setProperty(prop, finalValue, finalPriority);
    }

    function rememberCleanup(fn) {
      if (typeof fn === "function") runtime.cleanups.push(fn);
      return fn;
    }

    class TrackedMutationObserver {
      constructor(callback) {
        if (typeof callback !== "function") {
          throw new TypeError("MutationObserver callback must be a function");
        }

        this._inner = new NativeMutationObserver((records) => {
          callback(records, this);
        });

        runtime.userObservers.add(this);
      }

      observe(target, options) {
        return this._inner.observe(target, options);
      }

      disconnect() {
        return this._inner.disconnect();
      }

      takeRecords() {
        return this._inner.takeRecords();
      }
    }

    function cleanupUserRun() {
      for (const observer of Array.from(runtime.userObservers)) {
        try { observer.disconnect(); } catch {}
      }
      runtime.userObservers.clear();

      const cleanups = runtime.cleanups.splice(0);
      for (const fn of cleanups.reverse()) {
        try { fn(); } catch {}
      }
    }

    function makeCollection(elements) {
      const collection = {
        elements,
        length: elements.length,

        each(fn) {
          elements.forEach((el, index) => fn.call(el, index, el));
          return collection;
        },

        css(name, value, priority) {
          if (typeof name === "object" && name) {
            Object.entries(name).forEach(([prop, propValue]) => {
              elements.forEach(el => setStyleValue(el, prop, propValue, priority));
            });
            return collection;
          }

          if (value === undefined) {
            const el = elements[0];
            return el instanceof Element
              ? getComputedStyle(el).getPropertyValue(name)
              : "";
          }

          elements.forEach(el => setStyleValue(el, name, value, priority));
          return collection;
        },

        attr(name, value) {
          if (value === undefined) {
            return elements[0]?.getAttribute?.(name) ?? null;
          }

          elements.forEach(el => {
            if (el instanceof Element) el.setAttribute(name, value);
          });

          return collection;
        },

        removeAttr(name) {
          elements.forEach(el => {
            if (el instanceof Element) el.removeAttribute(name);
          });
          return collection;
        },

        addClass(className) {
          const names = String(className).split(/\\s+/).filter(Boolean);
          elements.forEach(el => {
            if (el instanceof Element) el.classList.add(...names);
          });
          return collection;
        },

        removeClass(className) {
          const names = String(className).split(/\\s+/).filter(Boolean);
          elements.forEach(el => {
            if (el instanceof Element) el.classList.remove(...names);
          });
          return collection;
        },

        toggleClass(className, force) {
          elements.forEach(el => {
            if (el instanceof Element) el.classList.toggle(className, force);
          });
          return collection;
        },

        text(value) {
          if (value === undefined) {
            return elements.map(el => el.textContent || "").join("");
          }

          elements.forEach(el => {
            el.textContent = value;
          });

          return collection;
        },

        html(value) {
          if (value === undefined) return elements[0]?.innerHTML ?? "";

          elements.forEach(el => {
            if (el instanceof Element) el.innerHTML = value;
          });

          return collection;
        },

        find(selector) {
          return makeCollection(elements.flatMap(el => toElements(selector, el)));
        },

        parent() {
          return makeCollection(elements.map(el => el.parentElement).filter(Boolean));
        },

        children(selector = "") {
          const children = elements.flatMap(el => Array.from(el.children || []));
          if (!selector) return makeCollection(children);
          return makeCollection(children.filter(el => el.matches?.(selector)));
        },

        closest(selector) {
          return makeCollection(elements.map(el => el.closest?.(selector)).filter(Boolean));
        },

        on(type, handler, options) {
          elements.forEach(el => {
            el.addEventListener(type, handler, options);
            rememberCleanup(() => el.removeEventListener(type, handler, options));
          });
          return collection;
        },

        off(type, handler, options) {
          elements.forEach(el => el.removeEventListener(type, handler, options));
          return collection;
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

      return collection;
    }

    function makeDollar() {
      const dollar = function(selector, context) {
        return makeCollection(toElements(selector, context));
      };

      dollar.all = selector => Array.from(document.querySelectorAll(selector));
      dollar.one = selector => document.querySelector(selector);
      dollar.ready = fn => {
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", fn, { once: true });
          rememberCleanup(() => document.removeEventListener("DOMContentLoaded", fn));
        } else {
          fn();
        }
      };

      return dollar;
    }

    const dollarHelper = makeDollar();

    const api = {
      $: dollarHelper,
      $$: selector => Array.from(document.querySelectorAll(selector)),
      one: selector => document.querySelector(selector),
      all: selector => Array.from(document.querySelectorAll(selector)),

      setStyle(el, prop, value, priority = "") {
        setStyleValue(el, prop, value, priority);
      },

      setStyles(target, styles, priority = "") {
        toElements(target).forEach(el => {
          Object.entries(styles || {}).forEach(([prop, value]) => {
            setStyleValue(el, prop, value, priority);
          });
        });
      },

      observe(callback, options = {}) {
        const observer = new TrackedMutationObserver(mutations => callback(mutations));
        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: false,
          ...options
        });
        return observer;
      },

      on(target, type, handler, options) {
        const nodes = toElements(target);
        nodes.forEach(node => {
          node.addEventListener(type, handler, options);
          rememberCleanup(() => node.removeEventListener(type, handler, options));
        });
      },

      off(target, type, handler, options) {
        toElements(target).forEach(node => {
          node.removeEventListener(type, handler, options);
        });
      },

      waitFor(selector, callback, options = {}) {
        const existing = document.querySelector(selector);
        if (existing) {
          callback(existing);
          if (options.once !== false) return null;
        }

        const observer = new TrackedMutationObserver(() => {
          const found = document.querySelector(selector);
          if (!found) return;
          callback(found);
          if (options.once !== false) observer.disconnect();
        });

        observer.observe(document.documentElement, {
          subtree: true,
          childList: true,
          attributes: !!options.attributes
        });

        return observer;
      },

      log(...args) {
        console.log("[BSS Site Script]", ...args);
      },

      cleanup(fn) {
        rememberCleanup(fn);
      }
    };

    const $ = USE_DOLLAR ? dollarHelper : undefined;
    const $$ = api.$$;

    function armDomWatcher() {
      if (!WATCH_DOM || runtime.stopped || !document.documentElement) return;

      if (!runtime.outerObserver) {
        runtime.outerObserver = new NativeMutationObserver(() => {
          if (runtime.stopped) return;

          if (runtime.rerunTimer) {
            nativeClearTimeout(runtime.rerunTimer);
          }

          runtime.rerunTimer = nativeSetTimeout(() => {
            runtime.rerunTimer = null;
            runUserSource();
          }, 120);
        });
      }

      runtime.outerObserver.observe(document.documentElement, {
        subtree: true,
        childList: true,
        attributes: true
      });
    }

    function runUserSource() {
      if (runtime.stopped) return;

      if (runtime.outerObserver) {
        try { runtime.outerObserver.disconnect(); } catch {}
      }

      cleanupUserRun();

      try {
        (function($, $$, api, MutationObserver) {
${userSource}
        }).call(globalThis, $, $$, api, TrackedMutationObserver);
      } catch (error) {
        console.error("[Bama Site Styler] Site Script error:", error);
      } finally {
        armDomWatcher();
      }
    }

    runtime.cleanup = () => {
      if (runtime.stopped) return;
      runtime.stopped = true;

      if (runtime.rerunTimer) {
        nativeClearTimeout(runtime.rerunTimer);
        runtime.rerunTimer = null;
      }

      if (runtime.outerObserver) {
        try { runtime.outerObserver.disconnect(); } catch {}
      }

      cleanupUserRun();
    };

    runUserSource();
  })();
  //# sourceURL=bama-site-styler-${bssNormalizeRuntimeKey(runtimeKey)}.user.js`;
}

/*________________________________________________________________________________________________________________________________________*/
/* mark: TRANSIENT USER SCRIPT FRAME ERRORS */

function bssIsTransientFrameGoneError(error) {
  const message = String(error?.message || error || "").toLowerCase();

  return (
    /frame with id \d+ was removed/.test(message) ||
    /no frame with id \d+/.test(message) ||
    message.includes("frame was removed") ||
    message.includes("the frame was removed") ||
    message.includes("tab was closed") ||
    message.includes("no tab with id")
  );
}


/*________________________________________________________________________________________________________________________________________*/
/* mark: EXECUTE USER SCRIPT FOR SENDER */

async function bssExecuteUserScriptForSender(sender, payload) {
  const tabId = sender?.tab?.id;
  if (!tabId) {
    throw new Error("No sender tab was available for Site Script execution.");
  }

  if (!chrome.userScripts || typeof chrome.userScripts.execute !== "function") {
    const error = new Error(
      "Chrome User Scripts are not enabled for Bama Site Styler. Open chrome://extensions, open Bama Site Styler Details, and enable Allow User Scripts."
    );
    error.code = "BSS_USER_SCRIPTS_DISABLED";
    throw error;
  }

  const frameId = Number.isInteger(sender?.frameId) ? sender.frameId : 0;
  const runtimeKey = bssNormalizeRuntimeKey(payload?.runtimeKey);
  const action = payload?.action === "cleanup" ? "cleanup" : "run";

  const code = action === "cleanup"
    ? bssBuildCleanupCode(runtimeKey)
    : bssBuildSiteScriptCode({
        source: payload?.source,
        runtimeKey,
        useDollar: payload?.useDollar,
        watchDom: payload?.watchDom
      });

  return chrome.userScripts.execute({
    target: {
      tabId,
      frameIds: [frameId]
    },
    world: "USER_SCRIPT",
    worldId: BSS_USER_SCRIPT_WORLD_ID,
    injectImmediately: true,
    js: [{ code }]
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "BSS_USER_SCRIPT") return false;

  (async () => {
    try {
      const results = await bssExecuteUserScriptForSender(sender, message);
      const injectionError = results?.find?.(item => item?.error)?.error;

      if (injectionError) {
        sendResponse({
          ok: false,
          error: "BSS_USER_SCRIPT_EXECUTION_FAILED",
          message: String(injectionError)
        });
        return;
      }

      sendResponse({ ok: true });
    } catch (error) {
      const messageText = String(error?.message || error || "Site Script execution failed.");

      // Normal navigation can destroy the sender frame after its message is
      // received but before chrome.userScripts.execute() runs. The replacement
      // document gets its own content-script pass, so this is not a real BSS
      // failure and should not be recorded on chrome://extensions/errors.
      if (bssIsTransientFrameGoneError(error)) {
        sendResponse({
          ok: true,
          ignored: true,
          reason: "frame-gone"
        });
        return;
      }

      const disabled =
        error?.code === "BSS_USER_SCRIPTS_DISABLED" ||
        /allow user scripts|userScripts|user scripts/i.test(messageText);

      console.error("[Bama Site Styler] Site Script engine error:", error);

      sendResponse({
        ok: false,
        error: disabled ? "BSS_USER_SCRIPTS_DISABLED" : "BSS_USER_SCRIPT_EXECUTION_FAILED",
        message: messageText
      });
    }
  })();

  return true;
});

