"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Nie udało się wczytać strony</h1>
      <p className="text-muted-foreground">
        Spróbuj ponownie. Jeśli to nie pomoże, sprawdź, czy komputer z aplikacją jest włączony, i daj znać administratorowi.
      </p>
      <Button onClick={reset}>Spróbuj ponownie</Button>
    </main>
  );
}
