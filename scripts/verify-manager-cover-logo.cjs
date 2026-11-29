const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const { chromium } = require('playwright');
const { browserOptions, createOfflinePlayer } = require('./lib/offline-player-qa.cjs');

async function main() {
  const browser = await chromium.launch(browserOptions());
  const out = path.resolve('.tmp/manager-cover-logo-qa');
  fs.mkdirSync(out, { recursive: true });
  const code = fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js', 'utf8');
  try {
    for (const colorScheme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport: { width: 960, height: 540 }, offline: true, reducedMotion: 'reduce', colorScheme });
      try {
        const page = await context.newPage();
        const { frame, show } = await createOfflinePlayer(page, code);
        await show(1);
        const logo = frame.locator('[data-cover-tool="chatgpt"] img');
        await logo.evaluate(image => image.decode());
        const screenshot = await logo.screenshot();
        const { data, info } = await sharp(screenshot).removeAlpha().raw().toBuffer({ resolveWithObject: true });
        let darkPixels = 0;
        for (let i = 0; i < data.length; i += info.channels) {
          if (data[i] < 80 && data[i + 1] < 80 && data[i + 2] < 80) darkPixels++;
        }
        assert(darkPixels > info.width * info.height * 0.15, `ChatGPT mark must stay visible in ${colorScheme} mode; found ${darkPixels} dark pixels`);
        await page.screenshot({ path: path.join(out, `cover-${colorScheme}.png`) });
        console.log(`ChatGPT logo visible in ${colorScheme} mode (${darkPixels} dark pixels).`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
