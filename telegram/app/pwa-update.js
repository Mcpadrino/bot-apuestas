export function registerPwa(button) {
  if (!("serviceWorker" in navigator)) return;
  let alreadyControlled = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (alreadyControlled) location.reload();
    else alreadyControlled = true;
  });
  navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(registration => {
    const offerUpdate = () => { button.hidden = !registration.waiting || !navigator.serviceWorker.controller; };
    offerUpdate();
    button.addEventListener("click", () => {
      registration.waiting?.postMessage({ type: "nexo:activate-update" });
      button.disabled = true;
    });
    registration.addEventListener("updatefound", () => {
      registration.installing?.addEventListener("statechange", offerUpdate);
    });
    let checked = Date.now();
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && Date.now() - checked > 5 * 60 * 1000) {
        checked = Date.now();
        registration.update().catch(() => {});
      }
    });
  }).catch(() => {});
}
