/** Błędy z komunikatem, który można bez obaw pokazać użytkownikowi. */
export class UserFacingError extends Error {
  override name = "UserFacingError";
}

/** Ollama nie działa, nie ma modelu albo zabrakło pamięci. Ponawianie nic nie da. */
export class ModelUnavailableError extends UserFacingError {
  override name = "ModelUnavailableError";
}

/** Model odpowiedział, ale w złym formacie. Warto spróbować jeszcze raz. */
export class ModelFormatError extends Error {
  override name = "ModelFormatError";
}

export const GENERIC_ERROR = "Coś poszło nie tak. Spróbuj ponownie, a jeśli błąd wróci, daj znać administratorowi.";

export const toUserMessage = (error: unknown) =>
  error instanceof UserFacingError ? error.message : GENERIC_ERROR;
