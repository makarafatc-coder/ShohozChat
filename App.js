/* ============================================================
   ClipVault Pro — app.js (Demo-friendly fix)
   ============================================================
   Fix summary:
   - In demo / no-API mode, all download rows (720p, 1080p, 4K,
     MP3 128/320) stay CLICKABLE and testable.
   - Video preview + audio preview keep the honest "connect API"
     notice — no fake streams.
   - 720p and MP3 trigger download immediately (no ad).
   - 1080p & 4K open the strict non-skippable 5–10s ad gate.
   - A clear status note tells the user the file URL isn't real
     yet and how to fix it.
   ============================================================ */

/* ------------------------------------------------------------
   CONFIG
------------------------------------------------------------ */
const MEDIA_API_ENDPOINT = ""; // e.g. "https://api.yourdomain.com/extract"

const adConfig = {
  adVideoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  durationSeconds: 8,
  sponsorTitle: "NordVPN",
  sponsorTagline: "Secure, private downloads on every device.",
  ctaText: "Visit sponsor →",
  ctaUrl: "#"
};

const adsConfig = {
  showPlaceholders: true,
  topBannerHtml: "",
  bottomBannerHtml: "",
  sponsor: {
    enabled: true,
    name: "NordVPN",
    tagline: "Keep your downloads private. 3,000+ servers, one tap away.",
    icon: "🛡️",
    ctaText: "Get 70% off →",
    ctaUrl: "#",
    badge: "Sponsored"
  }
};

/* ------------------------------------------------------------
   CONSTANTS
------------------------------------------------------------ */
const PLATFORMS = [
  { id:"facebook",  label:"Facebook",  color:"#1877F2", hosts:["facebook.com","fb.watch","fb.com","m.facebook.com"] },
  { id:"instagram", label:"Instagram", color:"#E1306C", hosts:["instagram.com","instagr.am","ig.me"] },
  { id:"pinterest", label:"Pinterest", color:"#E60023", hosts:["pinterest.com","pin.it","pinterest.co.uk"] },
  { id:"tiktok",    label:"TikTok",    color:"#0F172A", hosts:["tiktok.com","vm.tiktok.com","vt.tiktok.com"] }
];

const SAMPLE_URLS = {
  facebook:  "https://www.facebook.com/watch/?v=109834726154823",
  instagram: "https://www.instagram.com/reel/CxYzAbCdEfG/",
  pinterest: "https://www.pinterest.com/pin/982736451029384756/",
  tiktok:    "https://www.tiktok.com/@creator/video/7304829173654829102"
};

const HISTORY_KEY = "cv-history";
const HISTORY_MAX = 12;

