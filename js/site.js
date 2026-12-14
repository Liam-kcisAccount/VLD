/* ============================================================
   Small fetch-and-render helpers.
   Every page fetches its own /content/*.json file at load time
   and renders it into the page. Editing content = editing that
   JSON file through the /admin CMS, which commits the change and
   Netlify rebuilds automatically. No build step, no framework.
   ============================================================ */

async function loadJSON(path) {
  try {
    const res = await fetch(path, { cache: "no-store" });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } catch (err) {
    console.error("Could not load", path, err);
    return null;
  }
}

function escapeHTML(str) {
  if (str === undefined || str === null) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Renders \n\n paragraph breaks in freeform text fields as <p> tags.
function paragraphs(text) {
  if (!text) return "";
  return escapeHTML(text)
    .split(/\n\s*\n/)
    .map((p) => `<p>${p.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T00:00:00");
  if (isNaN(d)) return iso;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function emptyState(msg) {
  return `<div class="empty-state">${escapeHTML(msg)}</div>`;
}

/* ============================================================
   Evidence media helpers
   Attachments (uploaded files) are shown by file type:
   image -> picture, video -> player, PDF -> preview + button,
   anything else -> download button.
   Links are shown as buttons; YouTube, Vimeo and Google Drive
   links are embedded as players.
   ============================================================ */

const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg", "avif"];
const VIDEO_EXT = ["mp4", "webm", "mov", "m4v", "ogv"];

// Only http(s) links and site paths are allowed. Blocks javascript:, data:, etc.
function safeUrl(url) {
  const u = String(url || "").trim();
  if (!u) return "";
  if (/^https?:\/\//i.test(u)) return u;
  if (/^[a-z][a-z0-9+.\-]*:/i.test(u) || u.startsWith("//")) return "";
  return u; // site path such as /img/uploads/report.pdf
}

function fileExt(url) {
  const m = String(url).split("#")[0].split("?")[0].match(/\.([a-z0-9]+)$/i);
  return m ? m[1].toLowerCase() : "";
}

function fileName(url) {
  const last = String(url).split("#")[0].split("?")[0].split("/").pop();
  try { return decodeURIComponent(last); } catch (err) { return last; }
}

function hostName(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch (err) { return url; }
}

// Returns an embeddable player URL for YouTube / Vimeo / Google Drive links, else "".
function embedFor(url) {
  let m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/i);
  if (m) return "https://www.youtube-nocookie.com/embed/" + m[1];
  m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (m) return "https://player.vimeo.com/video/" + m[1];
  m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
  if (m) return "https://drive.google.com/file/d/" + m[1] + "/preview";
  return "";
}

function attachmentHTML(fileUrl, caption) {
  const url = safeUrl(fileUrl);
  if (!url) return "";
  const ext = fileExt(url);
  const u = escapeHTML(url);
  const label = escapeHTML(caption || fileName(url));
  let body;
  if (IMAGE_EXT.includes(ext)) {
    body = `<a href="${u}" target="_blank" rel="noopener"><img class="evidence-img" src="${u}" alt="${label}" loading="lazy"></a>`;
  } else if (VIDEO_EXT.includes(ext)) {
    body = `<video class="evidence-video" controls preload="metadata" playsinline src="${u}"></video>`;
  } else if (ext === "pdf") {
    body = `<iframe class="evidence-pdf" src="${u}" title="${label}" loading="lazy"></iframe>
            <a class="btn" href="${u}" target="_blank" rel="noopener">Open PDF →</a>`;
  } else {
    body = `<a class="btn" href="${u}" download>Download ${escapeHTML(fileName(url))} →</a>`;
  }
  const cap = caption ? `<figcaption class="media-caption">${escapeHTML(caption)}</figcaption>` : "";
  return `<figure class="evidence-media">${body}${cap}</figure>`;
}

function linkHTML(linkUrl, label) {
  const url = safeUrl(linkUrl);
  if (!url) return "";
  const u = escapeHTML(url);
  const text = escapeHTML(label || hostName(url));
  const button = `<a class="btn" href="${u}" target="_blank" rel="noopener">${text} ↗</a>`;
  const embed = embedFor(url);
  if (!embed) return button;
  return `<figure class="evidence-media">
    <div class="evidence-embed"><iframe src="${escapeHTML(embed)}" title="${text}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe></div>
    ${button}
  </figure>`;
}

function evidenceMediaHTML(e) {
  const list = (v) => (Array.isArray(v) ? v : []);
  const files = list(e.attachments).map((a) => {
    const f = Array.isArray(a && a.file) ? a.file[0] : a && a.file;
    return attachmentHTML(f, a && a.caption);
  });
  if (e.image) files.push(attachmentHTML(e.image, ""));   // older single-image items
  const links = list(e.links).map((l) => linkHTML(l && l.url, l && l.label));
  if (e.link) links.push(linkHTML(e.link, ""));            // older single-link items
  const linkBlock = links.join("").trim() ? `<div class="evidence-links">${links.join("")}</div>` : "";
  return files.join("") + linkBlock;
}
