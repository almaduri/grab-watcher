import { chromium } from "playwright";

const XPATH =
  "//div[contains(@class, 'StatusDetails__middle___')]//span[contains(@class, 'StatusDetails__textTitle___')][1]";
// const TRIGGERS = ["out for delivery", "on the way", "out of delivery"];
const TRIGGERS = ["arrived"];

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

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(grabUrl, { waitUntil: "networkidle", timeout: 45_000 });

    for (let attempt = 1; attempt <= maxChecks; attempt++) {
      await page.reload({ waitUntil: "networkidle", timeout: 45_000 });
      const locator = page.locator(`xpath=${XPATH}`);

      if ((await locator.count()) > 0) {
        const statusText = ((await locator.first().innerText()) || "").trim();
        console.log(`[${attempt}/${maxChecks}] Status: ${statusText}`);

        const matched = TRIGGERS.some((t) => statusText.toLowerCase().includes(t));
        if (matched) {
          await sendTelegram(`Grab update: ${statusText}\n${grabUrl}`);
          break;
        }
      } else {
        console.log(`[${attempt}/${maxChecks}] Status element not found.`);
      }

      if (attempt < maxChecks) {
        await sleep(intervalMs);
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