/* ------------------------------------------------------------
   HELPERS
------------------------------------------------------------ */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (str = "") => String(str).replace(/[&<>"']/g, c => (
  { "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]
));

function toast(msg, ms = 2600) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove("show"), ms);
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function estimateSize(sec, kbps) {
  const mb = (sec * kbps) / 8 / 1024;
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(mb * 1024)} KB`;
}

function detectPlatform(raw) {
  let url;
  try { url = new URL(raw.trim()); } catch { return null; }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  return PLATFORMS.find(p => p.hosts.some(h => host === h || host.endsWith("." + h))) || null;
}

/* ------------------------------------------------------------
   FETCH — the only place that talks to the API
------------------------------------------------------------ */
async function fetchMediaFromLink(url) {
  const platform = detectPlatform(url);
  if (!platform) throw new Error("UNSUPPORTED");

  // --- Demo / preview mode ---
  if (!MEDIA_API_ENDPOINT) {
    await new Promise(r => setTimeout(r, 700)); // simulate network
    return buildDemoMedia(url, platform);
  }

  // --- Real API mode ---
  const res = await fetch(
    `${MEDIA_API_ENDPOINT}?url=${encodeURIComponent(url)}`,
    { headers: { Accept: "application/json" } }
  );
  if (!res.ok) throw new Error(`API responded ${res.status}`);
  const data = await res.json();
  return normalizeMedia(data, url, platform);
}

function normalizeMedia(data, url, platform) {
  const rawFormats = Array.isArray(data.formats) ? data.formats : [];

  const video = rawFormats
    .filter(f => (f.kind || "video") === "video")
    .map(f => ({
      id: String(f.id || f.quality || "720"),
      label: f.label || `${f.id || 720}p`,
      sub: `${(f.ext || "mp4").toUpperCase()} • ${f.size || "—"}`,
      url: f.url || "",
      free: !!f.free || String(f.id) === "720",
      available: f.available !== false
    }));

  const audio = rawFormats
    .filter(f => f.kind === "audio")
    .map(f => ({
      id: String(f.id || f.bitrate || "128"),
      label: f.label || `MP3 ${f.id || 128}kbps`,
      sub: `MP3 • ${f.size || "—"}`,
      url: f.url || "",
      free: true,
      available: true
    }));

  return {
    url,
    platform,
    title: data.title || "Untitled media",
    author: data.author || platform.label,
    duration: formatDuration(Number(data.duration) || 30),
    preview: {
      video: data.preview?.video || "",
      audio: data.preview?.audio || ""
    },
    formats: {
      video: video.length ? video : demoVideoFormats(30),
      audio: audio.length ? audio : demoAudioFormats(30)
    },
    mode: "live",          // ← drives UI messaging
    hasRealUrls: video.some(f => f.url) || audio.some(f => f.url)
  };
}

/* ------------------------------------------------------------
   DEMO MEDIA (no API connected)
   All rows are interactive — only the previews are flagged.
------------------------------------------------------------ */
function buildDemoMedia(url, platform) {
  const seed = hash(url);
  const sec = 18 + (seed % 78);

  return {
    url,
    platform,
    title: "Demo preview — connect extractor API for exact media",
    author: platform.label,
    duration: formatDuration(sec),
    preview: { video: "", audio: "" },   // honest: no fake stream
    formats: {
      video: demoVideoFormats(sec),
      audio: demoAudioFormats(sec)
    },
    mode: "demo",
    hasRealUrls: false
  };
}

/* Download rows are ALWAYS available and clickable in demo mode */
function demoVideoFormats(sec) {
  return [
    { id:"720",  label:"720p HD",           sub:`MP4 • ${estimateSize(sec,2500)}`,  free:true,  available:true, url:"" },
    { id:"1080", label:"1080p Full HD",     sub:`MP4 • ${estimateSize(sec,5000)}`,  free:false, available:true, url:"" },
    { id:"4k",   label:"4K Ultra HD",       sub:`MP4 • ${estimateSize(sec,15000)}`, free:false, available:true, url:"" }
  ];
}

function demoAudioFormats(sec) {
  return [
    { id:"128", label:"MP3 128kbps", sub:`MP3 • ${estimateSize(sec,128)}`, free:true, available:true, url:"" },
    { id:"320", label:"MP3 320kbps", sub:`MP3 • ${estimateSize(sec,320)}`, free:true, available:true, url:"" }
  ];
}

/* ------------------------------------------------------------
   STATE
------------------------------------------------------------ */
const state = {
  media: null,
  loading: false
};

/* ------------------------------------------------------------
   HISTORY (lightweight)
------------------------------------------------------------ */
function readHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY)) || []; }
  catch { return []; }
}
function writeHistory(list) {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch {}
}
function addHistory(entry) {
  const list = readHistory();
  list.unshift({ id: Date.now().toString(36), ts: Date.now(), ...entry });
  writeHistory(list.slice(0, HISTORY_MAX));
}

/* ------------------------------------------------------------
   ICONS
------------------------------------------------------------ */
const PLAY_ICON = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
const DL_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4 20h16"/></svg>`;
const LOCK_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="10" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>`;
const WARN_ICON = `<svg viewBox="0 0 24 24"><path d="M12 2 1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2V8h2v5z"/></svg>`;
const INFO_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/></svg>`;

