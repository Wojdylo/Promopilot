import { CHANNELS, isChannelId } from "./channels";
import { shiftDay, toDateInput } from "./dates";
import { TASK_STATUS_LABELS, type TaskStatus } from "./schemas";

/** Eksport harmonogramu do formatu iCalendar (RFC 5545), który czyta Google Calendar. */
interface IcsEvent {
  id: string;
  name: string;
  startsAt: Date;
  location: string;
}

interface IcsTask {
  id: string;
  title: string;
  description: string;
  channel: string;
  status: string;
  dueAt: Date;
  event: { name: string };
  assignee: { name: string } | null;
}

const escapeText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
const compact = (day: string) => day.replaceAll("-", "");

/** Linia może mieć najwyżej 75 bajtów. Dłuższe łamiemy, nie rozcinając polskich znaków. */
function fold(line: string): string {
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = Buffer.byteLength(char);
    if (size + bytes > 74) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  return [...parts, current].join("\r\n ");
}

export function buildIcs(events: IcsEvent[], tasks: IcsTask[], now: Date): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PromoPilot//Harmonogram//PL", "CALSCALE:GREGORIAN", "X-WR-CALNAME:PromoPilot"];

  for (const event of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:wydarzenie-${event.id}@promopilot`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(event.startsAt)}`,
      `SUMMARY:${escapeText(event.name)}`,
      `LOCATION:${escapeText(event.location)}`,
      "END:VEVENT",
    );
  }

  for (const task of tasks) {
    const due = toDateInput(task.dueAt);
    const details = [
      `Wydarzenie: ${task.event.name}`,
      `Kanał: ${isChannelId(task.channel) ? CHANNELS[task.channel].label : task.channel}`,
      `Osoba: ${task.assignee?.name ?? "nieprzypisane"}`,
      `Status: ${TASK_STATUS_LABELS[task.status as TaskStatus] ?? task.status}`,
      task.description,
    ].filter(Boolean);
    // Zadanie to termin całodniowy. Dzień końcowy w iCalendar jest wyłączny, stąd +1.
    lines.push(
      "BEGIN:VEVENT",
      `UID:zadanie-${task.id}@promopilot`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART;VALUE=DATE:${compact(due)}`,
      `DTEND;VALUE=DATE:${compact(shiftDay(due, 1))}`,
      `SUMMARY:${escapeText(task.title)}`,
      `DESCRIPTION:${escapeText(details.join("\n"))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
