(() => {
  "use strict";

  const CLASS_NAME = "bama-styler-active";

  let currentRoot = null;
  let classObserver = null;

  function ensureClass() {
    const root = document.documentElement;
    if (!root) return false;

    if (root !== currentRoot) {
      try {
        classObserver?.disconnect();
      } catch {}

      currentRoot = root;

      classObserver = new MutationObserver(() => {
        if (!currentRoot?.isConnected) {
          attachToCurrentRoot();
          return;
        }

        if (!currentRoot.classList.contains(CLASS_NAME)) {
          currentRoot.classList.add(CLASS_NAME);
        }
      });

      try {
        classObserver.observe(currentRoot, {
          attributes: true,
          attributeFilter: ["class"]
        });
      } catch {}
    }

    if (!root.classList.contains(CLASS_NAME)) {
      root.classList.add(CLASS_NAME);
    }

    return true;
  }

  function attachToCurrentRoot() {
    ensureClass();
  }

  const documentObserver = new MutationObserver(() => {
    attachToCurrentRoot();
  });

  try {
    documentObserver.observe(document, {
      childList: true
    });
  } catch {}

  attachToCurrentRoot();

  window.addEventListener("pageshow", attachToCurrentRoot, true);

  document.addEventListener(
    "visibilitychange",
    () => {
      if (!document.hidden) attachToCurrentRoot();
    },
    true
  );
})();
