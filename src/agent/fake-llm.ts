import type { ChatLlm, ChatReply, ChatRequest, Llm, LlmRequest } from "./llm";

/** Przewidywalna atrapa modelu do testów automatycznych. Włącza ją FAKE_LLM=1. */
export class FakeLlm implements Llm, ChatLlm {
  async generate({ purpose, schema, onText }: LlmRequest): Promise<string> {
    const answer = JSON.stringify(purpose.startsWith("plan:") ? planAnswer(purpose, schema) : POSTS[purpose]);
    for (let end = 40; end < answer.length; end += 40) {
      onText?.(answer.slice(0, end));
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    onText?.(answer);
    return answer;
  }

  /** Prośba o dodanie zadania uruchamia narzędzie, a każda inna kończy się zwykłą odpowiedzią. */
  async chat({ messages, tools, onText }: ChatRequest): Promise<ChatReply> {
    const last = messages[messages.length - 1];
    if (last.role === "user" && /dodaj zadanie/i.test(last.content) && tools.length) {
      const inTwoDays = new Date(Date.now() + 2 * 24 * 60 * 60_000).toISOString().slice(0, 10);
      return {
        content: "",
        toolCalls: [
          { name: "dodaj_zadanie", arguments: { tytul: "Relacja z przygotowań", kanal: "instagram", data: inTwoDays, osoba: "ja" } },
        ],
      };
    }
    const content =
      last.role === "tool"
        ? "Przygotowałem propozycję zadania.\n\nCo dalej: sprawdź podgląd i zatwierdź zmianę."
        : "Mogę sprawdzić zadania, przygotować szkic posta albo zaproponować zmianę w harmonogramie.\n\nCo dalej: napisz, czego potrzebujesz.";
    onText?.(content);
    return { content, toolCalls: [] };
  }
}

function planAnswer(purpose: string, schema: object) {
  if (purpose === "plan:hasla") {
    return {
      hasla: ["Spotkajmy się na miejscu", "Jeden wieczór, wielu znajomych", "Wyjdź z domu, wejdź w muzykę"],
      komunikaty: [
        "To okazja, by poznać nowych ludzi.",
        "Wydarzenie tworzymy dla Was.",
        "Najlepiej przyjść ze znajomymi.",
      ],
    };
  }
  // Dni muszą mieścić się w oknie podanym w schemacie, tak jak u prawdziwego modelu.
  const { minimum, maximum } = (schema as { properties: { dzialania: { items: { properties: { dzien: { minimum: number; maximum: number } } } } } })
    .properties.dzialania.items.properties.dzien;
  return {
    dzialania: [
      { dzien: Math.max(minimum, -14), tytul: "Publikacja zapowiedzi", opis: "Przygotuj i opublikuj pierwszą zapowiedź." },
      { dzien: Math.max(minimum, -2), tytul: "Przypomnienie o wydarzeniu", opis: "Przypomnij o terminie i miejscu." },
      { dzien: Math.min(maximum, 2), tytul: "Podziękowanie dla uczestników", opis: "Podziękuj za obecność i pokaż zdjęcia." },
    ],
  };
}

const TEKST = "Masz dość siedzenia w domu? 🎶 Zrób sobie wolny wieczór i wpadnij do nas. Zabierz znajomych!";

const POSTS: Record<string, object> = {
  "post:instagram": { tekst: TEKST, hashtagi: ["wydarzenie", "wieczór", "spotkajmysię"] },
  "post:facebook": { tekst: `${TEKST}\n\nKogo ze sobą zabierasz?`, hashtagi: ["wydarzenie"] },
  "post:tiktok": {
    haczyk: "Tak wyglądają przygotowania",
    sceny: [
      { sekundy: "0-3", obraz: "Ktoś zamyka laptopa", tekst: "Koniec na dziś" },
      { sekundy: "3-10", obraz: "Grupa znajomych idzie ulicą", tekst: "Idziemy razem" },
      { sekundy: "10-15", obraz: "Plakat wydarzenia", tekst: "Widzimy się!" },
    ],
    podpis: "Kto idzie z nami?",
    hashtagi: ["wydarzenie", "wieczór", "znajomi"],
  },
  "post:email": {
    temat: "Zaproszenie na wydarzenie",
    powitanie: "Cześć!",
    tresc: "Przygotowaliśmy wydarzenie, na którym każdy znajdzie coś dla siebie. To dobra okazja, by odpocząć i poznać nowych ludzi.",
    zakonczenie: "Do zobaczenia!",
  },
  "post:poster": {
    naglowek: "Widzimy się na miejscu",
    podtytul: "Wieczór, na który warto wziąć znajomych",
    nastroj: "Lekki i letni, dużo światła.",
    grafika: "Sylwetki ludzi na tle świateł miasta.",
    wskazowki: ["Data czytelna z trzech metrów", "Dużo wolnego tła wokół nagłówka"],
  },
  raport: {
    podsumowanie: "Promocja przyniosła dobre wyniki, a uczestnicy dopisali.",
    wnioski: [
      "Zacznijcie publikować zapowiedzi wcześniej.",
      "Zmierzcie, skąd uczestnicy dowiedzieli się o wydarzeniu.",
      "Powtórzcie format, który zebrał najwięcej reakcji.",
    ],
  },
  "post:screen": { naglowek: "Widzimy się na miejscu", tekst: "Zabierz znajomych i wpadnij do nas" },
};
