"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { Field } from "@/components/common/ui-blocks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TEST_EMAIL } from "@/lib/test-account";

export function LoginForm({ google, dev }: { google: boolean; dev: boolean }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      {google && (
        <Button size="lg" className="w-full" disabled={busy} onClick={() => { setBusy(true); void signIn("google", { callbackUrl: "/" }); }}>
          Zaloguj się przez Google
        </Button>
      )}
      {dev && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            setBusy(true);
            void signIn("dev", { email, callbackUrl: "/" });
          }}
        >
          <Field id="email" label="Logowanie testowe" hint={`Działa tylko na tym komputerze. Wpisz: ${TEST_EMAIL}`}>
            <Input id="email" type="email" required autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} aria-describedby="email-hint" />
          </Field>
          <Button type="submit" variant={google ? "outline" : "default"} className="w-full" disabled={busy}>
            Zaloguj testowo
          </Button>
        </form>
      )}
    </div>
  );
}
