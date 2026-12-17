import "dotenv/config";
import type { ChannelId } from "@/domain/channels";
import { fromWarsawInput, offsetToDueDate, shiftDay, toDateInput } from "@/domain/dates";
import type { ChannelResult, TaskStatus } from "@/domain/schemas";
import { db } from "@/lib/db";
import { cleanDemo } from "./clean-demo";

/**
 * Dane przykładowe: 2 zakończone wydarzenia z raportami i 1 nadchodzące.
 * Osoby i wydarzenia są zmyślone. Można uruchamiać wielokrotnie: najpierw usuwa poprzednie przykłady.
 */
const today = toDateInput(new Date());
const inDays = (days: number, time: string) => fromWarsawInput(shiftDay(today, days), time);

interface DemoTask {
  channel: ChannelId;
  offset: number;
  title: string;
  status: TaskStatus;
  assigneeId: string;
}

interface DemoEvent {
  name: string;
  startsAt: Date;
  location: string;
  audience: string;
  goal: string;
  targetAttendance: number;
  channels: ChannelId[];
  notes: string;
  slogan: string;
  keyMessages: string[];
  tasks: DemoTask[];
  post: { channel: ChannelId; content: string };
  report?: {
    attendance: number;
    channelResults: ChannelResult[];
    notes: string;
    minutesWithout: number;
    minutesWith: number;
    summary: string;
    lessons: string[];
  };
}

