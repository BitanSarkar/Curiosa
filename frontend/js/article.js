/**
 * Scroll progress bar tied to reading position within the article view.
 */
(function () {
  const bar = document.getElementById("scroll-progress-bar");
  if (!bar) return;

  let ticking = false;

  function update() {
    const article = document.getElementById("article");
    const todayVisible = !document.getElementById("view-today").hidden;
    if (!article || !todayVisible) {
      bar.style.width = "0%";
      ticking = false;
      return;
    }
    const rect = article.getBoundingClientRect();
    const total = rect.height - window.innerHeight;
    const scrolled = -rect.top;
    let pct = total > 0 ? (scrolled / total) * 100 : 0;
    pct = Math.max(0, Math.min(100, pct));
    bar.style.width = pct + "%";
    ticking = false;
  }

  function onScroll() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });

  window.CuriosaArticle = { refreshProgress: update };
})();
