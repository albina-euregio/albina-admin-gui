import fs from "node:fs";
import path from "path";

import { test, expect } from "@playwright/test";

import {
  changeRegion,
  clearWarningRegions,
  clickRegion,
  loginForecaster,
  setFixedTime,
  statusBadge,
  waitForGetEdit,
} from "./utils";

test.beforeEach(async ({ page }) => {
  await page.goto("");
  await loginForecaster(page);
  // Wait until Bootstrap CSS is present
  await page.waitForFunction(() => {
    return getComputedStyle(document.documentElement).getPropertyValue("--bs-font-sans-serif").includes("system-ui");
  });
  // set fixed font before comparing screenshot
  await page.addStyleTag({
    content: `
    * {
      font-family: "Noto Sans", sans-serif !important;
    }
  `,
  });
});

test("Check visible neighbors", async ({ page }) => {
  await test.step("Tyrol sees Carinthia and South Tyrol", async () => {
    await changeRegion(page, "Tyrol");
    await expect(page.locator("thead")).toContainText("Tyrol South Tyrol Carinthia");
  });
  await test.step("Carinthia sees Tyrol", async () => {
    await changeRegion(page, "Carinthia");
    await expect(page.locator("thead")).toContainText("Carinthia Tyrol");
  });
});

test("Upload media file", async ({ page }) => {
  const testDate = new Date("2024-12-24");
  const mediaText = "Es gibt ein Altschneeproblem.\nAlle Details und wo's günstiger ist findet ihr auf Lawinen.report.";
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Wednesday, December 25, 2024" }).getByTitle("edit bulletin").click();
  await page.getByTitle("[b]").click();
  await page.getByRole("button", { name: /Upload media file/ }).click();
  await page
    .getByRole("button", { name: "Choose File" })
    .setInputFiles(path.join(__dirname, "data/test_lawinenreport_norbert-lanzanasto.mp3"));
  await page.locator("#textarea-input").fill(mediaText);
  const uploadResponsePromise = page.waitForResponse(
    (response) =>
      /\/api\/media/.test(response.url()) && response.request().method() === "POST" && response.status() === 200,
  );
  await page.getByRole("button", { name: "Send" }).click();
  const now = new Date();
  await uploadResponsePromise;
  const formattedNow = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(now);
  const getPart = (type: Intl.DateTimeFormatPartTypes) => formattedNow.find((part) => part.type === type)?.value ?? "";
  const uploadedAtPattern = new RegExp(
    `${getPart("month")}/${getPart("day")}/${getPart("year")},\\s${getPart("hour")}:${getPart("minute")}:\\d{2}\\s${getPart("dayPeriod")}`,
  );
  await page.goto("https://dev.avalanche.report/media_files/AT-07/en/");
  await expect(page.getByRole("row", { name: "2024-12-25_avalanchereport_playwright.mp3" })).toContainText(
    uploadedAtPattern,
  );
  await expect(page.getByRole("row", { name: "2024-12-25_avalanchereport_playwright.txt" })).toContainText(
    uploadedAtPattern,
  );
  await page.getByRole("link", { name: "2024-12-25_avalanchereport_playwright.txt" }).click();
  await expect(page.locator("pre")).toContainText(mediaText);
});

test("JSON download", async ({ page }) => {
  const testDate = new Date("2024-12-24");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Thursday, December 19, 2024" }).getByTitle("read bulletin").click();
  await page.getByTitle("[b]").click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON format" }).click();
  const jsonDownload = await downloadPromise;
  expect(jsonDownload.suggestedFilename()).toMatch("2024-12-19_report.json");
  const downloadPath = path.join(__dirname, "../playwright/generated-data/", jsonDownload.suggestedFilename());
  await jsonDownload.saveAs(downloadPath);
  expect(fs.statSync(downloadPath).size).toBeGreaterThan(20 * 10 ** 3); // 20 KB
});

