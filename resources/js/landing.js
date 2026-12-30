// The home page's only script, printed inside the page by views/landing.blade.php (not built by Vite, so keep the syntax plain).
// Without it the event buttons are ordinary links and the bottom bar stays hidden.
(function () {
  var page = document.querySelector(".landing"), chips = page.querySelector(".l-chips"), bar = document.getElementById("l-bar");
  var all = function (selector) { return Array.prototype.slice.call(page.querySelectorAll(selector)); };

  // Preview another event without loading the page again.
  chips.addEventListener("click", function (ev) {
    var chip = ev.target.closest("a");
    if (!chip || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    var d = chip.dataset;
    all(".l-chips a").forEach(function (a) { if (a === chip) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
    page.style.cssText = d.style;
    all(".l-phone").forEach(function (phone) { phone.hidden = phone.id !== "l-phone-" + d.event; });
    var noun = document.getElementById("l-noun"), fresh = noun.cloneNode(false); // a new element plays its entrance
    fresh.textContent = d.noun;
    fresh.className = "swap";
    noun.parentNode.replaceChild(fresh, noun);
    document.getElementById("l-sale").textContent = d.sale;
    document.getElementById("l-bar-label").textContent = d.label;
    all("[data-create]").forEach(function (a) { a.href = "/create?event=" + d.event; });
    page.querySelector("[data-sample]").href = "/samples/" + d.event;
    var color = document.querySelector("meta[name=theme-color]");
    if (color) color.content = d.bg;
    center(chip, true);
    // Coming back from a sample shows the same event. Ad tags in the address (fbclid, utm_…) stay.
    try { var url = new URL(location.href); url.searchParams.set("event", d.event); history.replaceState(null, "", url); } catch (e) {}
  });

  function center(chip, smooth) {
    var left = chip.offsetLeft - (chips.clientWidth - chip.offsetWidth) / 2;
    try { chips.scrollTo({ left: left, behavior: smooth ? "smooth" : "auto" }); } catch (e) { chips.scrollLeft = left; }
  }
  var current = chips.querySelector("[aria-current]");
  if (current && current !== chips.querySelector("a")) center(current, false);

  // The bottom bar shows only while no other "Create yours" button of the page's top or end is on screen.
  if (!("IntersectionObserver" in window)) return;
  var seen = [], spots = all(".l-actions, .l-foot");
  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { seen[spots.indexOf(e.target)] = e.isIntersecting; });
    bar.classList.toggle("shown", !seen[0] && !seen[1] && spots[0].getBoundingClientRect().bottom < 0);
  });
  spots.forEach(function (el) { watch.observe(el); });
})();
