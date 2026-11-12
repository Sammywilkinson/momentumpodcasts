(function () {
  "use strict";

  var CALENDAR_URL = "https://calendly.com/samuelmomentumpodcasts/call";

  document.getElementById("year").textContent = new Date().getFullYear();

  /* ---------- Clips ---------- */
  function videoId(input) {
    var s = String(input || "").trim();
    var m = s.match(/(?:shorts\/|youtu\.be\/|[?&]v=|embed\/|live\/)([\w-]{11})/);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(s) ? s : null;
  }

  var seen = {};
  var clips = (window.SHORTS || [])
    .map(function (entry) {
      var isObj = entry && typeof entry === "object";
      return { id: videoId(isObj ? entry.url : entry), label: isObj ? entry.label || "" : "" };
    })
    .filter(function (c) {
      if (!c.id || seen[c.id]) return false;
      seen[c.id] = true;
      return true;
    });

  var work = document.getElementById("work");
  var grid = document.getElementById("grid");
  var seeWork = document.getElementById("see-work");
  var player = document.getElementById("player");
  var frame = document.getElementById("frame");

  if (clips.length) {
    work.hidden = false;
    clips.forEach(function (clip, i) {
      var li = document.createElement("li");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "card";
      btn.setAttribute("aria-label", "Play clip " + (i + 1) + (clip.label ? ": " + clip.label : ""));

      var img = document.createElement("img");
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      // Vertical thumbnail first; YouTube serves a tiny grey placeholder when it is missing.
      var fallback = "https://i.ytimg.com/vi/" + clip.id + "/hqdefault.jpg";
      img.addEventListener("load", function () {
        if (img.naturalWidth <= 120 && img.src !== fallback) img.src = fallback;
      });
      img.addEventListener("error", function () {
        if (img.src !== fallback) img.src = fallback;
      });
      img.src = "https://i.ytimg.com/vi/" + clip.id + "/oar2.jpg";
      btn.appendChild(img);

      var play = document.createElement("span");
      play.className = "play";
      play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
      btn.appendChild(play);

      if (clip.label) {
        var label = document.createElement("span");
        label.className = "label";
        label.textContent = clip.label;
        btn.appendChild(label);
      }

      btn.addEventListener("click", function () { openClip(clip, i); });
      li.appendChild(btn);
      grid.appendChild(li);
    });
  } else if (seeWork) {
    seeWork.hidden = true;
  }

  function openClip(clip, i) {
    var iframe = document.createElement("iframe");
    iframe.title = "Clip " + (i + 1) + (clip.label ? ": " + clip.label : "");
    iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    iframe.allowFullscreen = true;
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src =
      "https://www.youtube-nocookie.com/embed/" + clip.id +
      "?autoplay=1&playsinline=1&rel=0&loop=1&playlist=" + clip.id;
    frame.replaceChildren(iframe);
    if (typeof player.showModal === "function") player.showModal();
    else player.setAttribute("open", "");
  }

  function closeClip() {
    if (player.open && typeof player.close === "function") player.close();
    else player.removeAttribute("open");
    frame.replaceChildren();
  }

  document.getElementById("close").addEventListener("click", closeClip);
  // Esc / Android back: stop the video straight away rather than waiting on the close event.
  player.addEventListener("cancel", function () { frame.replaceChildren(); });
  player.addEventListener("close", function () { frame.replaceChildren(); });
  player.addEventListener("click", function (e) {
    if (e.target === player) closeClip(); // click on the backdrop
  });

  /* ---------- Calendar (loaded only when it is about to scroll into view) ---------- */
  var calendar = document.getElementById("calendar");
  var calendarLoaded = false;

  function loadCalendar() {
    if (calendarLoaded) return;
    calendarLoaded = true;
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://assets.calendly.com/assets/external/widget.css";
    document.head.appendChild(css);
    var s = document.createElement("script");
    s.src = "https://assets.calendly.com/assets/external/widget.js";
    s.async = true;
    s.onload = function () {
      if (!window.Calendly) return;
      calendar.replaceChildren();
      calendar.classList.add("is-live");
      window.Calendly.initInlineWidget({ url: CALENDAR_URL, parentElement: calendar });
    };
    document.body.appendChild(s);
  }

  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        io.disconnect();
        loadCalendar();
      }
    }, { rootMargin: "600px 0px" });
    io.observe(calendar);
  } else {
    loadCalendar();
  }
})();
