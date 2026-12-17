"use client";

import { ChartColumn, LogOut, Moon, Sun, SunMoon, User } from "lucide-react";
import { signOut } from "next-auth/react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenu({ name, isAdmin }: { name: string; isAdmin: boolean }) {
  const { theme, setTheme } = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-full bg-card text-link shadow-sm hover:bg-accent" aria-label="Twoje konto i wygląd">
          <User aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>{name}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme} aria-label="Wygląd">
          <DropdownMenuRadioItem value="light"><Sun aria-hidden /> Jasny</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark"><Moon aria-hidden /> Ciemny</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system"><SunMoon aria-hidden /> Jak w systemie</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/statystyki"><ChartColumn aria-hidden /> Statystyki</Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => void signOut({ callbackUrl: "/logowanie" })}>
          <LogOut aria-hidden /> Wyloguj się
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
