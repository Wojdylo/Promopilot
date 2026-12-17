import { expect, test } from "@playwright/test";

/** Zrzuty ekranu do README. Uruchom: ZRZUTY=1 npx playwright test screenshots */
test.skip(!process.env.ZRZUTY, "Zrzuty powstają tylko na życzenie.");

test("zrzuty ekranu", async ({ page }, { project }) => {
  await page.goto("/logowanie");
  await page.getByLabel("Logowanie testowe").fill("test@test");
  await page.getByRole("button", { name: "Zaloguj testowo" }).click();
  await expect(page.getByText("połączony")).toBeVisible();
  const dialog = page.getByRole("dialog");
  if (await dialog.isVisible()) {
    await dialog.getByRole("button", { name: "Zamknij" }).click();
    await expect(dialog).toBeHidden();
  }
  const shot = async (name: string, dark = false) => {
    await page.emulateMedia({ colorScheme: dark ? "dark" : "light" });
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `docs/zrzuty/${name}-${project.name}.png` });
  };
  const openEvent = async (name: RegExp, tab: string) => {
    await page.goto("/wydarzenia");
    await page.getByRole("link", { name }).click();
    await page.getByRole("link", { name: tab, exact: true }).click();
    await expect(page.getByRole("link", { name: tab, exact: true })).toHaveAttribute("aria-current", "page");
  };

  await page.goto("/");
  await shot("pulpit");
  await shot("pulpit-ciemny", true);
  await openEvent(/Noc z muzyką/, "Plan");
  if (await page.getByRole("button", { name: "Zaproponuj nowy" }).isVisible()) {
    await page.getByRole("button", { name: "Zaproponuj nowy" }).click();
  }
  await expect(page.getByRole("heading", { name: "Propozycja planu" })).toBeVisible();
  await expect(page.getByText("Propozycja planu jest gotowa")).toBeHidden({ timeout: 15_000 });
  await shot("plan");
  await openEvent(/Noc z muzyką/, "Posty");
  if (!(await page.getByRole("region", { name: "Post na Facebook" }).isVisible())) {
    await page.getByRole("button", { name: "Post na Facebook" }).click();
    await expect(page.getByText("Szkic jest gotowy")).toBeVisible();
  }
  await expect(page.getByText("Szkic jest gotowy")).toBeHidden({ timeout: 15_000 });
  await shot("posty");
  await openEvent(/Noc z muzyką/, "Zadania");
  await page.getByRole("button", { name: "Zapytaj agenta" }).click();
  await page.getByLabel("Wiadomość do agenta").fill("Dodaj zadanie: relacja z przygotowań");
  await page.getByRole("button", { name: "Wyślij" }).click();
  await expect(page.getByText("Nowe zadanie: Relacja z przygotowań").last()).toBeVisible();
  await shot("czat");
  await openEvent(/Kino plenerowe/, "Raport");
  await shot("raport");
  for (const [name, path] of [["harmonogram", "/harmonogram"], ["ustawienia", "/ustawienia"], ["statystyki", "/statystyki"], ["nowe", "/wydarzenia/nowe"]]) {
    await page.goto(path);
    await shot(name);
  }
});
