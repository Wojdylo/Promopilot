import { z } from "zod";
import { ModelFormatError, UserFacingError } from "./errors";
import type { Llm, LlmRequest } from "./llm";
import { MAX_ATTEMPTS } from "./models";

export interface StructuredRequest<T> extends Omit<LlmRequest, "schema"> {
  schema: z.ZodType<T>;
  /** Dodatkowa kontrola treści. Zwrócony tekst trafia do modelu jako prośba o poprawkę. */
  check?: (value: T) => string | null;
}

export interface StructuredResult<T> {
  value: T;
  attempts: number;
}

/**
 * Prosi model o JSON, sprawdza go schematem zod i w razie błędu ponawia prośbę,
 * dopisując, co było nie tak. Małym modelom taka podpowiedź zwykle wystarcza.
 */
export async function generateStructured<T>(llm: Llm, request: StructuredRequest<T>): Promise<StructuredResult<T>> {
  const { schema, check, ...rest } = request;
  const jsonSchema = z.toJSONSchema(schema, { io: "input" });
  let problem = "";

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const prompt = problem
      ? `${request.prompt}\n\nPoprzednia odpowiedź była błędna: ${problem}\nPopraw to i odpowiedz jeszcze raz.`
      : request.prompt;
    try {
      const raw = await llm.generate({ ...rest, prompt, schema: jsonSchema });
      const value = parse(schema, raw);
      const remark = check?.(value);
      if (!remark) return { value, attempts: attempt };
      problem = remark;
    } catch (error) {
      if (!(error instanceof ModelFormatError)) throw error;
      problem = error.message;
    }
  }
  throw new UserFacingError(
    "Model kilka razy odpowiedział w złym formacie. Spróbuj ponownie albo wybierz inny model w Ustawieniach.",
  );
}

function parse<T>(schema: z.ZodType<T>, raw: string): T {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new ModelFormatError("To nie był poprawny JSON.");
  }
  const result = schema.safeParse(json);
  if (!result.success) throw new ModelFormatError(z.prettifyError(result.error).slice(0, 400));
  return result.data;
}
