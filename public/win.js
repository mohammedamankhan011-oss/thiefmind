/* Windows on top of a page: the short video, "How we decided" and the help chat.
   Each open window has its own step in the browser's history, so Back closes the window and the person stays on the page. */
export const inWindow = () => Boolean(history.state?.win);

export function openWindow(d) {
  if (d.open) return;
  if (!d.dataset.back) {
    d.dataset.back = "yes";
    // Closed with a button, the Esc key or a tap outside: take the window's step out of the history too.
    d.addEventListener("close", () => { d.querySelector("video")?.pause(); if (history.state?.win === d.id) history.back(); });
  }
  // After Forward or a reload, the page can be on the step of a window that is closed. Use that step again.
  const at = history.state?.win, unused = at && !document.getElementById(at)?.open;
  d.showModal();
  history[unused ? "replaceState" : "pushState"]({ win: d.id }, "");
}
/** The page changes while a window stays open: the new page goes under the window, after the page before it. */
export function changeUnder(d, hash, show) {
  history.replaceState(null, "", hash);
  show();
  history.pushState({ win: d.id }, "");
}
/** Back was pressed: close every window that does not belong to this step. */
export function closeOnBack() { for (const d of document.querySelectorAll("dialog[open]")) if (d.id !== history.state?.win) d.close(); }
