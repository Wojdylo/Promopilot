import { describe, expect, it } from "vitest";
import { currentWeek, fromWarsawInput, offsetToDueDate, planningWindow, toDateInput, toTimeInput } from "@/domain/dates";
import { checkFacts, findPlaceholders } from "@/domain/fact-check";
import { containsPersonalData, redactPersonalData } from "@/domain/privacy";
import { eventSchema } from "@/domain/schemas";

describe("daty", () => {
  it("czyta czas polski latem i zimą", () => {
    expect(fromWarsawInput("2027-05-14", "19:30").toISOString()).toBe("2027-05-14T17:30:00.000Z");
    expect(fromWarsawInput("2027-01-14", "19:30").toISOString()).toBe("2027-01-14T18:30:00.000Z");
  });

  it("odtwarza wartości pól formularza", () => {
    const date = fromWarsawInput("2027-05-14", "00:15");
    expect([toDateInput(date), toTimeInput(date)]).toEqual(["2027-05-14", "00:15"]);
  });

  it("liczy termin przez zmianę czasu bez przesunięcia dnia", () => {
    // Zmiana czasu na letni: 28 marca 2027.
    const due = offsetToDueDate(fromWarsawInput("2027-04-02", "20:00"), -10);
    expect([toDateInput(due), toTimeInput(due)]).toEqual(["2027-03-23", "12:00"]);
  });

  it("skraca plan, gdy do wydarzenia zostało mało czasu", () => {
    const event = fromWarsawInput("2027-05-14", "19:00");
    expect(planningWindow(event, fromWarsawInput("2027-01-01", "10:00"))).toEqual({ from: -21, to: 3 });
    expect(planningWindow(event, fromWarsawInput("2027-05-06", "23:30"))).toEqual({ from: -8, to: 3 });
    expect(planningWindow(event, fromWarsawInput("2027-05-14", "08:00"))?.from).toBeCloseTo(0);
    expect(planningWindow(event, fromWarsawInput("2027-05-15", "00:10"))).toBeNull();
  });

  it("wyznacza tydzień od poniedziałku do niedzieli", () => {
    const { start, end } = currentWeek(fromWarsawInput("2027-05-16", "22:00")); // niedziela
    expect([toDateInput(start), toDateInput(end)]).toEqual(["2027-05-10", "2027-05-16"]);
  });
});

describe("kontrola faktów", () => {
  const event = {
    name: "Juwenalia",
    startsAt: fromWarsawInput("2027-05-14", "19:00"), // piątek
    location: "Plac przed ratuszem",
    audience: "mieszkańcy miasta",
    goal: "500 osób",
    targetAttendance: 500,
    notes: "Wejście od 18:00. Bilety 20 zł.",
  };

  it("przepuszcza treść zgodną z wydarzeniem", () => {
    const post = "W piątek, 14 maja (14.05.2027) o 19:00 widzimy się przed ratuszem! Wejście od 18:00, bilety 20 zł.";
    expect(checkFacts(post, event)).toEqual([]);
  });

  it.each([
    ["Widzimy się 15 maja!", "15 maja"],
    ["Zapraszamy 14.06", "14.06"],
    ["Do zobaczenia w sobotę", "sobotę"],
    ["Startujemy o 20", "o 20"],
    ["Start 21:30", "21:30"],
    ["Wstęp 35 zł", "35 zł"],
    ["Zapisy: https://zmyslone.pl/zapisy", "zmyslone.pl"],
    ["Oznacz @zmyslony.profil", "@zmyslony.profil"],
  ])("ostrzega przed: %s", (post, fragment) => {
    expect(checkFacts(post, event).join(" ")).toContain(fragment);
  });

  it("nie myli liczby osób i dni z godziną", () => {
    expect(checkFacts("Powalczymy o 500 osób. Zostało nam o 3 dni mniej.", event)).toEqual([]);
  });

  it("znajduje miejsca do uzupełnienia", () => {
    expect(findPlaceholders("Gra [UZUPEŁNIJ: nazwa zespołu]!")).toHaveLength(1);
  });
});

describe("dane osobowe", () => {
  it("maskuje e-mail, telefon, PESEL i numer indeksu", () => {
    const text = "Kontakt: jan@example.com, 500 600 700, +48501502503, PESEL 99010112345, indeks: 123456";
    const safe = redactPersonalData(text);
    for (const secret of ["jan@", "500 600", "501502503", "99010112345", "123456"]) expect(safe).not.toContain(secret);
  });

  it("nie rusza zwykłych liczb", () => {
    expect(containsPersonalData("14 maja 2027, 19:00, 500 osób, budynek B-7, bilety 1 200 sztuk")).toBe(false);
  });
});

describe("formularz wydarzenia", () => {
  const valid = {
    name: "Koncert", date: "2027-05-14", time: "19:00", location: "Klub", audience: "studenci", goal: "frekwencja",
    targetAttendance: null, channels: ["instagram"], notes: "",
  };
  it("przyjmuje poprawne dane", () => expect(eventSchema.safeParse(valid).success).toBe(true));
  it("wymaga kanału i poprawnej godziny", () => {
    expect(eventSchema.safeParse({ ...valid, channels: [] }).success).toBe(false);
    expect(eventSchema.safeParse({ ...valid, time: "25:00" }).success).toBe(false);
  });
});
