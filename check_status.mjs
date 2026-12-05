import { chromium } from "playwright";

const PLATFORMS = {
  grab: {
    label: "Grab",
    matchUrl: (url) => /grab\.com/i.test(url),
    xpath:
      "//div[contains(@class, 'StatusDetails__middle___')]//span[contains(@class, 'StatusDetails__textTitle___')][1]",
    isTriggered: (statusText) => {
      const triggers = ["out for delivery", "on the way", "out of delivery"];
      return triggers.some((t) => statusText.toLowerCase().includes(t));
    },
  },
  shopeefood: {
    label: "ShopeeFood",
    matchUrl: (url) => /shopeefood\.co\.id/i.test(url),
    xpath: "//h2[contains(@class, 'StatusHero_statusTitle__')]",
    isTriggered: (statusText) => {
      const normalized = statusText.trim().toLowerCase();
      return (
        normalized.length > 0 &&
        normalized !== "restoran menyiapkan pesananmu"
      );
    },
  },
};

function detectPlatform(url) {
  for (const cfg of Object.values(PLATFORMS)) {
    if (cfg.matchUrl(url)) return cfg;
  }
  throw new Error(`Unsupported delivery URL: ${url}`);
}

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
  const orderUrl = process.env.GRAB_URL;
  if (!orderUrl) {
    throw new Error("Missing GRAB_URL environment variable");
  }

  const platform = detectPlatform(orderUrl);
  const maxChecks = 240;
  const intervalMs = 30_000;

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(orderUrl, { waitUntil: "domcontentloaded", timeout: 45_000 });
    await sleep(3_000);

    for (let attempt = 1; attempt <= maxChecks; attempt++) {
      try {
        await page.reload({ waitUntil: "domcontentloaded", timeout: 45_000 });
        await sleep(3_000);

        const locator = page.locator(`xpath=${platform.xpath}`);
        if ((await locator.count()) > 0) {
          const statusText = ((await locator.first().innerText()) || "").trim();
          console.log(`[${platform.label}] [${attempt}/${maxChecks}] Status: ${statusText}`);

          if (platform.isTriggered(statusText)) {
            await sendTelegram(`${platform.label} update: ${statusText}\n${orderUrl}`);
            break;
          }
        } else {
          console.log(`[${platform.label}] [${attempt}/${maxChecks}] Status element not found.`);
        }
      } catch (err) {
        console.log(`[${platform.label}] [${attempt}/${maxChecks}] Check warning: ${err.message}`);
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
    await sendTelegram(`Order watcher error: ${err.message}\n${process.env.GRAB_URL || ""}`);
  } catch (tgErr) {
    console.error("Failed to send error alert to Telegram:", tgErr);
  }
  process.exit(1);
});
