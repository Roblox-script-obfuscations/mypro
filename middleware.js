// Vercel Routing Middleware: command-line clients, scrapers and website copiers get a decoy page instead of the site.
export const config = { matcher: "/(.*)" };

const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia|scrapy|httrack|webcopy|sitesucker|teleport|offline.?explorer|website.?(?:down|copy|extract)|saveweb|webzip|crawl|spider|scrap|headless|phantom|puppeteer|playwright|selenium|\bbot\b/i;
// link previews (Discord, Telegram, ...) only read the <meta> tags
const PREVIEW = /discordbot|telegrambot|twitterbot|facebookexternalhit|slackbot|whatsapp|linkedinbot|skypeuripreview|googlebot|bingbot/i;
// public file links stay readable for any client; /protect/raw/... is not listed here, so command-line clients get the decoy
const FILE = /^\/tools\/(?:raw\/)?[a-z0-9]{16,48}\/[\w.\-]+\.[A-Za-z0-9]{1,5}$/;

const decoy = () => new Response("<!doctype html><title>Nothing here</title><h1>Nothing to see here.</h1>\n", {
  headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "vary": "user-agent, sec-fetch-dest, accept-language" },
});

export default function middleware(request) {
  const url = new URL(request.url), path = url.pathname, h = request.headers;
  if (FILE.test(path) || path === "/404" || path.startsWith("/.well-known/")) return;
  const ua = h.get("user-agent") || "";
  if (path.startsWith("/protect/")) {
    if (!ua || TOOLS.test(ua)) return new Response("404: Not Found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
    return;
  }
  const preview = PREVIEW.test(ua);
  let why = "";
  if (!ua) why = "no-ua";
  else if (TOOLS.test(ua) && !preview) why = "tool-ua";
  else if (!preview && /text\/html|^$|\*\/\*/.test(h.get("accept") || "")) {
    // a real browser always sends these headers when it opens a page
    const dest = h.get("sec-fetch-dest");
    if (!dest && path !== "/api/upload" && !path.startsWith("/api/")) why = "no-sec-fetch";
    else if (!h.get("accept-language") && !path.startsWith("/api/")) why = "no-lang";
  }
  if (why) { console.log("[blocked] " + why + " | " + path + " | " + ua.slice(0, 160) + " | " + (h.get("sec-fetch-mode") || "-") + "/" + (h.get("sec-fetch-dest") || "-") + " | " + (h.get("x-vercel-ip-country") || "-")); return decoy(); }
  if (path === "/" || path === "/index.html") console.log("[page] " + ua.slice(0, 160) + " | " + (h.get("sec-fetch-mode") || "-") + "/" + (h.get("sec-fetch-dest") || "-") + "/" + (h.get("sec-fetch-site") || "-") + " | lang=" + (h.get("accept-language") || "-").slice(0, 20) + " | ch=" + (h.get("sec-ch-ua") || "-").slice(0, 60) + " | " + (h.get("x-vercel-ip-country") || "-"));
  // returning nothing lets the request continue to the real site
}
