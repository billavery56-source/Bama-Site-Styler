(() => {
  "use strict";

  if (globalThis.__BAMA_SITE_STYLER_NATIVE_CONTEXT_MENU__) return;
  globalThis.__BAMA_SITE_STYLER_NATIVE_CONTEXT_MENU__ = true;

  const options = { capture: true, passive: true };

  /*________________________________________________________________________________________________________________________________________*/
  /* mark: SITE MENU OVERRIDE */

  function allowSiteMenu(event)
  {
    return event.shiftKey === true;
  }

  /*________________________________________________________________________________________________________________________________________*/
  /* mark: RIGHT BUTTON CHECK */

  function isRightButton(event)
  {
    return typeof event.button === "number" && event.button === 2;
  }

  /*________________________________________________________________________________________________________________________________________*/
  /* mark: BLOCK SITE RIGHT-MOUSE HANDLERS */

  function blockSiteRightMouseHandler(event)
  {
    if (allowSiteMenu(event)) return;
    if (!isRightButton(event)) return;

    // Keep Chrome's default action alive; only stop page JavaScript.
    event.stopImmediatePropagation();
  }

  /*________________________________________________________________________________________________________________________________________*/
  /* mark: RESTORE BROWSER CONTEXT MENU */

  function restoreBrowserContextMenu(event)
  {
    if (allowSiteMenu(event)) return;

    // IMPORTANT: never preventDefault() here.
    // Stopping page handlers while leaving the default untouched lets
    // Chrome display its normal right-click menu, including Inspect.
    event.stopImmediatePropagation();
  }

  /*________________________________________________________________________________________________________________________________________*/
  /* mark: INSTALL GLOBAL RIGHT-CLICK PROTECTION */

  function installGlobalRightClickProtection()
  {
    window.addEventListener("pointerdown", blockSiteRightMouseHandler, options);
    window.addEventListener("mousedown", blockSiteRightMouseHandler, options);
    window.addEventListener("pointerup", blockSiteRightMouseHandler, options);
    window.addEventListener("mouseup", blockSiteRightMouseHandler, options);
    window.addEventListener("auxclick", blockSiteRightMouseHandler, options);
    window.addEventListener("contextmenu", restoreBrowserContextMenu, options);
  }

  installGlobalRightClickProtection();
})();
