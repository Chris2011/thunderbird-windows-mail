/**
 * Mini month: the days slide in from the side of the arrow that was
 * clicked (300 ms, see dock.css).
 */

const ANIMATION_MS = 300;
const installed = new WeakSet<object>();

export function installMonthSlide(win: ChromeWindow | null): void {
  const doc = win?.document;
  if (!doc || installed.has(doc)) return;
  installed.add(doc);
  doc.addEventListener(
    "click",
    (event: Event) => {
      const button = (event.target as Element)?.closest?.(".months-back-button, .months-forward-button");
      const grid = button?.closest("calendar-minimonth")?.querySelector(".minimonth-cal-box");
      if (!grid) return;
      grid.removeAttribute("wm-slide");
      void (grid as HTMLElement).offsetWidth; // restart the animation on quick repeated clicks
      grid.setAttribute("wm-slide", button!.classList.contains("months-back-button") ? "prev" : "next");
      win!.setTimeout(() => grid.removeAttribute("wm-slide"), ANIMATION_MS + 50);
    },
    true,
  );
}
