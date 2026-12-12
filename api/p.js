const page = require("./_page.js");
const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia|scrapy|httrack|webcopy|sitesucker|teleport|offline.?explorer|saveweb|webzip|crawl|spider|scrap|headless|phantom|puppeteer|playwright|selenium|\bbot\b/i;

// The page itself is delivered here, and only to a normal browser page that asks for it from this site.
// A copier that only downloads index.html never gets it; a saved copy opened elsewhere cannot get it either.
module.exports = (req, res) => {
  const h = req.headers || {}, ua = String(h["user-agent"] || "");
  const site = h["sec-fetch-site"], dest = h["sec-fetch-dest"], mode = h["sec-fetch-mode"];
  let originOk = true; if (h.origin) { try { originOk = new URL(h.origin).host === h.host; } catch (e) { originOk = false; } }
  const ok = !!ua && !TOOLS.test(ua) && site === "same-origin" && dest === "empty" && (mode === "cors" || mode === "same-origin") && originOk && !!h["accept-language"];
  console.log("[p] " + (ok ? "ok" : "deny") + " | " + ua.slice(0, 150) + " | " + (mode || "-") + "/" + (dest || "-") + "/" + (site || "-") + " | lang=" + String(h["accept-language"] || "-").slice(0, 14) + " | " + (h["x-vercel-ip-country"] || "-"));
  if (!ok) { res.statusCode = 404; res.setHeader("content-type", "text/plain; charset=utf-8"); res.setHeader("cache-control", "no-store"); res.end("404: Not Found"); return; }
  res.setHeader("content-type", "text/plain; charset=utf-8");
  res.setHeader("cache-control", "private, max-age=600");
  res.setHeader("vary", "Sec-Fetch-Site, Sec-Fetch-Dest, Sec-Fetch-Mode, User-Agent");
  res.setHeader("x-robots-tag", "noindex");
  res.end(page);
};
