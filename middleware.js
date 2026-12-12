// Vercel Routing Middleware: command-line clients get a decoy page instead of the site.
export const config = { matcher: "/(.*)" };

const TOOLS = /curl|wget|httpie|powershell|python|go-http|libwww|aiohttp|axios|node-fetch|undici|okhttp|java\/|ruby|perl|postman|insomnia/i;
// public file links stay readable for any client; protected files are guarded inside /api/file
const FILE = /^\/tools\/(?:raw\/|[a-z0-9]{3,30}\/(?:raw\/)?)?[a-z0-9]{16,48}\/[\w.\-]+\.[A-Za-z0-9]{1,5}$/;

export default function middleware(request) {
  const path = new URL(request.url).pathname;
  if (FILE.test(path) || path === "/404") return;
  const ua = request.headers.get("user-agent") || "";
  if (!ua || TOOLS.test(ua)) {
    return new Response("<!doctype html><title>Nothing here</title><h1>Nothing to see here.</h1>\n", {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "vary": "user-agent" },
    });
  }
  // returning nothing lets the request continue to the real site
}