/* ------------------------------------------------------------
   RENDER — workspace
------------------------------------------------------------ */
function renderWorkspace() {
  const ws = $("#workspace");
  const grid = $("#workspaceGrid");
  const m = state.media;

  if (!m) { ws.hidden = true; grid.innerHTML = ""; return; }
  ws.hidden = false;

  grid.innerHTML = `
    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">Preview</h3>
        <span class="panel-badge ${m.mode === "live" ? "ok" : ""}">
          ${m.mode === "live" ? "Live" : "Demo"}
        </span>
      </div>
      <div class="panel-body">
        ${mediaHeaderHTML()}
        ${previewBlockHTML("video")}
        ${previewBlockHTML("audio")}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <h3 class="panel-title">Download</h3>
        <span class="panel-badge ok">Audio free</span>
      </div>
      <div class="panel-body">
        ${statusNoteHTML()}
        <div class="qgroup">
          <div class="qgroup-head">
            <h4 class="qgroup-title">Video</h4>
            <span class="qgroup-tag">Up to 4K</span>
          </div>
          <div class="qlist">${videoRowsHTML()}</div>
        </div>
        <div class="qgroup">
          <div class="qgroup-head">
            <h4 class="qgroup-title">Audio</h4>
            <span class="qgroup-tag">Free • No Ads</span>
          </div>
          <div class="qlist">${audioRowsHTML()}</div>
        </div>
      </div>
    </div>
  `;
}

/* Helpful status note when URLs aren't real yet */
function statusNoteHTML() {
  const m = state.media;
  if (m.mode === "live" && m.hasRealUrls) return "";

  return `
    <div class="status-note">
      ${INFO_ICON}
      <div>
        <strong>Demo mode — download rows are testable</strong>
        <p>The 1080p / 4K ad gate and free 720p / MP3 flow all work. To deliver real files, configure <code>MEDIA_API_ENDPOINT</code> in <code>app.js</code>.</p>
      </div>
    </div>
  `;
}

function mediaHeaderHTML() {
  const m = state.media;
  return `
    <div class="media-head">
      <div class="media-thumb ${m.platform.id}">${PLAY_ICON}</div>
      <div class="media-head-text">
        <p class="media-title">${esc(m.title)}</p>
        <p class="media-meta">
          <span>${esc(m.platform.label)}</span>
          <span class="sep">•</span>
          <span>${esc(m.author)}</span>
          <span class="sep">•</span>
          <span>${esc(m.duration)}</span>
        </p>
      </div>
    </div>
  `;
}

/* Honest preview notice when no direct stream is available */
function previewBlockHTML(kind) {
  const m = state.media;
  const url = kind === "video" ? m.preview.video : m.preview.audio;
  const label = kind === "video" ? "Video Preview" : "Audio Preview";
  const type = kind === "video" ? "MP4" : "MP3";

  if (!url) {
    return `
      <div class="preview-block">
        <div class="preview-block-head">
          <span class="preview-block-title">${label}</span>
          <span class="preview-block-type">${type}</span>
        </div>
        <div class="preview-empty">
          ${WARN_ICON}
          <strong>No direct ${kind} stream available</strong>
          <p>Connect an extractor API endpoint (<code>MEDIA_API_ENDPOINT</code> in <code>app.js</code>) to stream the exact ${kind} from the submitted link.</p>
        </div>
      </div>
    `;
  }

  if (kind === "video") {
    return `
      <div class="preview-block">
        <div class="preview-block-head">
          <span class="preview-block-title">${label}</span>
          <span class="preview-block-type">${type}</span>
        </div>
        <video class="preview-media" controls playsinline preload="metadata" src="${esc(url)}"></video>
      </div>
    `;
  }

  return `
    <div class="preview-block">
      <div class="preview-block-head">
        <span class="preview-block-title">${label}</span>
        <span class="preview-block-type">${type}</span>
      </div>
      <audio class="preview-audio" controls preload="metadata" src="${esc(url)}"></audio>
    </div>
  `;
}

