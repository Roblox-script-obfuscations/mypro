// Vercel Blob client-upload token endpoint. Files go straight from the browser to Blob storage (no size limit from this function).
// Needs: a Blob store connected to the project (BLOB_READ_WRITE_TOKEN) and an UPLOAD_PASSWORD environment variable.
const { handleUpload } = require("@vercel/blob/client");
const crypto = require("crypto");

const same = (a, b) => {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ error: "POST only" }); return; }
  try {
    const json = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const pw = process.env.UPLOAD_PASSWORD;
        if (!pw) throw new Error("UPLOAD_PASSWORD is not set on the server");
        if (!clientPayload || !same(clientPayload, pw)) throw new Error("Wrong upload key");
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