test("JSON upload", async ({ page }) => {
  const testDate = new Date("2024-12-24");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Wednesday, December 18, 2024" }).getByTitle("edit bulletin").click();
  await page.getByTitle("[b]").click();
  const fileChooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Upload bulletin in JSON" }).click();
  const fileChooser = await fileChooserPromise;
  await fileChooser.setFiles(path.join(__dirname, "data/2026-03-29_report.json"));
  const postResponse = await page.waitForResponse(
    (response) =>
      /\/api\/bulletins/.test(response.url()) &&
      response.status() === 200 &&
      response.request().method() === "POST" &&
      response.request().postDataJSON().length === 4,
  );
  const bulletinResponse = await postResponse.json();
  expect(bulletinResponse).toHaveLength(5); // 4 regions + 1 bulletin from foreign region
  await expect(page.locator(".region-thumb")).toHaveCount(5);
  await expect(page.locator(".region-thumb").getByText("Incomplete")).toBeHidden();
});

test("Preview PDF", async ({ page }) => {
  const testDate = new Date("2024-12-24");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Thursday, December 19, 2024" }).getByTitle("read bulletin").click();
  await page.getByTitle("[b]").click();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Preview bulletin (PDF)" }).click();
  const pdfDownload = await downloadPromise;
  expect(pdfDownload.suggestedFilename()).toMatch("PREVIEW_2024-12-19.pdf");
  const downloadPath = path.join(__dirname, "../playwright/generated-data/", pdfDownload.suggestedFilename());
  await pdfDownload.saveAs(downloadPath);
  expect(fs.statSync(downloadPath).size).toBeGreaterThan(10 ** 5 * 5); // 500 KB
});

