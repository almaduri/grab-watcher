import { chromium } from "playwright";

const XPATH =
  "//div[contains(@class, 'StatusDetails__middle___')]//span[contains(@class, 'StatusDetails__textTitle___')][1]";
const TRIGGERS = ["out for delivery", "on the way", "out of delivery"];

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
  if (!grabUrl) {
    throw new Error("Missing GRAB_URL environment variable");
  }

  const maxChecks = 240;
  const intervalMs = 30_000;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(grabUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await sleep(3_000);

    for (let attempt = 1; attempt <= maxChecks; attempt++) {
      try {
        await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
        await sleep(3_000);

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
      } catch (err) {
        console.log(`[${attempt}/${maxChecks}] Check warning: ${err.message}`);
      }

      if (attempt < maxChecks) {
        await sleep(intervalMs);
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch(async (err) => {
  console.error(err);
  try {
    await sendTelegram(`Grab watcher error: ${err.message}\n${process.env.GRAB_URL || ""}`);
  } catch (tgErr) {
    console.error("Failed to send error alert to Telegram:", tgErr);
  }
  process.exit(1);
});
