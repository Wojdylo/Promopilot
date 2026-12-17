"use client";

import { CalendarPlus, CheckCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { finishOnboardingAction } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAction } from "@/hooks/use-action";

const STEPS = [
  {
    icon: CalendarPlus,
    title: "Dodaj wydarzenie",
    text: "Wpisz nazwę, termin, miejsce i kanały. Im więcej konkretów w uwagach, tym lepsze teksty.",
  },
  {
    icon: Sparkles,
    title: "PromoPilot przygotuje propozycje",
    text: "Dostaniesz plan kampanii i szkice postów. Pisze je model na Waszym komputerze, więc dane nie trafiają do zewnętrznych usług AI.",
  },
  {
    icon: CheckCheck,
    title: "Ty decydujesz",
    text: "Model potrafi się pomylić, dlatego przeczytaj i popraw tekst przed zatwierdzeniem. Publikujesz zawsze samodzielnie.",
  },
];

/** Trzy kroki pokazywane przy pierwszym logowaniu. */
export function Onboarding() {
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(true);
  const { run } = useAction();
  const { icon: Icon, title, text } = STEPS[step];
  const last = step === STEPS.length - 1;

  const finish = () => {
    setOpen(false);
    run(finishOnboardingAction);
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && finish()}>
      <DialogContent>
        <DialogHeader className="items-center text-center">
          <span className="mb-2 rounded-full bg-brand-soft p-4 text-link">
            <Icon aria-hidden className="size-8" />
          </span>
          <p className="text-sm text-muted-foreground">Krok {step + 1} z {STEPS.length}</p>
          <DialogTitle className="text-xl">{title}</DialogTitle>
          <DialogDescription className="text-base">{text}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          {step > 0 && <Button variant="outline" onClick={() => setStep(step - 1)}>Wstecz</Button>}
          <Button onClick={() => (last ? finish() : setStep(step + 1))}>{last ? "Zaczynam" : "Dalej"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