function videoRowsHTML() {
  return state.media.formats.video.map(f => {
    const disabled = f.available === false;
    let chip;
    if (disabled)          chip = `<span class="chip chip-na">Unavailable</span>`;
    else if (f.free)       chip = `<span class="chip chip-free">Free • No Ads</span>`;
    else                   chip = `<span class="chip chip-ad">Ad Unlock</span>`;
    const icon = disabled || !f.free ? LOCK_ICON : DL_ICON;
    return rowHTML("video", f, chip, icon, disabled);
  }).join("");
}

function audioRowsHTML() {
  return state.media.formats.audio.map(f => {
    const disabled = f.available === false;
    let chip;
    if (disabled) chip = `<span class="chip chip-na">Unavailable</span>`;
    else          chip = `<span class="chip chip-free">Free • No Ads</span>`;
    const icon = disabled ? LOCK_ICON : DL_ICON;
    return rowHTML("audio", f, chip, icon, disabled);
  }).join("");
}

function rowHTML(kind, f, chip, icon, disabled) {
  return `
    <button class="qrow ${disabled ? "is-disabled" : ""}"
            data-kind="${kind}" data-id="${esc(f.id)}"
            ${disabled ? "disabled" : ""}
            aria-label="${esc(f.label)} ${disabled ? "unavailable" : "download"}">
      <span class="qrow-left">
        <span class="qrow-title">${esc(f.label)} ${chip}</span>
        <span class="qrow-sub">${esc(f.sub)}</span>
      </span>
      <span class="qrow-icon">${icon}</span>
    </button>
  `;
}

/* ------------------------------------------------------------
   FETCH flow
------------------------------------------------------------ */
async function handleFetch() {
  if (state.loading) return;

  const raw = $("#urlInput").value.trim();
  if (!raw) { toast("Paste a link first."); $("#urlInput").focus(); return; }

  const platform = detectPlatform(raw);
  if (!platform) {
    toast("Unsupported link. Try Facebook, Instagram, Pinterest or TikTok.");
    return;
  }

  state.loading = true;
  const btn = $("#fetchBtn");
  const original = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner"></span><span>Fetching…</span>`;

  const ws = $("#workspace");
  const grid = $("#workspaceGrid");
  ws.hidden = false;
  grid.innerHTML = `
    <div class="panel skeleton">
      <div class="sk-block"></div>
      <div class="sk-line"></div>
      <div class="sk-line"></div>
      <div class="sk-line"></div>
    </div>
    <div class="panel skeleton">
      <div class="sk-block"></div>
      <div class="sk-line"></div>
      <div class="sk-line"></div>
    </div>
  `;

  try {
    const media = await fetchMediaFromLink(raw);
    state.media = media;
    renderWorkspace();
    ws.scrollIntoView({ behavior: "smooth", block: "start" });

    addHistory({
      action: "checked",
      title: media.title,
      platformId: media.platform.id,
      platformLabel: media.platform.label
    });

    if (media.mode === "demo") {
      toast("Demo mode — download rows are interactive. Configure MEDIA_API_ENDPOINT for real files.", 4000);
    }
  } catch (err) {
    console.error(err);
    state.media = null;
    ws.hidden = true;
    toast("Couldn't fetch that link. Check the URL and try again.");
  } finally {
    state.loading = false;
    btn.disabled = false;
    btn.innerHTML = original;
  }
}

/* ------------------------------------------------------------
   DOWNLOAD logic
------------------------------------------------------------ */
function startDownload(kind, format) {
  const suffix = kind === "audio" ? "MP3" : "MP4";

  if (format.url) {
    const a = document.createElement("a");
    a.href = format.url;
    a.rel = "noopener";
    a.setAttribute("download", "");
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast(`Download started · ${format.label} ${suffix}`);
  } else {
    // Demo: honest status, no fake file
    toast(`Demo · ${format.label} ${suffix} — configure MEDIA_API_ENDPOINT for real files.`, 3600);
  }

  if (state.media) {
    addHistory({
      action: "downloaded",
      title: state.media.title,
      platformId: state.media.platform.id,
      platformLabel: state.media.platform.label,
      format: format.label
    });
  }
}

