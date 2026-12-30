import { chromium } from "playwright";
import { commands } from "../src/commands.js";

const base = process.env.APP_URL ?? "http://127.0.0.1:4173";
const browser = await chromium.launch({
  executablePath: "/usr/bin/google-chrome",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

const failures = [];

async function checkViewport(name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cmd");
  const count = await page.locator(".cmd").count();
  if (count !== commands.length) failures.push(`${name}: listed ${count}, expected ${commands.length}`);

  const startTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  const startToggle = await page.locator("[data-theme-toggle]").evaluate((button) => ({
    label: button.getAttribute("aria-label"),
    text: button.textContent.trim(),
    icon: Boolean(button.querySelector("svg")),
  }));
  if (startToggle.text) failures.push(`${name}: theme toggle still shows text "${startToggle.text}"`);
  if (!startToggle.icon) failures.push(`${name}: theme toggle is missing an icon`);
  if (startToggle.label !== (startTheme === "dark" ? "Switch to light mode" : "Switch to dark mode")) {
    failures.push(`${name}: theme toggle label was ${startToggle.label}`);
  }
  await page.locator("[data-theme-toggle]").click();
  const toggledTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (!toggledTheme || toggledTheme === startTheme) {
    failures.push(`${name}: theme toggle did not change data-theme`);
  }
  const toggledLabel = await page.locator("[data-theme-toggle]").getAttribute("aria-label");
  if (toggledLabel !== (toggledTheme === "dark" ? "Switch to light mode" : "Switch to dark mode")) {
    failures.push(`${name}: theme toggle label after click was ${toggledLabel}`);
  }
  await page.waitForSelector(".sequence-stage .sequence");
  if (!(await page.locator(".sequence-stage .sequence").count())) {
    failures.push(`${name}: sequence missing after theme toggle`);
  }
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".cmd");
  const persistedTheme = await page.evaluate(() => document.documentElement.dataset.theme);
  if (persistedTheme !== toggledTheme) {
    failures.push(`${name}: theme ${toggledTheme} did not survive reload`);
  }
  const persistedToggle = await page.locator("[data-theme-toggle]").evaluate((button) => ({
    label: button.getAttribute("aria-label"),
    text: button.textContent.trim(),
    icon: Boolean(button.querySelector("svg")),
  }));
  if (persistedToggle.text) failures.push(`${name}: theme toggle text returned after reload`);
  if (!persistedToggle.icon) failures.push(`${name}: theme toggle icon missing after reload`);
  if (persistedToggle.label !== (persistedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode")) {
    failures.push(`${name}: theme toggle label after reload was ${persistedToggle.label}`);
  }

  await page.locator(".cmd").first().click();
  await page.waitForSelector(".sequence-stage .sequence");
  const diagram = await page.locator(".sequence-stage .sequence").count();
  if (!diagram) failures.push(`${name}: sequence view did not render`);

  for (const command of commands) {
    console.log(`${name}: ${command.id}`);
    await page.locator(`.cmd[data-id="${command.id}"]`).click();
    await page.waitForSelector(".player .caption");
    await page.locator("[data-action=step]").click();
    await page.locator("[data-beat='0']").click();
    const play = page.locator("[data-action=play]");
    if ((await play.innerText()) === "Pause") await play.click();
    const syntax = await page.locator("h2").innerText();
    if (!syntax.includes(command.syntax.split(" ")[0])) {
      failures.push(`${name}: ${command.id} syntax heading was ${syntax}`);
    }
    for (let index = 0; index < command.steps.length; index += 1) {
      const label = await page.locator(".step-label").innerText();
      const caption = await page.locator(".caption").innerText();
      if (!label.includes(`Step ${index + 1} of ${command.steps.length}`)) {
        failures.push(`${name}: ${command.id} label ${label} at ${index}`);
        break;
      }
      if (!caption.trim()) failures.push(`${name}: ${command.id} empty caption ${index}`);
      const pods = await page.locator(".pod").count();
      const extras = await page.locator(".extra").count();
      if (pods + extras < 0) failures.push("impossible");
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 8);
      if (overflow) failures.push(`${name}: ${command.id} step ${index + 1} overflows the page`);
      const arrows = await page.locator(".seq-msg").count();
      if (arrows < 1) failures.push(`${name}: ${command.id} step ${index + 1} has no sequence arrows`);
      if (index < command.steps.length - 1) {
        await page.locator("[data-action=step]").click();
        await page.locator("[data-action=step]").click();
      }
    }
  }

  await page.locator("#term-input").fill("kubectl drain node-a --ignore-daemonsets");
  await page.locator("#term-form").evaluate((form) => form.requestSubmit());
  await page.waitForFunction(() => location.hash.includes("drain"));
  await page.locator(".search").fill("rollout");
  const filtered = await page.locator(".cmd").count();
  if (filtered < 3) failures.push(`${name}: search for rollout found ${filtered}`);

  await page.screenshot({ path: `/tmp/kubectl-${name}.png`, fullPage: true });
  if (errors.length) failures.push(`${name} page errors: ${errors.join("; ")}`);
  await page.close();
}

try {
  await checkViewport("desktop", 1280, 900);
  await checkViewport("mobile", 390, 844);
} finally {
  await browser.close();
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`Verified ${commands.length} commands on desktop and mobile.`);
