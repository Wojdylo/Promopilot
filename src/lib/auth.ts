import type { NextAuthOptions, Profile } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import { db } from "./db";
import { TEST_EMAIL } from "./test-account";

/**
 * Logowanie testowe bez Google, wyłącznie na adres TEST_EMAIL. Działa tylko na tym komputerze:
 * gdy aplikacja dostaje publiczny adres (NEXTAUTH_URL), wyłącza się samo.
 */
export function isDevLoginEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.AUTH_DEV_LOGIN !== "1") return false;
  try {
    return ["localhost", "127.0.0.1"].includes(new URL(env.NEXTAUTH_URL ?? "").hostname);
  } catch {
    return false;
  }
}

export const isGoogleConfigured = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const normalize = (email: string) => email.trim().toLowerCase();

/** Zwraca aktywnego członka zespołu. Konto z ADMIN_EMAIL zakładamy przy pierwszym logowaniu. */
export async function findAllowedMember(rawEmail: string, name?: string | null) {
  const email = normalize(rawEmail);
  const member = await db.member.findUnique({ where: { email } });
  if (member) return member.active ? member : null;

  if (process.env.ADMIN_EMAIL && email === normalize(process.env.ADMIN_EMAIL)) {
    return db.member.create({ data: { email, name: name || "Administrator", role: "ADMIN" } });
  }
  return null;
}

/** Logowanie testowe nie sprawdza hasła, dlatego nie wpuszcza na konta prawdziwych osób. */
export async function authorizeTestAccount(email: string | undefined) {
  if (normalize(email ?? "") !== TEST_EMAIL) return null;
  const member = await findAllowedMember(TEST_EMAIL);
  return member && { id: member.id, email: member.email, name: member.name };
}

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
  pages: { signIn: "/logowanie", error: "/logowanie" },
  providers: [
    ...(isGoogleConfigured()
      ? [
          GoogleProvider({
            clientId: process.env.GOOGLE_CLIENT_ID!,
            clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
            authorization: { params: { prompt: "select_account" } },
          }),
        ]
      : []),
    ...(isDevLoginEnabled()
      ? [
          CredentialsProvider({
            id: "dev",
            name: "Logowanie testowe",
            credentials: { email: { label: "E-mail", type: "email" } },
            authorize: (credentials) => authorizeTestAccount(credentials?.email),
          }),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ account, profile, user }) {
      if (account?.provider === "google") {
        const verified = (profile as Profile & { email_verified?: boolean })?.email_verified;
        if (!verified) return false;
      }
      return Boolean(user.email && (await findAllowedMember(user.email, user.name)));
    },
    async jwt({ token, user }) {
      if (user?.email) token.memberId = (await findAllowedMember(user.email))?.id;
      return token;
    },
    session({ session, token }) {
      session.user.memberId = token.memberId ?? "";
      return session;
    },
  },
};
