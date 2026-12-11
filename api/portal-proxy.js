import { Buffer } from "node:buffer";

const TARGET_ORIGIN = "https://www.elearningquran.com";
const TARGET_ORIGIN_ALIASES = [
  "https://www.elearningquran.com",
  "https://elearningquran.com",
  "https://teachers.elearningquran.com",
  "https://admins.elearningquran.com",
];
const PROXY_PREFIX = "/portal";

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    req.on("data", (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });

    req.on("end", () => {
      resolve(chunks.length > 0 ? Buffer.concat(chunks) : undefined);
    });

    req.on("error", reject);
  });
}

function rewriteLocation(location) {
  if (!location) return location;

  try {
    const resolved = new URL(location, TARGET_ORIGIN);
    if (TARGET_ORIGIN_ALIASES.includes(resolved.origin)) {
      return `${PROXY_PREFIX}${resolved.pathname}${resolved.search}${resolved.hash}`;
    }
    return location;
  } catch {
    return location;
  }
}

function rewriteSetCookie(cookie) {
  let rewritten = cookie.replace(/;\s*Domain=[^;]+/i, "");
  if (/;\s*Path=/i.test(rewritten)) {
    rewritten = rewritten.replace(/;\s*Path=[^;]+/i, "; Path=/");
  } else {
    rewritten += "; Path=/";
  }
  return rewritten;
}