function handleQualityClick(row) {
  const kind = row.dataset.kind;
  const id = row.dataset.id;
  const format = state.media?.formats?.[kind]?.find(f => f.id === id);
  if (!format || format.available === false) return;

  // Audio is 100% free — no ad gate, works in demo mode too.
  if (kind === "audio" || format.free) {
    row.classList.add("flash");
    setTimeout(() => row.classList.remove("flash"), 900);
    startDownload(kind, format);
    return;
  }

  // 1080p / 4K → strict non-skippable ad gate (works in demo mode).
  openAdGate(kind, format);
}

/* ------------------------------------------------------------
   STRICT AD GATE
------------------------------------------------------------ */
const adGate = {
  active: false,
  completed: false,
  fired: false,
  total: 0,
  left: 0,
  timer: null,
  autoTimer: null,
  pending: null
};

function openAdGate(kind, format) {
  const cfg = adConfig;

  adGate.active = true;
  adGate.completed = false;
  adGate.fired = false;
  adGate.pending = { kind, format };
  adGate.total = cfg.durationSeconds;
  adGate.left = cfg.durationSeconds;

  $("#adQualityLabel").textContent = format.label;
  $("#adStatusText").textContent = `Please wait ${cfg.durationSeconds}s to unlock download…`;
  $("#adTimer").textContent = cfg.durationSeconds;
  $("#adProgress").style.width = "0%";

  const btn = $("#adUnlockBtn");
  btn.disabled = true;
  btn.textContent = `Unlocking in ${cfg.durationSeconds}s…`;

  $("#adSponsorName").textContent = cfg.sponsorTitle;
  $("#adSponsorTag").textContent = cfg.sponsorTagline;
  const cta = $("#adSponsorCta");
  cta.textContent = cfg.ctaText;
  cta.href = cfg.ctaUrl || "#";

  const video = $("#adVideo");
  video.muted = true;
  video.loop = true;
  video.src = cfg.adVideoUrl;
  try { video.currentTime = 0; } catch {}
  video.play().catch(() => {});

  openModal("adModal");
  startAdCountdown();
}

function startAdCountdown() {
  clearInterval(adGate.timer);
  paintAdGate();

  adGate.timer = setInterval(() => {
    adGate.left--;
    paintAdGate();
    if (adGate.left <= 0) {
      clearInterval(adGate.timer);
      adGate.timer = null;
      completeAdGate();
    }
  }, 1000);
}

function paintAdGate() {
  const left = Math.max(0, adGate.left);
  $("#adTimer").textContent = left;

  const pct = ((adGate.total - left) / adGate.total) * 100;
  $("#adProgress").style.width = `${Math.min(100, pct)}%`;

  if (left > 0) {
    const btn = $("#adUnlockBtn");
    btn.disabled = true;
    btn.textContent = `Unlocking in ${left}s…`;
    $("#adStatusText").textContent = `Please wait ${left}s to unlock download…`;
  }
}

function completeAdGate() {
  if (!adGate.active || adGate.completed) return;
  adGate.completed = true;

  $("#adTimer").textContent = "✓";
  $("#adProgress").style.width = "100%";
  $("#adStatusText").textContent = "Ad complete — your download is ready.";

  const btn = $("#adUnlockBtn");
  btn.disabled = false;
  btn.textContent = "Download Ready";

  adGate.autoTimer = setTimeout(fireUnlockDownload, 500);
}

