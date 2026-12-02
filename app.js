(function () {
  "use strict";

  // hide_event_type_details keeps the embedded calendar compact (just the date and time picker)
  var CALENDAR_URL = "https://calendly.com/samuelmomentumpodcasts/call?hide_event_type_details=1";
  var MAX_PLAYERS = 10;   // most muted players kept loaded at once
  var YT = "https://www.youtube-nocookie.com";

  document.getElementById("year").textContent = new Date().getFullYear();

  /* ---------- Read the clip list ---------- */
  function videoId(input) {
    var s = String(input || "").trim();
    var m = s.match(/(?:shorts\/|youtu\.be\/|[?&]v=|embed\/|live\/)([\w-]{11})/);
    if (m) return m[1];
    return /^[\w-]{11}$/.test(s) ? s : null;
  }

  // A clip is either a video file in the clips/ folder ({ file: "clip-01" }) or a YouTube link.
  function parseClip(entry) {
    var isObj = entry && typeof entry === "object";
    var label = isObj ? entry.label || "" : "";
    if (isObj && entry.file) {
      var base = "clips/" + String(entry.file).replace(/\.mp4$/i, "");
      return { key: "file:" + base, file: base, label: label };
    }
    var id = videoId(isObj ? entry.url : entry);
    return id ? { key: "yt:" + id, id: id, label: label } : null;
  }

  var seen = {};
  var clips = (window.SHORTS || []).map(parseClip).filter(function (c) {
    if (!c || seen[c.key]) return false;
    seen[c.key] = true;
    return true;
  });

  // Show the clips in a fresh random order on every visit.
  for (var n = clips.length - 1; n > 0; n--) {
    var r = Math.floor(Math.random() * (n + 1));
    var held = clips[n];
    clips[n] = clips[r];
    clips[r] = held;
  }

  var reelSection = document.getElementById("work");
  var reel = document.getElementById("reel");
  var player = document.getElementById("player");
  var frame = document.getElementById("frame");

  // Muted autoplay is skipped for visitors who ask for less motion or less data.
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var autoplay = !reduceMotion && !saveData && "IntersectionObserver" in window;

  var ICONS =
    '<svg class="ico-muted" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M16 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
    '<svg class="ico-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11.5-7z" fill="currentColor"/></svg>';

  /* ---------- Build tiles ---------- */
  var tiles = [];

  function makeTile(clip, i) {
    var el = document.createElement("div");
    el.className = "tile";

    var img = document.createElement("img");
    img.className = "thumb";
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    if (clip.file) {
      img.src = clip.file + ".jpg";
    } else {
      // Vertical thumbnail first; YouTube serves a tiny grey placeholder when it is missing.
      var fallback = "https://i.ytimg.com/vi/" + clip.id + "/hqdefault.jpg";
      img.addEventListener("load", function () {
        if (img.naturalWidth <= 120 && img.src !== fallback) img.src = fallback;
      });
      img.addEventListener("error", function () {
        if (img.src !== fallback) img.src = fallback;
      });
      img.src = "https://i.ytimg.com/vi/" + clip.id + "/oar2.jpg";
    }
    el.appendChild(img);

    var embed = document.createElement("div");
    embed.className = clip.file ? "embed is-file" : "embed";
    el.appendChild(embed);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "tile-btn";
    btn.setAttribute("aria-label", "Play clip " + (i + 1) + " with sound" + (clip.label ? ": " + clip.label : ""));
    btn.innerHTML = '<span class="chip">' + ICONS + "</span>";
    if (clip.label) {
      var label = document.createElement("span");
      label.className = "tile-label";
      label.textContent = clip.label;
      btn.appendChild(label);
    }
    el.appendChild(btn);

    // media is the muted player in the tile: a <video> for files, an <iframe> for YouTube.
    var tile = { clip: clip, index: i, el: el, embed: embed, media: null, inView: false, heard: false, timer: 0, mountedAt: 0 };
    btn.addEventListener("click", function () { openClip(tile); });
    tiles.push(tile);
    return el;
  }

  if (clips.length) {
    reelSection.hidden = false;
    clips.forEach(function (clip, i) { reel.appendChild(makeTile(clip, i)); });
  } else {
    document.querySelectorAll("[data-needs-clips]").forEach(function (a) { a.hidden = true; });
  }

  /* ---------- Reel: start centred, arrows when it overflows ---------- */
  var prev = document.getElementById("reel-prev");
  var next = document.getElementById("reel-next");

  function reelOverflows() { return reel.scrollWidth > reel.clientWidth + 4; }
  function syncReel(center) {
    var over = reelOverflows();
    prev.hidden = next.hidden = !over;
    if (over && center) reel.scrollLeft = (reel.scrollWidth - reel.clientWidth) / 2;
  }
  function nudge(dir) {
    var first = reel.querySelector(".tile");
    var step = first ? first.getBoundingClientRect().width * 2 : 400;
    reel.scrollBy({ left: dir * step, behavior: reduceMotion ? "auto" : "smooth" });
  }
  if (clips.length) {
    syncReel(true);
    window.addEventListener("resize", function () { syncReel(false); });
    prev.addEventListener("click", function () { nudge(-1); });
    next.addEventListener("click", function () { nudge(1); });
  }

  /* ---------- Muted autoplay for the tiles on screen ---------- */
  function send(tile, message) {
    if (tile.media && tile.media.contentWindow) {
      tile.media.contentWindow.postMessage(JSON.stringify(message), YT);
    }
  }
  function setPlaying(tile, shouldPlay) {
    if (!tile.media) return;
    if (tile.clip.file) {
      if (shouldPlay) {
        var p = tile.media.play();
        if (p && p.catch) p.catch(function () {}); // autoplay blocked: the thumbnail and play button stay
      } else {
        tile.media.pause();
      }
    } else {
      send(tile, { event: "command", func: shouldPlay ? "playVideo" : "pauseVideo", args: [] });
    }
  }
  function wanted(tile) { return tile.inView && !player.open && !document.hidden; }

  function mount(tile) {
    if (tile.media) return;
    var loaded = tiles.filter(function (t) { return t.media; });
    if (loaded.length >= MAX_PLAYERS) {
      var spare = loaded
        .filter(function (t) { return !t.inView; })
        .sort(function (a, b) { return a.mountedAt - b.mountedAt; })[0];
      if (!spare) return;
      unmount(spare);
    }
    tile.mountedAt = Date.now();
    if (tile.clip.file) mountFile(tile);
    else mountYouTube(tile);
  }

  function mountFile(tile) {
    var video = document.createElement("video");
    video.muted = true;
    video.defaultMuted = true;
    video.loop = true;
    video.playsInline = true;
    video.setAttribute("muted", "");
    video.setAttribute("playsinline", "");
    video.setAttribute("aria-hidden", "true");
    video.tabIndex = -1;
    video.disablePictureInPicture = true;
    video.preload = "auto";
    video.addEventListener("playing", function () {
      if (tile.media === video) tile.el.classList.add("is-playing");
    });
    video.src = tile.clip.file + "-tile.mp4";
    tile.media = video;
    tile.embed.replaceChildren(video);
    setPlaying(tile, wanted(tile));
  }

  function mountYouTube(tile) {
    var id = tile.clip.id;
    var iframe = document.createElement("iframe");
    iframe.title = "Clip " + (tile.index + 1);
    iframe.tabIndex = -1;
    iframe.setAttribute("aria-hidden", "true");
    iframe.allow = "autoplay; encrypted-media";
    iframe.referrerPolicy = "strict-origin-when-cross-origin";
    iframe.src = YT + "/embed/" + id +
      "?autoplay=1&mute=1&loop=1&playlist=" + id +
      "&controls=0&playsinline=1&rel=0&disablekb=1&fs=0&iv_load_policy=3&enablejsapi=1" +
      "&origin=" + encodeURIComponent(location.origin);
    tile.media = iframe;
    tile.heard = false;
    // Ask the player to report its state, so the thumbnail only gives way once the video is really playing.
    iframe.addEventListener("load", function () {
      var tries = 0;
      clearInterval(tile.timer);
      tile.timer = setInterval(function () {
        if (tile.heard || tile.media !== iframe || ++tries > 40) { clearInterval(tile.timer); return; }
        send(tile, { event: "listening", id: 1, channel: "widget" });
      }, 250);
    });
    tile.embed.replaceChildren(iframe);
  }

  function unmount(tile) {
    clearInterval(tile.timer);
    if (tile.media && tile.clip.file) {
      tile.media.pause();
      tile.media.removeAttribute("src");
      tile.media.load(); // release the download and decoder
    }
    tile.media = null;
    tile.embed.replaceChildren();
    tile.el.classList.remove("is-playing");
  }

  window.addEventListener("message", function (e) {
    if (e.origin !== YT && e.origin !== "https://www.youtube.com") return;
    var tile = null;
    for (var i = 0; i < tiles.length; i++) {
      if (tiles[i].media && tiles[i].media.contentWindow === e.source) { tile = tiles[i]; break; }
    }
    if (!tile) return;
    var data;
    try { data = typeof e.data === "string" ? JSON.parse(e.data) : e.data; } catch (err) { return; }
    if (!data) return;
    if (!tile.heard) {
      tile.heard = true;
      send(tile, { event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" });
    }
    var state = null;
    if (data.event === "onStateChange") state = data.info;
    else if (data.info && typeof data.info.playerState === "number") state = data.info.playerState;
    if (state === 1) {
      tile.el.classList.add("is-playing");
      if (!wanted(tile)) setPlaying(tile, false);
    }
  });

  if (autoplay && clips.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var tile = null;
        for (var i = 0; i < tiles.length; i++) if (tiles[i].el === entry.target) { tile = tiles[i]; break; }
        if (!tile) return;
        tile.inView = entry.isIntersecting && entry.intersectionRatio >= 0.12;
        if (tile.inView && !tile.media) mount(tile);
        else setPlaying(tile, wanted(tile));
      });
    }, { threshold: [0, 0.12, 0.5] });
    tiles.forEach(function (t) { io.observe(t.el); });

    document.addEventListener("visibilitychange", function () {
      tiles.forEach(function (t) { setPlaying(t, wanted(t)); });
    });
  }

  /* ---------- Pop-up player with sound ---------- */
  function openClip(tile) {
    var title = "Clip " + (tile.index + 1) + (tile.clip.label ? ": " + tile.clip.label : "");
    var media;
    if (tile.clip.file) {
      media = document.createElement("video");
      media.controls = true;
      media.autoplay = true;
      media.loop = true;
      media.playsInline = true;
      media.setAttribute("playsinline", "");
      media.setAttribute("aria-label", title);
      media.poster = tile.clip.file + ".jpg";
      media.src = tile.clip.file + ".mp4";
    } else {
      var id = tile.clip.id;
      media = document.createElement("iframe");
      media.title = title;
      media.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      media.allowFullscreen = true;
      media.referrerPolicy = "strict-origin-when-cross-origin";
      media.src = YT + "/embed/" + id + "?autoplay=1&playsinline=1&rel=0&loop=1&playlist=" + id;
    }
    frame.replaceChildren(media);
    if (typeof player.showModal === "function") player.showModal();
    else player.setAttribute("open", "");
    tiles.forEach(function (t) { setPlaying(t, false); });
  }

  function emptyFrame() {
    var v = frame.querySelector("video");
    if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    frame.replaceChildren();
  }
  function afterClose() {
    emptyFrame();
    tiles.forEach(function (t) { setPlaying(t, wanted(t)); });
  }
  function closeClip() {
    if (player.open && typeof player.close === "function") player.close();
    else player.removeAttribute("open");
    afterClose();
  }

  document.getElementById("close").addEventListener("click", closeClip);
  // Esc / Android back: stop the video straight away rather than waiting on the close event.
  player.addEventListener("cancel", emptyFrame);
  player.addEventListener("close", afterClose);
  player.addEventListener("click", function (e) {
    if (e.target === player) closeClip(); // click on the backdrop
  });

  /* ---------- Views: count up once, when the figures scroll into view ---------- */
  var stats = document.getElementById("stats");
  var COUNT_MS = 2000;

  // Written out in full with commas: 512671294 reads "512,671,294".
  function showFigure(stat, value) {
    stat.querySelector(".stat-fig").textContent = Math.floor(value).toLocaleString("en-US");
  }

  // A figure with data-to-max and data-step-max grows on every visit: each page load adds a
  // random amount (at least 1, never more than data-step-max) to the number this browser saw
  // last time. On reaching data-to-max it starts again from data-to. A first visit, or a
  // browser that will not remember, starts somewhere between the two.
  var STAT_KEY = "momentum-views";
  function targetFor(stat) {
    var min = Number(stat.getAttribute("data-to")) || 0;
    var max = Number(stat.getAttribute("data-to-max"));
    var stepMax = Number(stat.getAttribute("data-step-max"));
    if (!(max > min) || !(stepMax > 0)) return min;

    var last = NaN;
    try { last = Number(localStorage.getItem(STAT_KEY)); } catch (e) { /* storage blocked */ }

    var value;
    if (last >= min && last < max) {
      value = last + 1 + Math.floor(Math.random() * stepMax);
      if (value >= max) value = min + (value - max);
    } else {
      value = min + Math.floor(Math.random() * (max - min));
    }
    try { localStorage.setItem(STAT_KEY, String(value)); } catch (e) { /* storage blocked */ }
    return value;
  }

  function countUp(stat, delay) {
    var target = targetFor(stat);
    var start = 0;
    stat.classList.add("is-counting");
    showFigure(stat, 0);
    function step(now) {
      if (!start) start = now + delay;
      var t = Math.min(Math.max((now - start) / COUNT_MS, 0), 1);
      var eased = 1 - Math.pow(1 - t, 4); // quick at first, settling at the end
      if (t < 1) {
        showFigure(stat, target * eased);
        requestAnimationFrame(step);
      } else {
        showFigure(stat, target);
        stat.classList.remove("is-counting");
      }
    }
    requestAnimationFrame(step);
  }

  var animateStats = stats && !reduceMotion && "IntersectionObserver" in window;
  var statsWatched = false;
  if (animateStats) {
    stats.classList.add("is-waiting");
  } else if (stats) {
    // No count-up for this visitor: show each figure's final number straight away.
    stats.querySelectorAll(".stat[data-to]").forEach(function (stat) { showFigure(stat, targetFor(stat)); });
  }

  // The calendar above grows when it loads and pushes the figures down the page, so watching
  // starts only once it has settled. Otherwise the count could run before it is on screen.
  function watchStats() {
    if (!animateStats || statsWatched) return;
    statsWatched = true;
    var statsIo = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      statsIo.disconnect();
      stats.classList.replace("is-waiting", "is-in");
      // Only figures with data-to count; the rest simply fade in with the section.
      stats.querySelectorAll(".stat[data-to]").forEach(function (stat, i) { countUp(stat, i * 140); });
    }, { threshold: 0.45 });
    statsIo.observe(stats);
  }
  setTimeout(watchStats, 5000); // in case the calendar never loads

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
      if (window.Calendly) {
        calendar.replaceChildren();
        calendar.classList.add("is-live");
        window.Calendly.initInlineWidget({ url: CALENDAR_URL, parentElement: calendar });
      }
      watchStats();
    };
    s.onerror = watchStats;
    document.body.appendChild(s);
  }

  if ("IntersectionObserver" in window) {
    var calIo = new IntersectionObserver(function (entries) {
      if (entries.some(function (e) { return e.isIntersecting; })) {
        calIo.disconnect();
        loadCalendar();
      }
    }, { rootMargin: "600px 0px" });
    calIo.observe(calendar);
  } else {
    loadCalendar();
  }
})();
