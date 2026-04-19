const fs = require("fs/promises");
const path = require("path");
const puppeteer = require("puppeteer");

const { readCardsCsv } = require("./csvReader");
const { buildHtml } = require("./layoutBuilder");

const CONFIG = {
    csvPath: path.resolve("csv", "cards.csv"),
    imagesDir: path.resolve("images"),
    templatePath: path.resolve("templates", "layout.html"),
    outputPath: path.resolve("output", "result.jpg"),
    viewportWidth: 1200,
    /** Puppeteer `setContent` max wait (ms). `networkidle0` often times out; use `load` + higher limit. */
    navigationTimeoutMs: 120000,
    footerTitle: "【注意事項】",
    footerLines: [
        "・当たりカード含め、初期傷など一部損傷箇所がある場合がございます。",
        "・商品の返金・交換はできません。ご了承の上でご購入をお願い致します。",
        "・一部、発送のみの商品があります。",
        "・ラストワン賞があるものは最後のくじを引くと当たります。",
        "・ポイント変換専用カード、何かのPSAは複数枚封入されております。",
        "・還元率の記載があるものは、何かのPSAは複数枚封入されております。",
        "・ホストアドレスが同一の複数アカウントが確認された場合、発送をお断りする場合がございます。"
    ]
};

function createConfig(overrides = {}) {
    return {
        ...CONFIG,
        ...overrides,
        footerLines: overrides.footerLines ? overrides.footerLines : CONFIG.footerLines,
        footerTitle: overrides.footerTitle ? overrides.footerTitle : CONFIG.footerTitle,
        navigationTimeoutMs: overrides.navigationTimeoutMs ?? CONFIG.navigationTimeoutMs
    };
}

async function ensureOutputDir(outputPath) {
    const outputDir = path.dirname(outputPath);
    await fs.mkdir(outputDir, { recursive: true });
}

async function fileExists(filePath) {
    try {
        await fs.access(filePath);
        return true;
    } catch {
        return false;
    }
}

/** Try .png, then .jpg / .jpeg (first existing file wins). */
const IMAGE_VARIANTS = [
    { ext: ".png", mime: "image/png" },
    { ext: ".jpg", mime: "image/jpeg" },
    { ext: ".jpeg", mime: "image/jpeg" }
];

async function findCardImage(imagesDir, id) {
    for (const { ext, mime }
        of IMAGE_VARIANTS) {
        const imagePath = path.resolve(imagesDir, `${id}${ext}`);
        if (await fileExists(imagePath)) {
            return { imagePath, mime };
        }
    }
    return null;
}

async function attachImageDataUrls(cards, imagesDir, logger = console) {
    logger.log("[step] Checking card image files...");

    const checks = cards.map(async(card) => {
        const found = await findCardImage(imagesDir, card.id);
        if (!found) {
            logger.warn(`[warn] Missing image skipped: ${card.id} (.png / .jpg / .jpeg)`);
            return null;
        }
        const imageBuffer = await fs.readFile(found.imagePath);
        const imageSrc = `data:${found.mime};base64,${imageBuffer.toString("base64")}`;
        return {...card, imageSrc };
    });

    const withNulls = await Promise.all(checks);
    return withNulls.filter(Boolean);
}

async function renderJpg(html, outputPath, viewportWidth, logger = console, navigationTimeoutMs = 120000) {
    logger.log("[step] Rendering HTML with Puppeteer...");
    const browser = await puppeteer.launch({ headless: true });

    try {
        const page = await browser.newPage();
        await page.setDefaultNavigationTimeout(navigationTimeoutMs);
        await page.setViewport({ width: viewportWidth, height: 1200, deviceScaleFactor: 2 });
        await page.setContent(html, {
            waitUntil: "load",
            timeout: navigationTimeoutMs
        });
        await page.evaluate(async() => {
            const imagePromises = Array.from(document.images)
                .filter((img) => !img.complete)
                .map(
                    (img) =>
                    new Promise((resolve) => {
                        img.onload = img.onerror = resolve;
                    })
                );

            await Promise.all(imagePromises);
            if (document.fonts && document.fonts.ready) {
                await Promise.race([
                    document.fonts.ready,
                    new Promise((resolve) => {
                        setTimeout(resolve, 10000);
                    })
                ]);
            }
        });

        // Ensure the screenshot captures dynamic full content height.
        await page.screenshot({
            path: outputPath,
            type: "jpeg",
            quality: 95,
            fullPage: true
        });
    } finally {
        await browser.close();
    }

    logger.log(`[done] Output generated: ${outputPath}`);
}

async function run() {
    return generateLotteryImage();
}

async function generateLotteryImage(overrides = {}, logger = console) {
    const config = createConfig(overrides);

    console.log("[start] Lottery image generation started.");
    await ensureOutputDir(config.outputPath);

    console.log("[step] Reading CSV...");
    const { cards, invalidRows } = await readCardsCsv(config.csvPath, logger);
    logger.log(`[info] Valid rows: ${cards.length}, Invalid rows skipped: ${invalidRows}`);

    const cardsWithImages = await attachImageDataUrls(cards, config.imagesDir, logger);
    logger.log(`[info] Cards with existing images: ${cardsWithImages.length}`);

    if (cardsWithImages.length === 0) {
        throw new Error("No valid cards with images were found. Nothing to render.");
    }

    logger.log("[step] Building HTML layout...");
    const html = await buildHtml({
        templatePath: config.templatePath,
        cards: cardsWithImages,
        footerTitle: config.footerTitle,
        footerLines: config.footerLines
    });

    await renderJpg(html, config.outputPath, config.viewportWidth, logger, config.navigationTimeoutMs);
    logger.log("[finish] Completed successfully.");

    return {
        outputPath: config.outputPath,
        validRows: cards.length,
        invalidRows,
        renderedCards: cardsWithImages.length
    };
}

if (require.main === module) {
    run().catch((error) => {
        console.error("[error] Generation failed.");
        console.error(error);
        process.exitCode = 1;
    });
}

module.exports = {
    generateLotteryImage
};