function fireUnlockDownload() {
  if (!adGate.active || !adGate.completed || adGate.fired) return;
  adGate.fired = true;
  clearTimeout(adGate.autoTimer);

  const btn = $("#adUnlockBtn");
  btn.disabled = true;
  btn.textContent = "Download Started ✓";

  const { kind, format } = adGate.pending || {};
  if (kind && format) startDownload(kind, format);

  adGate.active = false;
  setTimeout(() => {
    stopAdVideo();
    closeModal("adModal");
  }, 1200);
}

function cancelAdGate(showNotice) {
  const wasCompleted = adGate.completed;

  clearInterval(adGate.timer);
  clearTimeout(adGate.autoTimer);
  adGate.timer = null;
  adGate.autoTimer = null;
  adGate.active = false;
  adGate.completed = false;
  adGate.fired = false;
  adGate.pending = null;

  stopAdVideo();

  if (showNotice && !wasCompleted) {
    toast("Ad not completed — download stayed locked", 3200);
  }
}

function stopAdVideo() {
  const v = $("#adVideo");
  if (!v) return;
  try { v.pause(); } catch {}
  v.removeAttribute("src");
  try { v.load(); } catch {}
}

function requestCloseAdGate() {
  if (adGate.completed) {
    if (!adGate.fired) fireUnlockDownload();
    else { stopAdVideo(); closeModal("adModal"); }
  } else {
    cancelAdGate(true);
    closeModal("adModal");
  }
}

/* ------------------------------------------------------------
   MODALS
------------------------------------------------------------ */
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add("open");
  document.body.style.overflow = "hidden";
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove("open");
  if (!document.querySelector(".modal-backdrop.open")) {
    document.body.style.overflow = "";
  }
}

/* ------------------------------------------------------------
   INFO PAGES
------------------------------------------------------------ */
const PAGES = {
  howto: {
    title: "How to Download",
    html: `
      <p>ClipVault Pro turns a share link into a downloadable file in a few taps.</p>
      <h4>Step by step</h4>
      <ul>
        <li><strong>Copy the link</strong> — tap Share → Copy Link.</li>
        <li><strong>Paste it</strong> — use the Paste button.</li>
        <li><strong>Fetch</strong> — hit “Get Media”.</li>
        <li><strong>Preview</strong> — play the exact video or audio (requires API).</li>
        <li><strong>Download</strong> — audio is always free. 720p free. 1080p / 4K require a short ad.</li>
      </ul>
      <h4>Ad gate rules</h4>
      <ul>
        <li>5–10 seconds, cannot be skipped.</li>
        <li>Closing the window early keeps the download locked.</li>
        <li>Once the timer completes, the download starts automatically.</li>
      </ul>
    `
  },
  faq: {
    title: "FAQ",
    html: `
      <details open><summary>Which platforms are supported?</summary>
        <p>Facebook, Instagram, Pinterest and TikTok.</p>
      </details>
      <details><summary>Are previews real?</summary>
        <p>When the extractor API is connected, the exact video and audio streams from the submitted link are loaded into the players. When no API is connected, we show an honest message instead of a fake video.</p>
      </details>
      <details><summary>Are the download rows testable without an API?</summary>
        <p>Yes. In demo mode, 720p and both MP3 options trigger the download flow, and 1080p / 4K open the real ad gate. Only the actual file delivery needs an API.</p>
      </details>
      <details><summary>Is audio really free?</summary>
        <p>Yes. MP3 128kbps and 320kbps downloads are 100% free with no ad gate.</p>
      </details>
      <details><summary>Can I skip the unlock ad?</summary>
        <p>No. The ad is strictly non-skippable. Closing early keeps your download locked.</p>
      </details>
      <details><summary>Do I need an account?</summary>
        <p>No. There's no sign-up, no login and no email required.</p>
      </details>
    `
  },
  about: {
    title: "About ClipVault Pro",
    html: `
      <p>ClipVault Pro is a lightweight, privacy-first media downloader. Paste a link, preview it, choose a quality, and download.</p>
      <h4>What we believe</h4>
      <ul>
        <li><strong>Audio is free.</strong> Always. No ads.</li>
        <li><strong>720p is free.</strong> No ads.</li>
        <li><strong>Higher qualities are ad-supported.</strong> That's how we keep the rest free.</li>
        <li><strong>No tracking.</strong> No account, no fingerprinting, no data resale.</li>
      </ul>
    `
  },
  privacy: {
    title: "Privacy Policy",
    html: `
      <p><em>Last updated: 2025</em></p>
      <h4>What we collect</h4>
      <p>No personal data. No accounts, no download history on our servers.</p>
      <h4>Links you submit</h4>
      <p>Submitted URLs are sent to the extractor worker only to resolve the media file. They are processed in memory and discarded.</p>
      <h4>Advertising</h4>
      <p>Third-party ads and manual sponsor placements may use cookies or device identifiers. Control personalised ads via <a href="https://adssettings.google.com" target="_blank" rel="noopener">Google Ads Settings</a>.</p>
      <h4>Local storage</h4>
      <p>Your theme preference and recent activity list are stored locally in your browser. Nothing leaves your device.</p>
    `
  },
  terms: {
    title: "Terms of Use",
    html: `
      <p><em>Last updated: 2025</em></p>
      <h4>1. Acceptance</h4>
      <p>By using ClipVault Pro you agree to these terms.</p>
      <h4>2. Permitted use</h4>
      <p>Download only content you own, content in the public domain, or content you have explicit permission to download. Comply with each platform's terms of service.</p>
      <h4>3. Prohibited use</h4>
      <ul>
        <li>Downloading copyrighted material without authorisation.</li>
        <li>Redistributing or re-uploading downloaded media.</li>
        <li>Automated scraping or overloading the service.</li>
        <li>Bypassing the non-skippable ad gate.</li>
      </ul>
      <h4>4. No warranty</h4>
      <p>Provided “as is”. Downloads may fail due to platform changes or rate limits.</p>
      <h4>5. Limitation of liability</h4>
      <p>We are not liable for damages arising from your use of the service or from content you download.</p>
    `
  },
  contact: {
    title: "Contact / Advertise",
    html: `
      <p>We read everything and usually reply within two business days.</p>
      <h4>General &amp; support</h4>
      <p><a href="mailto:hello@clipvault.pro">hello@clipvault.pro</a></p>
      <h4>Advertising &amp; sponsorship</h4>
      <p><a href="mailto:ads@clipvault.pro">ads@clipvault.pro</a></p>
      <h4>Copyright / DMCA</h4>
      <p><a href="mailto:legal@clipvault.pro">legal@clipvault.pro</a></p>
    `
  }
};

function openPage(key) {
  const page = PAGES[key];
  if (!page) return;
  $("#pageTitle").textContent = page.title;
  $("#pageBody").innerHTML = page.html;
  openModal("pageModal");
}

/* ------------------------------------------------------------
   ADS / SPONSOR
------------------------------------------------------------ */
function renderAdSlots() {
  const map = [
    ["#topAdSlot", adsConfig.topBannerHtml],
    ["#bottomAdSlot", adsConfig.bottomBannerHtml]
  ];
  map.forEach(([sel, html]) => {
    const el = $(sel);
    if (!el) return;
    if (html && html.trim()) {
      el.classList.add("has-ad");
      el.innerHTML = html;
    } else if (!adsConfig.showPlaceholders) {
      el.closest(".ad-slot").hidden = true;
    }
  });
}

function renderSponsor() {
  const el = $("#sponsorCard");
  const s = adsConfig.sponsor;
  if (!s || !s.enabled) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `
    <div class="sponsor-top">
      <span class="sponsor-badge">${esc(s.badge || "Sponsored")}</span>
      <button class="sponsor-this" data-page="contact" type="button">Sponsor this spot</button>
    </div>
    <div class="sponsor-body">
      <div class="sponsor-icon" aria-hidden="true">${esc(s.icon || "★")}</div>
      <div>
        <h4>${esc(s.name)}</h4>
        <p>${esc(s.tagline)}</p>
      </div>
    </div>
    <a class="btn-ghost" href="${esc(s.ctaUrl || "#")}" target="_blank" rel="noopener sponsored">
      ${esc(s.ctaText || "Learn more")}
    </a>
  `;
}

