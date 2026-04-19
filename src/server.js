const fs = require("fs/promises");
const path = require("path");
const express = require("express");
const multer = require("multer");

const { generateLotteryImage } = require("./generate");

const app = express();
const DEFAULT_PORT = Number.parseInt(process.env.PORT || "3000", 10);

const ROOT = path.resolve(__dirname, "..");
const CSV_DIR = path.resolve(ROOT, "csv");
const IMAGES_DIR = path.resolve(ROOT, "images");
const OUTPUT_DIR = path.resolve(ROOT, "output");
const TEMPLATE_PATH = path.resolve(ROOT, "templates", "upload.html");

const upload = multer({ storage: multer.memoryStorage() });

async function ensureDirs() {
  await Promise.all([
    fs.mkdir(CSV_DIR, { recursive: true }),
    fs.mkdir(IMAGES_DIR, { recursive: true }),
    fs.mkdir(OUTPUT_DIR, { recursive: true })
  ]);
}

function escapeHtml(input) {
  return String(input)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function renderUploadPage({
  message = "",
  outputImageUrl = "",
  uploadedCsvName = "",
  uploadedImages = []
} = {}) {
  const template = await fs.readFile(TEMPLATE_PATH, "utf8");
  const messageHtml = message ? `<p class="message">${escapeHtml(message)}</p>` : "";
  const resultHtml = outputImageUrl
    ? `<section class="result"><h2>生成結果</h2><img src="${outputImageUrl}" alt="生成されたくじ画像" /></section>`
    : "";
  const csvHtml = uploadedCsvName
    ? `<div class="upload-csv"><strong>CSV:</strong> ${escapeHtml(uploadedCsvName)}</div>`
    : "";
  const imageListHtml = uploadedImages
    .map(
      (image) =>
        `<article class="upload-item"><img src="${image.previewUrl}" alt="${escapeHtml(image.name)}" /><div class="upload-name">${escapeHtml(image.name)}</div></article>`
    )
    .join("");
  const uploadSummaryHtml =
    uploadedCsvName || uploadedImages.length > 0
      ? `<section class="upload-summary"><h2>アップロード内容</h2>${csvHtml}<div class="upload-count">画像: ${uploadedImages.length}件</div><div class="upload-grid">${imageListHtml}</div></section>`
      : "";

  return template
    .replace("{{MESSAGE}}", messageHtml)
    .replace("{{UPLOAD_SUMMARY}}", uploadSummaryHtml)
    .replace("{{RESULT}}", resultHtml);
}

function imageExtensionForUpload(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".png" || ext === ".jpg" || ext === ".jpeg") return ext;
  const mt = String(file.mimetype || "").toLowerCase();
  if (mt === "image/png") return ".png";
  if (mt === "image/jpeg") return ".jpg";
  return ".png";
}

async function processGeneration(files) {
  await ensureDirs();

  const csvFile = files?.csvFile?.[0];
  const imageFiles = files?.images || [];

  if (!csvFile) {
    const error = new Error("CSVファイルは必須です。");
    error.statusCode = 400;
    throw error;
  }

  if (imageFiles.length === 0) {
    const error = new Error("画像ファイルを1つ以上アップロードしてください。");
    error.statusCode = 400;
    throw error;
  }

  const csvPath = path.resolve(CSV_DIR, "cards.csv");
  await fs.writeFile(csvPath, csvFile.buffer);

  const uploadedImages = [];
  const stamp = Date.now();
  await Promise.all(
    imageFiles.map(async (file) => {
      const idFromName = path.parse(file.originalname).name.trim();
      if (!idFromName) return;
      const ext = imageExtensionForUpload(file);
      const savedFileName = `${idFromName}${ext}`;
      const imagePath = path.resolve(IMAGES_DIR, savedFileName);
      await fs.writeFile(imagePath, file.buffer);
      uploadedImages.push({
        name: savedFileName,
        previewUrl: `/images/${encodeURIComponent(savedFileName)}?t=${stamp}`
      });
    })
  );

  const result = await generateLotteryImage({
    csvPath,
    imagesDir: IMAGES_DIR,
    outputPath: path.resolve(OUTPUT_DIR, "result.jpg")
  });

  const outputImageUrl = `/output/result.jpg?t=${Date.now()}`;
  return {
    message: `生成完了: 有効行 ${result.validRows}件 / 無効行 ${result.invalidRows}件 / 描画カード ${result.renderedCards}件`,
    uploadedCsvName: csvFile.originalname,
    uploadedImages,
    outputImageUrl,
    downloadUrl: "/output/result.jpg"
  };
}

app.use("/output", express.static(OUTPUT_DIR));
app.use("/images", express.static(IMAGES_DIR));

app.get("/", async (_req, res) => {
  const html = await renderUploadPage();
  res.send(html);
});

app.post(
  "/generate",
  upload.fields([
    { name: "csvFile", maxCount: 1 },
    { name: "images", maxCount: 5000 }
  ]),
  async (req, res) => {
    try {
      const { message, outputImageUrl, uploadedCsvName, uploadedImages } = await processGeneration(req.files);
      const html = await renderUploadPage({
        message,
        outputImageUrl,
        uploadedCsvName,
        uploadedImages
      });
      return res.send(html);
    } catch (error) {
      console.error(error);
      const html = await renderUploadPage({ message: `生成に失敗しました: ${error.message}` });
      return res.status(error.statusCode || 500).send(html);
    }
  }
);

app.post(
  "/api/generate",
  upload.fields([
    { name: "csvFile", maxCount: 1 },
    { name: "images", maxCount: 5000 }
  ]),
  async (req, res) => {
    try {
      const payload = await processGeneration(req.files);
      return res.json({ ok: true, ...payload });
    } catch (error) {
      console.error(error);
      return res.status(error.statusCode || 500).json({
        ok: false,
        message: `生成に失敗しました: ${error.message}`
      });
    }
  }
);

ensureDirs()
  .then(() => {
    const maxPortRetries = 20;

    function startServer(port, retriesLeft) {
      const server = app.listen(port, () => {
        console.log(`アップロード画面: http://localhost:${port}`);
      });

      server.on("error", (error) => {
        if (error.code === "EADDRINUSE" && retriesLeft > 0) {
          console.warn(`[warn] Port ${port} is in use. Trying ${port + 1}...`);
          startServer(port + 1, retriesLeft - 1);
          return;
        }

        console.error("Failed to start server:", error);
        process.exit(1);
      });
    }

    startServer(DEFAULT_PORT, maxPortRetries);
  })
  .catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });
