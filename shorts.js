// The clips shown on the site, in order. The first six fill the row under the headline;
// any more appear in the "More of our work" grid.
//
// Two kinds of entry work, and they can be mixed:
//   { file: "clip-01" }   a video in the clips/ folder. It needs three files there:
//                         clip-01.mp4 (with sound), clip-01-tile.mp4 (small, silent) and clip-01.jpg
//   "https://www.youtube.com/shorts/…"   any YouTube link
// Add label: "Show name" to an entry to caption it, e.g. { file: "clip-01", label: "Show name" }
window.SHORTS = [
  { file: "clip-01" },
  { file: "clip-02" },
  { file: "clip-03" },
  { file: "clip-04" },
  { file: "clip-05" },
  { file: "clip-06" },
  { file: "clip-07" },
  { file: "clip-08" },
  { file: "clip-09" },
];
