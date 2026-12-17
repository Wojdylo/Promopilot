import { expect, test, type Page } from "@playwright/test";

const future = (days: number) => new Date(Date.now() + days * 24 * 60 * 60_000).toISOString().slice(0, 10);

async function login(page: Page) {
  await page.goto("/logowanie");
  await page.getByLabel("Logowanie testowe").fill("test@test");
  await page.getByRole("button", { name: "Zaloguj testowo" }).click();
  await expect(page.getByRole("heading", { name: /^Cześć/ })).toBeVisible();
  // Status modelu wczytuje przeglądarka, więc od tej chwili strona jest już interaktywna.
  await expect(page.getByText("połączony")).toBeVisible();
  // Onboarding pojawia się tylko przy pierwszym logowaniu.
  const dialog = page.getByRole("dialog");
  if (await dialog.isVisible()) {
    await dialog.getByRole("button", { name: "Dalej" }).click();
    await dialog.getByRole("button", { name: "Dalej" }).click();
    await dialog.getByRole("button", { name: "Zaczynam" }).click();
    await expect(dialog).toBeHidden();
  }
}

test("nowe wydarzenie → plan → posty", async ({ page }, { project }) => {
  const name = `Koncert testowy ${project.name}`;
  await login(page);

  await page.goto("/wydarzenia/nowe");
  await page.getByRole("button", { name: "Dalej" }).click();
  await expect(page.getByText("Uzupełnij pole „Nazwa”.")).toBeVisible();
  await page.getByLabel("Nazwa wydarzenia").fill(name);
  await page.getByLabel("Data").fill(future(30));
  await page.getByLabel("Godzina rozpoczęcia").fill("19:00");
  await page.getByLabel("Miejsce").fill("Plac przed ratuszem");
  await page.getByRole("button", { name: "Dalej" }).click();
  await page.getByLabel("Grupa docelowa").fill("mieszkańcy miasta");
  await page.getByLabel("Cel", { exact: true }).fill("pełny plac");
  await page.getByRole("button", { name: "Dalej" }).click();
  await page.getByText("Instagram", { exact: true }).click();
  await page.getByText("Plakaty", { exact: true }).click();
  await page.getByRole("button", { name: "Dalej" }).click();
  await page.getByRole("button", { name: "Zapisz i zaproponuj plan" }).click();

  // Plan powstaje sam, a zadania dopiero po zatwierdzeniu.
  await expect(page.getByRole("heading", { name: "Propozycja planu" })).toBeVisible();
  await page.getByText("Jeden wieczór, wielu znajomych").click();
  await page.getByLabel(/^Osoba odpowiedzialna/).first().selectOption({ index: 1 });
  await page.getByRole("button", { name: "Zatwierdź plan (6 zadań)" }).click();
  await expect(page.getByRole("heading", { name: "Zatwierdzony plan" })).toBeVisible();
  await expect(page.getByText("Jeden wieczór, wielu znajomych")).toBeVisible();

  await page.getByRole("link", { name: "Zadania", exact: true }).click();
  await expect(page.getByText("Publikacja zapowiedzi")).toHaveCount(2);

  await page.getByRole("link", { name: "Posty", exact: true }).click();
  await page.getByRole("button", { name: "Przygotuj brakujące (2)" }).click();
  await expect(page.getByText("Szkice są gotowe")).toBeVisible();
  const post = page.getByRole("region", { name: "Post na Instagram" });
  await expect(post).toContainText("Plac przed ratuszem");
  await post.getByRole("button", { name: "Edytuj" }).click();
  await post.getByRole("textbox").fill("Nasza własna treść");
  await post.getByRole("button", { name: "Zapisz" }).click();
  await post.getByRole("button", { name: "Zatwierdź" }).click();
  await expect(post.getByText("Zatwierdzony", { exact: true })).toBeVisible();

  // Czat proponuje zmianę, a zapis następuje po zgodzie.
  await page.getByRole("button", { name: "Zapytaj agenta" }).click();
  await page.getByLabel("Wiadomość do agenta").fill("Dodaj zadanie: relacja z przygotowań");
  await page.getByRole("button", { name: "Wyślij" }).click();
  await expect(page.getByText("Nowe zadanie: Relacja z przygotowań")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Zatwierdź" }).click();
  await expect(page.getByText("Zatwierdzona", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Zamknij czat" }).click();
  await page.getByRole("link", { name: "Zadania", exact: true }).click();
  await expect(page.getByText("Relacja z przygotowań")).toBeVisible();
});

test("ekrany mieszczą się na szerokość i nie zgłaszają błędów", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await login(page);
  for (const path of ["/", "/wydarzenia", "/wydarzenia/nowe", "/harmonogram", "/harmonogram?widok=tydzien", "/ustawienia", "/statystyki"]) {
    await page.goto(path);
    await expect(page.locator("h1")).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  expect(errors).toEqual([]);
});

test("pliki do pobrania i ochrona przed niezalogowanymi", async ({ page, request }) => {
  expect((await request.get("/api/calendar")).status()).toBe(400);
  await login(page);
  const ics = await page.request.get("/api/calendar");
  expect(await ics.text()).toContain("BEGIN:VCALENDAR");

  await page.goto("/wydarzenia");
  await page.getByRole("link", { name: /Kino plenerowe/ }).click();
  await page.getByRole("link", { name: "Raport", exact: true }).click();
  const link = page.getByRole("link", { name: "Pobierz PDF" });
  const pdf = await page.request.get((await link.getAttribute("href"))!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
});
