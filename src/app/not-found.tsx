import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-24 text-center">
      <h1 className="text-2xl font-semibold">Nie ma takiej strony</h1>
      <p className="text-muted-foreground">Mogła zostać usunięta albo link jest niepełny.</p>
      <Button asChild>
        <Link href="/">Wróć na pulpit</Link>
      </Button>
    </main>
  );
}
