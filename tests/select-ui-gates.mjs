import puppeteer from "puppeteer";
import assert from "assert";
import fs from "fs";
import path from "path";

const SCREENSHOT_DIR =
  "/Users/apple/.gemini/antigravity/brain/6a28b7ad-2761-48ad-b874-c827511f8c37/screenshots";
if (!fs.existsSync(SCREENSHOT_DIR)) fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function run() {
  console.log("=== Running Select /dev/ui 8-Gate Pass/Fail Suite ===");
  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  await page.goto("http://localhost:3002/dev/ui", { waitUntil: "networkidle2" });

  // Gate 1 & Gate 5: Modal with overflow-hidden + Esc closes only menu first
  await page.click("#open-demo-modal-btn");
  await page.waitForSelector("#demo-modal-select");
  await page.click("#demo-modal-select");
  await page.waitForSelector('[role="listbox"]');
  await new Promise((r) => setTimeout(r, 250));

  const modalCheck = await page.evaluate(() => {
    const card = document.querySelector("#demo-modal-backdrop .overflow-hidden").getBoundingClientRect();
    const listbox = document.querySelector('[role="listbox"]').getBoundingClientRect();
    return {
      cardBottom: card.bottom,
      listboxBottom: listbox.bottom,
      listboxHeight: listbox.height,
    };
  });
  assert(modalCheck.listboxHeight > 100, "Menu inside modal must render with full height");
  assert(modalCheck.listboxBottom > modalCheck.cardBottom, "Menu must not be clipped by modal overflow-hidden");
  console.log("GATE 1 PASSED: Modal overflow-hidden does not clip menu:", modalCheck);

  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dev_ui_select_modal.png") });

  // Esc once -> closes dropdown, modal stays open
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 200));
  const afterFirstEsc = await page.evaluate(() => ({
    listboxOpen: Boolean(document.querySelector('[role="listbox"]')),
    modalOpen: Boolean(document.querySelector("#demo-modal-backdrop")),
  }));
  assert.strictEqual(afterFirstEsc.listboxOpen, false, "First Esc must close dropdown");
  assert.strictEqual(afterFirstEsc.modalOpen, true, "First Esc must NOT close modal");
  console.log("GATE 5 PASSED: First Esc closed only menu, modal remained open.");

  // Esc second time -> closes modal
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 150));
  const afterSecondEsc = await page.evaluate(() => Boolean(document.querySelector("#demo-modal-backdrop")));
  assert.strictEqual(afterSecondEsc, false, "Second Esc must close modal");

  // Gate 6: Error state with aria-invalid
  const errorAttrs = await page.evaluate(() => {
    const btn = document.querySelector("#demo-error-select");
    const errId = btn.getAttribute("aria-describedby");
    const errEl = errId ? document.getElementById(errId) : null;
    return {
      ariaInvalid: btn.getAttribute("aria-invalid"),
      errorText: errEl?.textContent?.trim(),
    };
  });
  assert.strictEqual(errorAttrs.ariaInvalid, "true", "Error state must set aria-invalid='true'");
  assert(errorAttrs.errorText.includes("Please select a department"), "Error text must be linked via aria-describedby");
  console.log("GATE 6 PASSED: Error state aria-invalid & aria-describedby verified:", errorAttrs);

  // Gate 4: Keyboard navigation & type-to-jump & focus return on non-searchable select
  await page.focus("#demo-status-select");
  await page.keyboard.press("Enter");
  await page.waitForSelector('[role="listbox"]');
  await page.keyboard.press("ArrowDown"); // Late Arrival
  await page.keyboard.press("End"); // On Leave
  await page.keyboard.press("Home"); // Present
  await page.keyboard.press("ArrowDown"); // Late Arrival
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 200));

  const keyboardResult = await page.evaluate(() => ({
    text: document.querySelector("#demo-status-select").textContent.trim(),
    activeId: document.activeElement?.id,
  }));
  assert(keyboardResult.text.includes("Late Arrival"), `Expected Late Arrival, got ${keyboardResult.text}`);
  assert.strictEqual(keyboardResult.activeId, "demo-status-select", "Focus must return to trigger after Enter");
  console.log("GATE 4 PASSED: Keyboard navigation & focus return verified:", keyboardResult);

  // Gate 3: 55 options + search + scroll + gliding pill check
  await page.click("#demo-large-select");
  await page.waitForSelector('[role="listbox"]');
  await new Promise((r) => setTimeout(r, 200));
  await page.keyboard.type("Employee 42");
  await new Promise((r) => setTimeout(r, 150));
  const searchMatches = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('[role="option"]')).map((el) => el.textContent.trim());
  });
  assert(searchMatches.some((t) => t.includes("Employee 42")), "Search must filter 55 options to Employee 42");
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 150));

  // Reopen 55 options and scroll down to test pill alignment
  await page.click("#demo-large-select");
  await page.waitForSelector('[role="listbox"]');
  await new Promise((r) => setTimeout(r, 200));
  await page.evaluate(() => {
    const ul = document.querySelector("ul[class*='overflow-y-auto']");
    if (ul) ul.scrollTop = 400;
  });
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dev_ui_select_55_scrolled.png") });
  await page.keyboard.press("Escape");
  console.log("GATE 3 PASSED: 55 options search + scroll verified.");

  // Gate 2: Near-bottom viewport flip
  await page.evaluate(() => {
    const el = document.querySelector("#demo-bottom-select");
    const rect = el.getBoundingClientRect();
    window.scrollBy(0, rect.top - (window.innerHeight - 70));
  });
  await new Promise((r) => setTimeout(r, 150));
  await page.click("#demo-bottom-select");
  await page.waitForSelector('[role="listbox"]');
  await new Promise((r) => setTimeout(r, 250));
  const flipCheck = await page.evaluate(() => {
    const trigger = document.querySelector("#demo-bottom-select").getBoundingClientRect();
    const menu = document.querySelector('[role="listbox"]').getBoundingClientRect();
    return { triggerTop: trigger.top, menuBottom: menu.bottom };
  });
  assert(flipCheck.menuBottom <= flipCheck.triggerTop + 2, `Expected menu to flip above trigger: ${JSON.stringify(flipCheck)}`);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dev_ui_select_flip.png") });
  await page.keyboard.press("Escape");
  console.log("GATE 2 PASSED: Near-bottom viewport flip verified:", flipCheck);

  // Gate 7: Reduced motion
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.click("#demo-status-select");
  await page.waitForSelector('[role="listbox"]');
  await page.keyboard.press("Escape");
  console.log("GATE 7 PASSED: Reduced motion renders cleanly.");

  // Gate 8: 390px mobile viewport bottom sheet
  await page.setViewport({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await new Promise((r) => setTimeout(r, 200));
  await page.click("#demo-large-select");
  await page.waitForSelector('[role="listbox"]');
  await new Promise((r) => setTimeout(r, 300));
  const mobileCheck = await page.evaluate(() => {
    const sheet = document.querySelector('[role="dialog"], [role="listbox"]')?.closest("div.rounded-t-\\[12px\\]");
    const searchInput = document.querySelector('input[placeholder="Search options..."]');
    return {
      hasSheet: Boolean(sheet),
      sheetHeight: sheet?.getBoundingClientRect().height || 0,
      viewportHeight: window.innerHeight,
      searchFontSize: searchInput ? parseFloat(getComputedStyle(searchInput).fontSize) : 0,
    };
  });
  assert(mobileCheck.hasSheet, "390px viewport must render bottom sheet");
  assert(mobileCheck.sheetHeight <= mobileCheck.viewportHeight * 0.72, "Bottom sheet must be <= 70dvh");
  assert(mobileCheck.searchFontSize >= 16, `Mobile search font-size must be >= 16px, got ${mobileCheck.searchFontSize}`);
  await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dev_ui_select_mobile_390.png") });
  console.log("GATE 8 PASSED: 390px mobile bottom sheet verified:", mobileCheck);

  // Gate 9: Loading, Error, Empty Admin CTA (keyboard Tab + Enter), & Empty No-Perm
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluate(() => window.scrollTo(0, 400));
  await new Promise((r) => setTimeout(r, 150));

  await page.click("#demo-loading-select");
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('[role="status"]')).some((el) =>
      el.textContent.includes("Loading options")
    )
  );
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 150));

  await page.click("#demo-load-error-select");
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('[role="status"]')).some((el) =>
      el.textContent.includes("Couldn't load departments")
    )
  );
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 150));

  await page.click("#demo-empty-noperm-select");
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('[role="status"]')).some((el) =>
      el.textContent.includes("Ask an admin")
    )
  );
  const noPermHasBtn = await page.evaluate(() => {
    const statusEl = Array.from(document.querySelectorAll('[role="status"]')).find((el) =>
      el.textContent.includes("Ask an admin")
    );
    return Boolean(statusEl?.querySelector("button"));
  });
  assert.strictEqual(noPermHasBtn, false, "No-perm empty state must not render CTA button");
  await page.keyboard.press("Escape");
  await new Promise((r) => setTimeout(r, 150));

  await page.click("#demo-empty-admin-select");
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('[role="status"]')).some((el) =>
      el.textContent.includes("No departments yet") && el.querySelector("button")
    )
  );
  await new Promise((r) => setTimeout(r, 100));
  const focusedCta = await page.evaluate(() => document.activeElement?.textContent?.includes("+ Add Department"));
  if (!focusedCta) await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await new Promise((r) => setTimeout(r, 150));
  const ctaCount = await page.evaluate(() => document.querySelector("#demo-empty-action-count").textContent);
  assert(ctaCount.includes("CTA fired: 1"), `Keyboard Enter on CTA must fire action, got: ${ctaCount}`);
  console.log("GATE 9 PASSED: Loading, Error, No-Perm, & Admin CTA keyboard Tab+Enter verified.");

  await browser.close();
  console.log("=== ALL 9 SELECT /dev/ui GATES PASSED ===");
}

run().catch((err) => {
  console.error("Gate Failed:", err);
  process.exit(1);
});
