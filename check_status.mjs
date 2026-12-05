import { chromium } from "playwright";

const XPATH =
  "//div[contains(@class, 'StatusDetails__middle___')]//span[contains(@class, 'StatusDetails__textTitle___')][1]";
// const TRIGGERS = ["out for delivery", "on the way", "out of delivery"];
const TRIGGERS = ["arrived"];
// Temporary test overrides (delete these test lines and uncomment above when done):
// const XPATH_ORIG = XPATH;
const TEST_XPATH = "//table//tbody//tr[1]//td[1]";
const TEST_TRIGGERS = ["cierra"];

async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const url = `https://api.telegram.org/bot${token}/sendMessage`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
  });

  if (!res.ok) {
    throw new Error(`Telegram API failed: ${res.status} ${await res.text()}`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  const grabUrl = process.env.GRAB_URL;
  const maxChecks = 10;
  const intervalMs = 30_000;
  // Temporary test settings (delete these two lines when done):
  const testMaxChecks = 2;
  const testIntervalMs = 5_000;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    // await page.goto(grabUrl, { waitUntil: "networkidle", timeout: 45_000 });
    await page.goto(grabUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });

    // for (let attempt = 1; attempt <= maxChecks; attempt++) {
    for (let attempt = 1; attempt <= testMaxChecks; attempt++) {
      // await page.reload({ waitUntil: "networkidle", timeout: 45_000 });
      await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
      // const locator = page.locator(`xpath=${XPATH}`);
      const locator = page.locator(`xpath=${TEST_XPATH}`);

      if ((await locator.count()) > 0) {
        const statusText = ((await locator.first().innerText()) || "").trim();
        // console.log(`[${attempt}/${maxChecks}] Status: ${statusText}`);
        console.log(`[${attempt}/${testMaxChecks}] Status: ${statusText}`);

        // const matched = TRIGGERS.some((t) => statusText.toLowerCase().includes(t));
        const matched = TEST_TRIGGERS.some((t) => statusText.toLowerCase().includes(t));
        if (matched) {
          await sendTelegram(`Grab update: ${statusText}\n${grabUrl}`);
          break;
        }
      } else {
        // console.log(`[${attempt}/${maxChecks}] Status element not found.`);
        console.log(`[${attempt}/${testMaxChecks}] Status element not found.`);
      }

      // if (attempt < maxChecks) {
      if (attempt < testMaxChecks) {
        // await sleep(intervalMs);
        await sleep(testIntervalMs);
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
