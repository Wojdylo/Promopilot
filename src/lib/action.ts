import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { GENERIC_ERROR, UserFacingError } from "@/agent/errors";
import { firstIssue } from "@/domain/schemas";
import { requireAdmin, requireMember } from "./session";

export type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

type Member = Awaited<ReturnType<typeof requireMember>>;

interface ActionOptions<I, T> {
  schema: z.ZodType<I>;
  adminOnly?: boolean;
  run: (input: I, member: Member) => Promise<T>;
}

/**
 * Wspólna obudowa akcji serwerowych: sprawdza uprawnienia i dane,
 * a błędy zamienia na komunikat po polsku zamiast wywracać stronę.
 */
export async function runAction<I, T>(input: unknown, options: ActionOptions<I, T>): Promise<ActionResult<T>> {
  try {
    const member = await (options.adminOnly ? requireAdmin() : requireMember());
    const parsed = options.schema.safeParse(input);
    if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
    const data = await options.run(parsed.data, member);
    revalidatePath("/", "layout");
    return { ok: true, data };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserFacingError) return { ok: false, error: error.message };
    console.error("Błąd akcji:", error);
    return { ok: false, error: GENERIC_ERROR };
  }
}