function rewriteHtml(html) {
  const proxyBase = `${PROXY_PREFIX}/`;

  let output = html;
  for (const origin of TARGET_ORIGIN_ALIASES) {
    output = output.replaceAll(`${origin}/`, proxyBase);
  }

  output = output.replace(/(href|src|action)=([\"'])\/(?!\/)/gi, `$1=$2${proxyBase}`);

  return output;
}

const FATEMI_ICS_URL =
  "https://calendar.google.com/calendar/ical/c_u064m7vr8o354c470j0kc2r3vs%40group.calendar.google.com/public/basic.ics";
const FATEMI_ICS_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
let fatemiIcsCache = { fetchedAt: 0, events: [] };

const PLAIN_HIJRI_DAY_RE =
  /^\d{1,2}(st|nd|rd|th)?\s+(muharram|muhrram|safar|rabi|jumad|rajab|shaban|ramazan|ramadan|shehre|shawwal|zilqad|zilhij|zilqadah|zilhijjah)[\w\s'-]*$/i;
const MIQAAT_KEYWORD_RE =
  /(urus|urs|milad|eid|ashara|ashura|wafaat|wafat|wilaadat|wiladat|lailat|laylat|meraj|qadr|mabas|ayyam|beez|chehlum|shahadat|nisf|nauroz|ghadeer|imamat|majlis|iftitah|misaq|misaaq|baraat|barat|salaat|zawal)/i;

function unescapeIcsText(val = "") {
  return String(val)
    .replace(/\\n/gi, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .replace(/\s+/g, " ")
    .trim();
}

function classifyMiqaatType(summary = "", description = "") {
  const hay = `${summary} ${description}`.toLowerCase();
  if (hay.includes("yawm") && hay.includes("ashura")) return "Yawme Ashura";
  if (hay.includes("ashara")) return "Ashara Mubaraka";
  if (hay.includes("urus") || hay.includes("urs")) return "Urus";
  if (hay.includes("eid")) return "Eid";
  if (hay.includes("wilaadat") || hay.includes("wiladat") || hay.includes("milad")) return "Wilaadat";
  if (hay.includes("wafaat") || hay.includes("wafat") || hay.includes("shahadat") || hay.includes("chehlum")) return "Wafaat";
  return "Event";
}

function parseFatemiIcs(icsText) {
  const unfolded = String(icsText || "").replace(/\r?\n[ \t]/g, "");
  const blocks = unfolded.split("BEGIN:VEVENT").slice(1);
  const events = [];
  const seen = new Set();

  for (const block of blocks) {
    const dtMatch = block.match(/DTSTART[^:]*:(\d{4})(\d{2})(\d{2})/);
    const sumMatch = block.match(/SUMMARY:(.*)/);
    if (!dtMatch || !sumMatch) continue;

    const dateStr = `${dtMatch[1]}-${dtMatch[2]}-${dtMatch[3]}`;
    const summary = unescapeIcsText(sumMatch[1]);
    if (!summary) continue;

    const descMatch = block.match(/DESCRIPTION:(.*)/);
    const description = descMatch ? unescapeIcsText(descMatch[1]) : "";
    const uidMatch = block.match(/UID:(.*)/);
    const uid = uidMatch ? uidMatch[1].trim() : `${dateStr}_${summary}`;

    // Skip plain daily Hijri date labels unless they carry Miqaat info
    if (PLAIN_HIJRI_DAY_RE.test(summary) && !MIQAAT_KEYWORD_RE.test(summary) && !MIQAAT_KEYWORD_RE.test(description)) {
      continue;
    }

    const dedupeKey = `${dateStr}|${summary.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    events.push({
      id: `ics_${uid}`,
      date: dateStr,
      name: summary,
      type: classifyMiqaatType(summary, description),
      description,
    });
  }

  events.sort((a, b) => a.date.localeCompare(b.date));
  return events;
}

async function getFatemiIcsEvents() {
  const now = Date.now();
  if (fatemiIcsCache.events.length > 0 && now - fatemiIcsCache.fetchedAt < FATEMI_ICS_CACHE_TTL_MS) {
    return fatemiIcsCache.events;
  }
  const resp = await fetch(FATEMI_ICS_URL, { signal: AbortSignal.timeout(10000) });
  if (!resp.ok) {
    throw new Error(`ICS fetch failed with status ${resp.status}`);
  }
  const text = await resp.text();
  const events = parseFatemiIcs(text);
  fatemiIcsCache = { fetchedAt: now, events };
  return events;
}

export default async function handler(req, res) {
  try {
    const requestUrl = new URL(req.url, "http://localhost");
    if (requestUrl.searchParams.get("action") === "fatemi-ics") {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
      const events = await getFatemiIcsEvents();
      return res.status(200).json({
        success: true,
        source: "google-fatemi-ics",
        count: events.length,
        events,
      });
    }
    const rawPath = requestUrl.searchParams.get("path") || "Login.aspx";
    requestUrl.searchParams.delete("path");

    const targetUrl = new URL(rawPath.replace(/^\/+/, ""), TARGET_ORIGIN);
    for (const [key, value] of requestUrl.searchParams.entries()) {
      targetUrl.searchParams.append(key, value);
    }

    const headers = {};
    for (const [key, value] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (["host", "connection", "content-length"].includes(lower)) continue;
      if (Array.isArray(value)) {
        headers[key] = value.join(", ");
      } else if (typeof value === "string") {
        headers[key] = value;
      }
    }

    const method = (req.method || "GET").toUpperCase();
    const body = method === "GET" || method === "HEAD" ? undefined : await readRequestBody(req);

    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      redirect: "manual",
    });

    res.statusCode = upstream.status;

    const setCookies = upstream.headers.getSetCookie?.() || [];
    if (setCookies.length > 0) {
      res.setHeader("Set-Cookie", setCookies.map(rewriteSetCookie));
    }

    upstream.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if ([
        "content-length",
        "content-encoding",
        "transfer-encoding",
        "connection",
        "set-cookie",
        "x-frame-options",
        "content-security-policy",
        "content-security-policy-report-only",
      ].includes(lower)) {
        return;
      }

      if (lower === "location") {
        res.setHeader("Location", rewriteLocation(value));
        return;
      }

      res.setHeader(key, value);
    });

    const contentType = upstream.headers.get("content-type") || "";
    if (upstream.status >= 300 && upstream.status < 400) {
      res.end();
      return;
    }

    if (contentType.includes("text/html") || contentType.includes("application/xhtml+xml")) {
      const html = await upstream.text();
      res.end(rewriteHtml(html));
      return;
    }

    const bytes = Buffer.from(await upstream.arrayBuffer());
    res.end(bytes);
  } catch (error) {
    console.error("Portal proxy error:", error);
    res.statusCode = 502;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Unable to load eLearning portal.");
  }
}