test("View bulletin", async ({ page }) => {
  const testDate = new Date("2024-12-24");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByTitle("Load 7 more bulletins").click();
  await expect(page.getByText("Tuesday, December 10, 2024")).toBeVisible();
  await page.getByRole("row", { name: "Tuesday, December 10, 2024" }).getByTitle("read bulletin").click();
  await expect(page).toHaveURL(/bulletins\/2024-12-10\?readOnly=true/);
  await expect(page.getByRole("button", { name: "Edit" })).toBeHidden();
  await expect(page.locator("#map")).toBeVisible();
  await expect(page.locator("#afternoonMap")).toBeVisible();

  await page.locator(".region-thumb").filter({ hasText: "Northern Zillertal Alps" }).click();
  await page.getByRole("button", { name: "Avalanche Problems" }).click();
  await page.getByRole("button", { name: "SLAB" }).click();
  await expect(page.locator("app-matrix-parameter").getByRole("img")).toHaveScreenshot("danger-high.png", {
    maxDiffPixelRatio: 0.1,
  });

  await test.step("Navigate to next/previous day", async () => {
    await page.getByRole("button", { name: "" }).click();
    await expect(page.getByRole("button", { name: "Glockner Group + 2" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Brandenberg Alps + 5" })).toBeVisible();
    await page.getByTitle("[ctrl+right]").click();
    await expect(page.getByRole("button", { name: "Lechtal Alps East + 2" })).toBeVisible();
    await expect(page.locator("#afternoonMap")).toBeVisible();
  });

  await test.step("Foreign regions are visible", async () => {
    await expect(page.locator(".region-thumb").filter({ hasText: "Prealps + 3" })).toMatchAriaSnapshot(`
      - button "Prealps + 3"
      - button "Marta Pendesini"
      - img
      - text: / \\d+ m/
      - button ""
    `);
  });

  await test.step("External regions are visible", async () => {
    await page
      .locator("header")
      .filter({ has: page.getByRole("heading", { name: /^GeoSphere \(\d+\)$/ }) })
      .getByRole("button")
      .click();
    await expect(page.locator(".region-thumb").filter({ hasText: "Werdenfels Alps + 4" })).toMatchAriaSnapshot(`
      - button "Werdenfels Alps + 4"
      - button "Christoph Hummel"
      - img
      - text: / \\d+ m/
      - button ""
    `);

    // FIXME: SLF changed their CAAML
    // await page.locator("header").filter({ hasText: "SLF (7)" }).getByRole("button").click();
    // await expect(page.locator(".region-thumb").filter({ hasText: "Montana + 32" })).toMatchAriaSnapshot(`
    //   - button /Montana \\+ \\d+/
    //   - button
    //   - text: 
    //   - button "Incomplete"
    //   - button ""
    // `);
  });
});

test("Edit bulletin", async ({ page }) => {
  test.slow();
  const testDate = new Date("2024-12-24");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("cell", { name: "Wednesday, December 25, 2024" }).getByTitle("edit bulletin").click();
  // "missing" if a previous run cleaned up all regions
  await expect(statusBadge(page)).toContainText(/draft|missing/, { timeout: 7000 });
  await clearWarningRegions(page);
  const regionProblem = page.locator(".region-thumb").first();
  await test.step("Create new region", async () => {
    await page.getByRole("button", { name: "" }).click();
    await clickRegion(page, "Brandenberg Alps");
    await page.getByRole("button", { name: "Create region" }).click();
    await expect(regionProblem).toContainText("Brandenberg Alps");
  });
  await test.step("Create new problem", async () => {
    await page.getByTitle("New problem").click();
    await page.locator("app-avalanche-problem-detail").locator("app-avalanche-problem-icons").nth(1).click();
    await expect(page.getByRole("button", { name: "SLAB", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "SLAB", exact: true })).toHaveClass(/btn-dark/);
    await page.locator("app-avalanche-problem-detail").getByRole("button", { name: "E", exact: true }).click();
    await page.locator("app-avalanche-problem-detail").getByRole("button", { name: "W", exact: true }).click();
    await page.getByRole("checkbox", { name: "Above" }).check();
    await page.locator("app-avalanche-problem-detail").getByTitle("Treeline").nth(1).click();
    await expect(regionProblem.getByTitle("Incomplete avalanche problem")).toBeVisible();
    const snowpackSlider = page.locator("app-slider").filter({ hasText: "Snowpack Stability" }).getByRole("slider");
    await expect(snowpackSlider).toHaveClass(/ng-pristine/);
    await expect(snowpackSlider).toHaveCSS("--form-range-thumb-bg", "lightgrey");
    await page.locator("app-slider").filter({ hasText: "Snowpack Stability" }).getByRole("slider").fill("53");
    await expect(snowpackSlider).not.toHaveClass(/ng-pristine/);
    await expect(snowpackSlider).toHaveCSS("--form-range-thumb-bg", "orange");
    await page.locator("app-slider").filter({ hasText: "Frequency" }).getByRole("slider").fill("36");
    await page.locator("app-slider").filter({ hasText: "Avalanche Size" }).getByRole("slider").fill("60");
    await expect(page.locator("app-matrix-parameter").getByRole("img")).toHaveAttribute(
      "src",
      /danger_rating_considerable/,
    );
    await expect(regionProblem.getByTitle("Incomplete avalanche problem")).toBeHidden();
    await expect(regionProblem.getByText("Treeline").first()).toBeVisible();
  });
  await test.step("undo/redo", async () => {
    // undoes the whole problem, since playwright clicks the problem parameters so fast
    await page.getByTitle("Undo").click();
    await expect(page.getByRole("tab", { name: /SLAB.*Treeline/ })).toBeHidden();
    await page.getByTitle("Redo").click();
    await expect(page.getByRole("tab", { name: /SLAB.*Treeline/ })).toBeVisible();
  });
  await test.step("daytime dependency", async () => {
    await page.getByTitle("Daytime dependency").click();
    await expect(page.getByRole("tab", { name: /SLAB.*Treeline/ })).toBeVisible();
    await page.getByRole("button", { name: /Avalanche problems Afternoon/ }).click();
    await expect(page.getByRole("tab", { name: /SLAB.*Treeline/ }).nth(1)).toBeVisible();
    await expect(page.locator("#afternoonMap")).toBeVisible();
    await page.getByTitle("Daytime dependency").click();
    await page.getByRole("button", { name: "Later" }).click();
    await expect(page.locator("#afternoonMap")).toBeHidden();
    await expect(page.getByText("Forenoon")).toBeHidden();
  });
  await test.step("edit microregions", async () => {
    await page.getByTitle("Edit micro regions").click();
    await expect(page.getByText("Select regions on the map.")).toBeVisible();
    await clickRegion(page, "Karwendel Mountains East");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(regionProblem).toContainText("Brandenberg Alps + 1");
  });
  await test.step("delete problem", async () => {
    await page.getByRole("button", { name: "Avalanche problems " }).click();
    await page
      .getByRole("tab", { name: /SLAB.*Treeline/ })
      .getByTitle("Delete")
      .click();
    await expect(page.getByRole("tab", { name: /SLAB.*Treeline/ })).toBeHidden();
  });
  await test.step("delete region", async () => {
    await page.getByTitle("Delete region [del]").click();
    await expect(page.getByText("Do you want to delete this region?")).toBeVisible();
    await page.getByRole("button", { name: "Yes" }).click();
    await expect(regionProblem).not.toContainText("Brandenberg");
  });
});

test("Copy foreign region", async ({ page }) => {
  const testDate = new Date("2025-01-10");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");

  await page.getByRole("row", { name: "Saturday, January 11, 2025" }).getByRole("button").nth(1).click();
  await page.locator(".region-thumb").filter({ hasText: "Gröden" }).getByTitle("Copy region").click();
  await page.getByRole("row", { name: "Saturday, January 11, 2025 " }).getByRole("button").click();
  await expect(page.getByText("Copy warning region to another bulletin")).toBeHidden();
  await expect(page.getByText("Select regions on the map")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saturday, January 11," })).toBeVisible();
  await clickRegion(page, "Karwendel Mountains East");
  await clickRegion(page, "Brandenberg Alps");
  const responsePromise = page.waitForResponse(
    (response) =>
      /\/api\/bulletins/.test(response.url()) && response.status() === 200 && response.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "Create region" }).click();
  await responsePromise;
  await page.reload();
  await expect(page.locator(".region-thumb").filter({ hasText: "Brandenberg Alps + 1" })).toMatchAriaSnapshot(`
    - button "Brandenberg Alps + 1"
    - button "Playwright"
    - img
    - img
    - button ""
    - button ""
  `);
  await page.locator(".region-thumb").filter({ hasText: "Brandenberg Alps + 1" }).getByTitle("Delete region").click();
  await page.getByRole("button", { name: "Yes" }).click();
});

test("Load bulletin from the day before", async ({ page }) => {
  test.slow();
  const testDate = new Date("2024-12-21");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await test.step("load into empty bulletin", async () => {
    await page.getByRole("row", { name: "Sunday, December 22, 2024" }).getByTitle("edit bulletin").click();
    await expect(statusBadge(page)).toContainText(/missing|draft/, { timeout: 7000 });
    await clearWarningRegions(page);
    await expect(page.locator(".region-thumb")).not.toBeVisible();
    await test.step("Load from the day before", async () => {
      await page.getByTitle("[b]").click();
      await page.getByRole("button", { name: "Load bulletin from the day before" }).click();
      const responsePromise = page.waitForResponse(
        (response) =>
          /\/api\/bulletins/.test(response.url()) &&
          response.status() === 200 &&
          response.request().method() === "POST",
      );
      await page.getByRole("dialog").getByRole("button", { name: "Yes" }).click();
      await responsePromise;
      await expect(statusBadge(page)).toContainText("draft");
      await expect(page.getByRole("heading", { name: "Tyrol (4)" })).toBeVisible();
      for (const region of [
        "Northern Zillertal Alps",
        "Brandenberg Alps + 5",
        "Lechtal Alps West + 3",
        "Kitzbühel Alps Wildseeloder + 2",
      ]) {
        await expect(page.locator(".region-thumb").filter({ hasText: region })).toBeVisible();
      }
      await waitForGetEdit(page);
    });
  });
  await test.step("Load into existing bulletin", async () => {
    await page.getByTitle("[b]").click();
    await page.getByRole("button", { name: "Load bulletin from the day before" }).click();
    const responsePromise = page.waitForResponse(
      (response) =>
        /\/api\/bulletins/.test(response.url()) && response.status() === 200 && response.request().method() === "POST",
    );
    await page.getByRole("dialog").getByRole("button", { name: "Yes" }).click();
    await responsePromise;
    await expect(statusBadge(page)).toContainText("draft");
    await expect(page.getByRole("heading", { name: "Tyrol (4)" })).toBeVisible();
    await expect(page.locator(".region-thumb")).toContainText([
      "Northern Zillertal Alps",
      "Brandenberg Alps + 5",
      "Lechtal Alps West + 3",
      "Kitzbühel Alps Wildseeloder + 2",
    ]);
    await waitForGetEdit(page);
  });
  await clearWarningRegions(page);
  await expect(page.locator(".region-thumb")).not.toBeVisible();
});

test("Update -> Resubmit -> Republish", async ({ page }) => {
  // the full submit/publish/edit round trip is slow against the CI dev server
  test.slow();
  const testDate = new Date("2024-12-21");
  await setFixedTime(page, testDate);
  await page.reload();
  // register response listeners before the triggering click, otherwise a fast response can be missed
  const getEditPromise = waitForGetEdit(page);
  await page.getByRole("row", { name: "Friday, December 20, 2024" }).getByTitle("edit bulletin").click();
  await getEditPromise;
  const badge = statusBadge(page);
  await expect(badge).not.toContainText("missing");
  if (!/draft|updated/.test((await badge.textContent()) ?? "")) {
    await page.getByRole("button", { name: "Edit" }).click();
  }
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByRole("dialog")).toMatchAriaSnapshot(`
    - dialog:
      - document:
        - paragraph: "Do you want to submit the bulletin? Regions not rated: Central Karnian Alps, Ankogel Group, Goldberg Group, Saualpe"
        - button "Yes"
        - button "No"
  `);
  const submitResponsePromise = page.waitForResponse(
    (response) =>
      /\/api\/bulletins\/submit/.test(response.url()) &&
      response.status() === 200 &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Yes" }).click();
  await submitResponsePromise;
  await expect(badge).toContainText("resubmitted");
  await page.getByRole("button", { name: "Publish now (no messages)" }).click();
  await expect(page.getByRole("dialog")).toMatchAriaSnapshot(`
    - dialog:
      - document:
        - paragraph: "Do you want to publish the bulletin? Regions not rated: Central Karnian Alps, Ankogel Group, Goldberg Group, Saualpe"
        - button "Yes"
        - button "No"
  `);
  const publishResponsePromise = page.waitForResponse(
    (response) =>
      /\/api\/bulletins\/publish/.test(response.url()) &&
      response.status() === 200 &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Yes" }).click();
  await publishResponsePromise;
  await expect(badge).toContainText("republished");
  const saveResponsePromise = page.waitForResponse(
    (response) =>
      /\/api\/bulletins/.test(response.url()) &&
      response.status() === 200 &&
      response.request().method() === "POST" &&
      response.request().postDataJSON().length === 4, // 4 bulletin regions are posted
  );
  await page.getByRole("button", { name: "Edit" }).click();
  await saveResponsePromise;
  await expect(badge).toContainText("updated");
});

test("Post bulletin ahead of DST change", async ({ page }) => {
  const testDate = new Date("2025-03-29");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Sunday, March 30, 2025" }).getByTitle("edit bulletin").click();

  await test.step("Verify validity date of bulletin Sa->So", async () => {
    await clearWarningRegions(page);
    const putResponse = page.waitForResponse(
      (response) =>
        /\/api\/bulletins/.test(response.url()) && response.status() === 200 && response.request().method() === "PUT",
    );
    await test.step("Create new region", async () => {
      await page.getByRole("button", { name: "" }).click();
      await clickRegion(page, "Brandenberg Alps");
      await page.getByRole("button", { name: "Create region" }).click();
    });
    // Wait for POST and verify validity in request body
    const response = await putResponse;
    const putBulletins = response.request().postDataJSON();
    expect(putBulletins.validity).toEqual({
      from: "2025-03-29T16:00:00.000Z",
      until: "2025-03-30T15:00:00.000Z",
    });
    const receivedBulletin = await response.json();
    expect(receivedBulletin).toHaveLength(1);
    expect(receivedBulletin[0].validity).toEqual({
      from: "2025-03-29T16:00:00Z",
      until: "2025-03-30T15:00:00Z",
    });
  });

  // Go one day forward and repeat
  await test.step("Verify validity date of bulletin So->SMo", async () => {
    await page.getByTitle("[ctrl+right]").click();
    await clearWarningRegions(page);
    const putResponse = page.waitForResponse(
      (response) =>
        /\/api\/bulletins/.test(response.url()) && response.status() === 200 && response.request().method() === "PUT",
    );
    await test.step("Create new region", async () => {
      await page.getByRole("button", { name: "" }).click();
      await clickRegion(page, "Brandenberg Alps");
      await page.getByRole("button", { name: "Create region" }).click();
    });
    // Wait for POST and verify validity in request body
    const response = await putResponse;
    const putBulletins = response.request().postDataJSON();
    expect(putBulletins.validity).toEqual({
      from: "2025-03-30T15:00:00.000Z",
      until: "2025-03-31T15:00:00.000Z",
    });
    const receivedBulletin = await response.json();
    expect(receivedBulletin).toHaveLength(1);
    expect(receivedBulletin[0].validity).toEqual({
      from: "2025-03-30T15:00:00Z",
      until: "2025-03-31T15:00:00Z",
    });
  });
});

test("Textcat", async ({ page }) => {
  const testDate = new Date("2025-03-29");
  await setFixedTime(page, testDate);
  await page.reload();
  await changeRegion(page, "Tyrol");
  await page.getByRole("row", { name: "Tuesday, April 1, 2025" }).getByTitle("edit bulletin").click();
  const snowpackStructure = page.locator("#region-form-snowpack-structure");
  // bulletin updates are debounced, wait for them to be saved
  const deleteSnowpackStructureText = async () => {
    const updateResponsePromise = page.waitForResponse(
      (response) =>
        /\/api\/bulletins\/[^/?]+\?/.test(response.url()) &&
        response.status() === 200 &&
        response.request().method() === "POST",
    );
    await snowpackStructure.getByTitle("Delete", { exact: true }).click();
    await updateResponsePromise;
  };

  await test.step("Check existing text", async () => {
    await page.getByTitle("[shift+1]").click();
    await page.getByRole("button", { name: "Avalanche problems" }).click();
    await page.getByRole("button", { name: "low Wet snow SLAB" }).click();
    await page.getByRole("button", { name: "Description of avalanche" }).click();
    await page.getByRole("button", { name: "Show translations" }).nth(1).click();
    await expect(page.locator(".panel-open").last()).toMatchAriaSnapshot({ name: "textcat-texts.yaml" });
  });

  await test.step("Create new Snowpack structure texts", async () => {
    await page.getByRole("button", { name: "Snowpack structure" }).click();
    // remove leftovers of previous (failed) runs, the new sentence would be appended otherwise
    if (await snowpackStructure.getByRole("textbox").inputValue()) {
      await deleteSnowpackStructureText();
    }
    await snowpackStructure.getByTitle("Edit").click();

    const sentenceSelector = page
      .locator("iframe")
      .contentFrame()
      .locator("label")
      .filter({ hasText: "Advice_01 — {backcountry" })
      .getByRole("combobox");
    await sentenceSelector.press("ArrowDown");
    await sentenceSelector.selectOption("Empfehlung08");
    await page.locator("iframe").contentFrame().getByRole("button", { name: "Add sentence" }).click();
    await page.locator("iframe").contentFrame().getByText("Advice_08 — {⚠ ").click();
    await page.locator("iframe").contentFrame().getByRole("listbox").selectOption("1");
    await page.locator("iframe").contentFrame().getByRole("button", { name: "Save" }).click();
    await expect(page.getByTitle("Edit").nth(1)).toBeVisible();
    await page.getByRole("button", { name: " Show translations" }).first().click();
    await expect(page.locator("app-avalanche-bulletin")).toMatchAriaSnapshot({ name: "textcat-advice-08.yaml" });
  });

  await test.step("Edit existing sentence", async () => {
    await snowpackStructure.getByTitle("Edit").click();
    await expect(page.locator("iframe").contentFrame().locator("#app")).toMatchAriaSnapshot({
      name: "textcat-edit-existing-sentence.yaml",
    });
    await page.getByRole("button", { name: "×" }).click();
  });

  await test.step("Delete text", async () => {
    await deleteSnowpackStructureText();
    await expect(snowpackStructure).toMatchAriaSnapshot(`
    - text: Description of snowpack structure
    - button ""
    - button ""
    - button ""
    - button ""
    - textbox [disabled]
    `);
  });
});
