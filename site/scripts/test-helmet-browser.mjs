// Invoke with a Playwright Browser and the built site's local homepage URL.
// The browser belongs to the caller. Each case owns a fresh isolated context.
import assert from "node:assert/strict";

const surface = "[data-orbit]";
const backdrop = "[data-helmet-backdrop]";

const prepare = async (page, url, background, backend) => {
  await page.addInitScript((forceGl) => {
    if (forceGl) {
      Object.defineProperty(navigator, "gpu", { value: undefined });
    }
  }, backend === "webgl2");

  await page.route(url, async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    const options = { background, seed: 113, sound: true, autoplay: backend !== "webgl2" };
    const value = JSON.stringify(options).replaceAll('"', "&quot;");
    const body = html.replace(/data-options="[^"]*"/u, `data-options="${value}"`);
    assert.notEqual(body, html);
    await route.fulfill({ response, body });
  });

  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => !document.querySelector("[data-playback]").hidden);
};

const loseContext = async (page) => {
  await page.evaluate(() => {
    const canvas = document.querySelector("[data-orbit] canvas");
    canvas.dataset.original = "true";
    canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext();
  });
  await page.waitForSelector("[data-renderer] canvas:not([data-original])");
  assert.equal(await page.locator(surface).getAttribute("data-playing"), null);
  assert.ok(await page.locator("[data-playback]").isVisible());
};

const resize = async (page, width, height) => {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(() => {
    const area = document.querySelector("[data-orbit]");
    area.dataset.testFrames = String(Number(area.dataset.testFrames ?? 0) + 1);

    return Number(area.dataset.testFrames) >= 3;
  });
  await page.locator(surface).evaluate((area) => delete area.dataset.testFrames);
};

const checkPausedInput = async (page) => {
  const orbit = page.locator(surface);
  const canvas = orbit.locator("canvas");
  // The composited backdrop can vary by one color level even with a still canvas.
  // Isolate the helmet after verifying the full-page field and its dimensions.
  await page.addStyleTag({ content: `${backdrop} { visibility: hidden }` });
  await orbit.focus();
  const before = await canvas.screenshot();
  await orbit.press("ArrowLeft");
  const turned = await canvas.screenshot();
  assert.ok(!turned.equals(before), "ArrowLeft must redraw the paused pose");
  assert.ok(turned.equals(await canvas.screenshot()), "Manual inspection must stay paused");
};

const exercise = async (page, backend, background) => {
  const play = page.locator("[data-playback]");
  await resize(page, 1180, 800);
  assert.equal(await page.locator(`${surface} canvas, ${backdrop}`).count(), 0);
  await play.click();
  await page.waitForSelector(`[data-renderer="${backend}"] canvas`, { timeout: 15_000 });
  await play.click();
  await resize(page, 1280, 860);

  if (background === "full-page") {
    await page.waitForFunction(() => {
      const field = document.querySelector("[data-helmet-backdrop]");
      const area = document.querySelector("[data-orbit]");
      const scale = area.querySelector("canvas").width / area.clientWidth;

      return (
        field.width === Math.round(field.clientWidth * scale) &&
        field.height === Math.round(field.clientHeight * scale)
      );
    });
  } else {
    assert.equal(await page.locator(backdrop).count(), 0);
  }

  if (backend === "webgl2") {
    await loseContext(page);
  }

  await checkPausedInput(page);
  await page.locator("stark-helmet").evaluate((root) => root.remove());
  assert.equal(await page.locator(backdrop).count(), 0);
};

const runCase = async (browser, url, backend, background) => {
  const page = await browser.newPage({
    reducedMotion: backend === "webgpu" ? "reduce" : "no-preference",
  });

  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });

  try {
    await prepare(page, url, background, backend);
    await exercise(page, backend, background);
    assert.deepEqual(errors, [], `${backend} / ${background}`);
  } finally {
    await page.close();
  }
};

const checkHomepage = async (browser, url) => {
  const page = await browser.newPage({ reducedMotion: "reduce" });

  try {
    await page.goto(url, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await resize(page, 320, 568);
    const phone = await page.locator(surface).boundingBox();
    const copy = await page.locator(".catalog-copy").boundingBox();
    assert.ok(phone.y >= copy.y + copy.height && phone.y + phone.height <= 568);
    const sound = await page.locator("[data-sound]").boundingBox();
    assert.ok(sound.x + sound.width <= 320);
    await resize(page, 768, 1024);
    const tablet = await page.locator(surface).boundingBox();
    const intro = await page.locator(".catalog-copy").boundingBox();
    assert.ok(tablet.width > phone.width && tablet.x >= intro.x + intro.width);
    assert.equal(await page.locator(`${surface} canvas`).count(), 0);
    await page.locator("[data-playback]").click();
    await page.waitForSelector("[data-renderer] canvas");
  } finally {
    await page.close();
  }
};

export const testHelmetBrowser = async (browser, url) => {
  await checkHomepage(browser, url);
  const cases = ["none", "full-page", "boxed"];
  await Promise.all(cases.map((bg) => runCase(browser, url, "webgl2", bg)));
  await Promise.all(cases.map((bg) => runCase(browser, url, "webgpu", bg)));
};