async function main() {
  await cleanDemo();
  const person = (name: string, email: string, jobTitle: string) =>
    db.member.create({ data: { name: `${name} (przykład)`, email, jobTitle, isDemo: true, onboardedAt: new Date() } });
  const ola = await person("Ola", "ola@example.com", "Social media");
  const kuba = await person("Kuba", "kuba@example.com", "Grafika");

  const events: DemoEvent[] = [
    {
      name: "Wieczór planszówek",
      startsAt: inDays(-62, "18:00"),
      location: "Dom kultury, sala klubowa",
      audience: "osoby nowe w mieście",
      goal: "Ułatwić nowym osobom poznanie ludzi",
      targetAttendance: 80,
      channels: ["instagram", "facebook", "poster"],
      notes: "Gry na miejscu, wstęp wolny.",
      slogan: "Twój ruch!",
      keyMessages: ["Nie musisz znać zasad.", "Przyjdź sam, wyjdź z ekipą.", "Wstęp jest wolny."],
      tasks: [
        { channel: "poster", offset: -15, title: "Druk plakatów", status: "DONE", assigneeId: kuba.id },
        { channel: "instagram", offset: -10, title: "Post ze szczegółami", status: "DONE", assigneeId: ola.id },
      ],
      post: { channel: "instagram", content: "Nie znasz tu jeszcze nikogo? 🎲 Zagraj z nami! Gry czekają na miejscu, a wstęp jest wolny.\n\n#planszówki #gry" },
      report: {
        attendance: 94,
        channelResults: [
          { channel: "instagram", reach: 3200, engagement: 260 },
          { channel: "facebook", reach: 1900, engagement: 75 },
          { channel: "poster", reach: null, engagement: null },
        ],
        notes: "Dużo osób przyszło ze znajomymi. Plakaty zawisły dopiero 5 dni przed wydarzeniem.",
        minutesWithout: 600,
        minutesWith: 240,
        summary: "Na wydarzenie przyszły 94 osoby przy celu 80. Najwięcej reakcji zebrał Instagram.",
        lessons: [
          "Rozwieście plakaty co najmniej 10 dni przed wydarzeniem.",
          "Zachęcajcie w postach do oznaczania znajomych, bo wiele osób przyszło w grupach.",
          "Zapytajcie uczestników przy wejściu, skąd wiedzą o wydarzeniu, żeby ocenić plakaty.",
        ],
      },
    },
    {
      name: "Kino plenerowe w parku",
      startsAt: inDays(-27, "20:00"),
      location: "Park miejski, duża polana",
      audience: "mieszkańcy okolicy",
      goal: "Wspólny wieczór na świeżym powietrzu",
      targetAttendance: 250,
      channels: ["instagram", "facebook", "tiktok", "email"],
      notes: "Koce na miejscu. W razie deszczu pokaz w sali.",
      slogan: "Film, koc i park",
      keyMessages: ["Weź znajomych, koce mamy my.", "Seans zaraz po zmroku.", "Deszcz nas nie zatrzyma."],
      tasks: [
        { channel: "email", offset: -10, title: "Wysyłka zaproszenia", status: "DONE", assigneeId: ola.id },
        { channel: "tiktok", offset: -5, title: "Rolka zza kulis", status: "DONE", assigneeId: kuba.id },
      ],
      post: { channel: "facebook", content: "Masz wolny wieczór? Wpadnij do parku! 🎬 Rozkładamy koce i włączamy film. W razie deszczu przenosimy się do sali.\n\n#kinoplenerowe" },
      report: {
        attendance: 205,
        channelResults: [
          { channel: "instagram", reach: 5400, engagement: 410 },
          { channel: "facebook", reach: 2600, engagement: 120 },
          { channel: "tiktok", reach: 8100, engagement: 690 },
          { channel: "email", reach: 1500, engagement: 85 },
        ],
        notes: "Prognoza deszczu zniechęciła część osób, a informacja o sali pojawiła się późno.",
        minutesWithout: 840,
        minutesWith: 330,
        summary: "Przyszło 205 osób przy celu 250, czyli 82% planu. Najwięcej reakcji przyniósł TikTok, a najmniej mail.",
        lessons: [
          "Zacznijcie publikować rolki wcześniej, bo TikTok zebrał najwięcej reakcji.",
          "Podajcie plan na wypadek deszczu już w pierwszym poście.",
          "Wyślijcie krótkie przypomnienie mailem w dniu wydarzenia.",
        ],
      },
    },
    {
      name: "Noc z muzyką na żywo",
      startsAt: inDays(16, "19:00"),
      location: "Klub muzyczny, duża scena",
      audience: "miłośnicy muzyki na żywo",
      goal: "Pokazać młode lokalne zespoły",
      targetAttendance: 300,
      channels: ["instagram", "facebook", "tiktok", "poster", "screen"],
      notes: "Grają trzy lokalne zespoły. Wejście od 18:30.",
      slogan: "Słyszysz nas? Wpadnij!",
      keyMessages: ["Na scenie są ludzie z Twojego miasta.", "Trzy zespoły jednego wieczoru.", "Zabierz znajomych."],
      tasks: [
        { channel: "poster", offset: -15, title: "Druk plakatów", status: "IN_PROGRESS", assigneeId: kuba.id },
        { channel: "tiktok", offset: -14, title: "Nagranie zapowiedzi", status: "TODO", assigneeId: ola.id },
        { channel: "screen", offset: -12, title: "Zgłoszenie slajdu na ekrany", status: "TODO", assigneeId: kuba.id },
        { channel: "instagram", offset: -10, title: "Przedstawienie zespołów", status: "TODO", assigneeId: ola.id },
        { channel: "facebook", offset: -2, title: "Przypomnienie o wydarzeniu", status: "TODO", assigneeId: ola.id },
        { channel: "instagram", offset: 1, title: "Podziękowanie i zdjęcia", status: "TODO", assigneeId: ola.id },
      ],
      post: { channel: "instagram", content: "Te zespoły grają tuż obok Ciebie. Czas je usłyszeć 🎸 Trzy lokalne składy, jeden wieczór.\n\n#muzyka #koncert" },
    },
  ];

  for (const { slogan, keyMessages, tasks, post, report, ...event } of events) {
    const { id } = await db.event.create({ data: { ...event, isDemo: true } });
    const plan = await db.campaignPlan.create({
      data: {
        eventId: id, status: "APPROVED", slogans: [slogan], keyMessages, proposedTasks: [], chosenSlogan: slogan, model: "przykład", approvedAt: new Date(),
      },
    });
    await db.task.createMany({
      data: tasks.map(({ offset, ...task }) => ({ ...task, eventId: id, planId: plan.id, dueAt: offsetToDueDate(event.startsAt, offset) })),
    });
    // Przykładowe posty podpisujemy jako ludzkie, żeby nie udawały wyników żadnego modelu.
    await db.post.create({
      data: { eventId: id, channel: post.channel, versions: { create: { number: 1, content: post.content, author: "HUMAN", action: "EDIT" } } },
    });
    if (report) await db.eventReport.create({ data: { ...report, eventId: id, status: "APPROVED", approvedAt: new Date() } });
    await db.activityLog.create({ data: { summary: `Dodano przykładowe wydarzenie: ${event.name}`, eventId: id } });
  }
  console.log(`Dodano przykładowe wydarzenia: ${events.length}. Usuniesz je poleceniem: npm run db:clean-demo`);
}

main().finally(() => db.$disconnect());