/* ------------------------------------------------------------
   THEME
------------------------------------------------------------ */
function initTheme() {
  const saved = localStorage.getItem("cv-theme");
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  applyTheme(theme);
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  document.querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", theme === "dark" ? "#0B1120" : "#F8FAFC");
}
function toggleTheme() {
  const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  localStorage.setItem("cv-theme", next);
  applyTheme(next);
}

/* ------------------------------------------------------------
   WIRE EVENTS
------------------------------------------------------------ */
function wireEvents() {
  $("#themeToggle").addEventListener("click", toggleTheme);

  $("#fetchBtn").addEventListener("click", handleFetch);
  $("#urlInput").addEventListener("keydown", e => {
    if (e.key === "Enter") { e.preventDefault(); handleFetch(); }
  });

  $("#pasteBtn").addEventListener("click", async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text) { toast("Clipboard is empty."); return; }
      $("#urlInput").value = text.trim();
      $("#urlInput").focus();
      const p = detectPlatform(text);
      toast(p ? `${p.label} link detected — hit Get Media.` : "Pasted. Press Get Media to continue.");
    } catch {
      $("#urlInput").focus();
      toast("Clipboard access blocked — paste manually.");
    }
  });

  $("#clearBtn").addEventListener("click", () => {
    $("#urlInput").value = "";
    $("#urlInput").focus();
    state.media = null;
    $("#workspace").hidden = true;
  });

  $$(".sample").forEach(btn => {
    btn.addEventListener("click", () => {
      $("#urlInput").value = SAMPLE_URLS[btn.dataset.sample] || "";
      handleFetch();
    });
  });

  // Workspace quality rows — delegation handles all kinds
  $("#workspaceGrid").addEventListener("click", e => {
    const row = e.target.closest(".qrow");
    if (row) handleQualityClick(row);
  });

  // Ad gate primary button
  $("#adUnlockBtn").addEventListener("click", () => {
    if (adGate.completed && !adGate.fired) fireUnlockDownload();
  });

  // Close + page buttons
  document.addEventListener("click", e => {
    const closeBtn = e.target.closest("[data-close]");
    if (closeBtn) {
      const id = closeBtn.dataset.close;
      if (id === "adModal") requestCloseAdGate();
      else closeModal(id);
      return;
    }
    const pageBtn = e.target.closest("[data-page]");
    if (pageBtn) openPage(pageBtn.dataset.page);
  });

  // Backdrop click
  $$(".modal-backdrop").forEach(backdrop => {
    backdrop.addEventListener("mousedown", e => {
      if (e.target !== backdrop) return;
      if (backdrop.id === "adModal") { requestCloseAdGate(); return; }
      closeModal(backdrop.id);
    });
  });

  // Escape key
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape") return;
    const open = document.querySelector(".modal-backdrop.open");
    if (!open) return;
    if (open.id === "adModal") { requestCloseAdGate(); return; }
    closeModal(open.id);
  });

  // URL platform color hint
  $("#urlInput").addEventListener("input", e => {
    const p = detectPlatform(e.target.value);
    $("#inputShell").style.borderColor = p ? p.color : "";
  });
}

/* ------------------------------------------------------------
   BOOT
------------------------------------------------------------ */
(function init() {
  initTheme();
  renderAdSlots();
  renderSponsor();
  wireEvents();

  console.log(
    "%cClipVault Pro ready",
    "background:#4F46E5;color:#fff;padding:3px 9px;border-radius:6px;font-weight:700",
    "\n• Demo mode: download rows are interactive." +
    "\n• Set MEDIA_API_ENDPOINT in app.js for real files and live previews."
  );
})();
