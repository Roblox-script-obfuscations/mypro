// Vercel Routing Middleware: command-line clients get a decoy page instead of the site.
export const config = { matcher: "/(.*)" };

const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia/i;

export default function middleware(request) {
  if (/^\/scripts\/[\w.\-]+\.(mp3|mp4|pdf|html|json)$/i.test(new URL(request.url).pathname)) return;
  const ua = request.headers.get("user-agent") || "";
  if (!ua || TOOLS.test(ua)) {
    return new Response("<!doctype html><title>Nothing here</title><h1>Nothing to see here.</h1>\n", {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "vary": "user-agent" },
    });
  }
  // returning nothing lets the request continue to the real site
}
