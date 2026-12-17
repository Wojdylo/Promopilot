import { UserFacingError } from "./errors";

/**
 * Kolejka generowania. Karta graficzna obsługuje jeden model naraz,
 * więc prośby wykonują się po kolei, a czekający widzą swoje miejsce.
 */
interface Job {
  key: string;
  memberId: string;
  eventId: string;
  start: () => void;
  onPosition: (position: number) => void;
}

export interface JobInfo {
  /** Identyfikuje pracę, np. „plan:<id>”. Dwie takie same nie mogą czekać jednocześnie. */
  key: string;
  memberId: string;
  eventId: string;
  /** Liczba prac przed nami; 0 oznacza, że zaczynamy. */
  onPosition?: (position: number) => void;
}

const MAX_JOBS_PER_MEMBER = 3;

export class GenerationQueue {
  private jobs: Job[] = [];

  async run<T>(info: JobInfo, work: () => Promise<T>): Promise<T> {
    if (this.jobs.some((job) => job.key === info.key)) {
      throw new UserFacingError("Ta treść właśnie powstaje. Poczekaj chwilę na wynik.");
    }
    if (this.jobs.filter((job) => job.memberId === info.memberId).length >= MAX_JOBS_PER_MEMBER) {
      throw new UserFacingError("Masz już kilka zadań w kolejce. Poczekaj, aż się skończą.");
    }

    const turn = Promise.withResolvers<void>();
    const job: Job = { ...info, start: turn.resolve, onPosition: info.onPosition ?? (() => {}) };
    this.jobs.push(job);
    if (this.jobs[0] === job) job.start();
    else job.onPosition(this.jobs.length - 1);

    try {
      await turn.promise;
      job.onPosition(0);
      return await work();
    } finally {
      this.jobs = this.jobs.filter((other) => other !== job);
      this.jobs.forEach((other, index) => (index === 0 ? other.start() : other.onPosition(index)));
    }
  }

  /** Klucze prac trwających lub czekających dla danego wydarzenia. */
  activeFor(eventId: string): string[] {
    return this.jobs.filter((job) => job.eventId === eventId).map((job) => job.key);
  }
}

// Jedna kolejka na proces, także po przeładowaniu kodu w trybie deweloperskim.
const store = globalThis as typeof globalThis & { promopilotQueue?: GenerationQueue };
export const generationQueue = (store.promopilotQueue ??= new GenerationQueue());
