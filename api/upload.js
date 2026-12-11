// Vercel Blob client-upload token endpoint. Files go straight from the browser to Blob storage (no size limit from this function).
// Needs a Blob store connected to the project (BLOB_READ_WRITE_TOKEN). Optional: TURNSTILE_SECRET to require a human check.
const { handleUpload } = require("@vercel/blob/client");
module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const secret = process.env.TURNSTILE_SECRET;
        if (secret) { // human check on every upload when Turnstile is configured
          if (!clientPayload) throw new Error("Human check missing");
          const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: new URLSearchParams({ secret, response: String(clientPayload) }) });
          const j = await r.json();
          if (!j.success) throw new Error("Human check failed");
        }
        if (!/\.(mp3|mp4)$/i.test(pathname)) throw new Error("Only .mp3 and .mp4 files are allowed");
        return {
          allowedContentTypes: ["audio/mpeg", "audio/mp3", "video/mp4"],
          maximumSizeInBytes: 1024 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
      onUploadCompleted: async () => {},
    });
    res.status(200).json(json);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
};
