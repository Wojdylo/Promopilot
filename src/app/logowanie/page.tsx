import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Notice } from "@/components/common/ui-blocks";
import { isDevLoginEnabled, isGoogleConfigured } from "@/lib/auth";
import { getMember } from "@/lib/session";
import { TEST_EMAIL } from "@/lib/test-account";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Logowanie" };

const ERRORS: Record<string, string> = {
  AccessDenied: "Tego adresu nie ma na liście członków zespołu. Poproś administratora o dodanie albo wybierz inne konto.",
  CredentialsSignin: `Logowanie testowe przyjmuje tylko adres ${TEST_EMAIL}.`,
};

export default async function LoginPage({ searchParams }: PageProps<"/logowanie">) {
  if (await getMember()) redirect("/");
  const { error } = await searchParams;
  const message = typeof error === "string" ? (ERRORS[error] ?? "Logowanie się nie udało. Spróbuj ponownie.") : null;
  const google = isGoogleConfigured();
  const dev = isDevLoginEnabled();

  return (
    <main className="flex min-h-dvh items-center justify-center bg-brand px-4 py-10">
      <div className="w-full max-w-sm space-y-6 rounded-2xl bg-card p-6 shadow-lg sm:p-8">
        <div className="space-y-3 text-center">
          <Image src="/logo.svg" alt="" width={64} height={64} unoptimized priority className="mx-auto size-16 object-contain" />
          <h1 className="text-2xl font-semibold">PromoPilot</h1>
          <p className="text-sm text-muted-foreground">Asystent promocji wydarzeń</p>
        </div>
        {message && (
          <div role="alert">
            <Notice tone="warning">{message}</Notice>
          </div>
        )}
        {!google && !dev && (
          <Notice tone="warning" title="Logowanie nie jest jeszcze skonfigurowane">
            Uzupełnij GOOGLE_CLIENT_ID i GOOGLE_CLIENT_SECRET w pliku .env. Instrukcja jest w README.
          </Notice>
        )}
        <LoginForm google={google} dev={dev} />
      </div>
    </main>
  );
}
