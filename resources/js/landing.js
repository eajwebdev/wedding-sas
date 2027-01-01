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
    expand(false);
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

  // Phones: "All" opens the row of events into a grid; choosing one closes it again.
  var pick = page.querySelector(".l-pick"), more = pick.querySelector(".l-more"), stopped = false, onScreen = true;
  var moreText = more.firstElementChild, closedText = moreText.textContent, closedLabel = more.getAttribute("aria-label");
  function expand(open) {
    pick.classList.toggle("open", open);
    more.setAttribute("aria-expanded", String(open));
    more.setAttribute("aria-label", open ? "Show less" : closedLabel);
    moreText.textContent = open ? "Show less" : closedText;
  }
  more.hidden = false;
  more.addEventListener("click", function () {
    var open = !pick.classList.contains("open");
    stopped = true;
    expand(open);
    if (!open) center(chips.querySelector("[aria-current]") || chips.querySelector("a"), false);
  });

  // The closed row slides slowly to the end and back, so people see there are more. The first touch stops it for good.
  var narrow = window.matchMedia("(max-width:639px)"), calm = window.matchMedia("(prefers-reduced-motion:reduce)");
  ["pointerdown", "touchstart", "wheel", "focusin"].forEach(function (type) {
    chips.addEventListener(type, function () { stopped = true; }, { passive: true });
  });
  var at = chips.scrollLeft, way = 1, last = 0, rest = 1500; // rest: milliseconds to wait before moving
  requestAnimationFrame(function step(now) {
    if (stopped || calm.matches) return;
    var passed = last ? Math.min(now - last, 50) : 0, end = chips.scrollWidth - chips.clientWidth;
    last = now;
    if (rest > 0) rest -= passed;
    else if (narrow.matches && end > 0 && onScreen) {
      at += way * passed * 0.022; // 22px a second; kept here because some browsers round scrollLeft
      if (at >= end || at <= 0) { at = Math.max(0, Math.min(end, at)); way = at > 0 ? -1 : 1; rest = 1500; }
      chips.scrollLeft = at;
    }
    requestAnimationFrame(step);
  });

  // The bottom bar shows only while no other "Create yours" button of the page's top or end is on screen.
  if (!("IntersectionObserver" in window)) return;
  var seen = [], spots = all(".l-actions, .l-foot");
  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { seen[spots.indexOf(e.target)] = e.isIntersecting; });
    bar.classList.toggle("shown", !seen[0] && !seen[1] && spots[0].getBoundingClientRect().bottom < 0);
  });
  spots.forEach(function (el) { watch.observe(el); });
  new IntersectionObserver(function (entries) { onScreen = entries[entries.length - 1].isIntersecting; }).observe(chips);
})();
