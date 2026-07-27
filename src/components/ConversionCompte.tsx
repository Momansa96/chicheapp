"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createClient } from "@/lib/supabase/client";

/**
 * Code à 6 chiffres, jamais de magic link (§8).
 *
 * Un lien cliqué depuis un mail s'ouvre dans le navigateur par défaut, pas dans
 * la PWA installée : l'utilisateur se retrouve authentifié au mauvais endroit
 * et le shell reste déconnecté. Un code se saisit là où on est.
 *
 * Deux chemins, selon d'où l'on vient :
 *
 *  - `conversion` — la session est anonyme. `updateUser({ email })` rattache
 *    l'email au même UUID : les chiches déjà lancés restent attachés, aucune
 *    migration de données (§6). Vérification en `type: "email_change"`.
 *  - `connexion` — pas de session (ou déjà un compte). `signInWithOtp` puis
 *    vérification en `type: "email"`.
 *
 * Se tromper de branche est coûteux : `signInWithOtp` sur une session anonyme
 * la remplace, et les chiches lancés deviennent orphelins de leur propriétaire
 * (seul `owner_token` permettrait encore de les retrouver).
 */
export function ConversionCompte({ mode }: { mode: "conversion" | "connexion" }) {
  const router = useRouter();
  const [etape, setEtape] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function envoyerCode(event: React.FormEvent) {
    event.preventDefault();
    if (pending || !email.trim()) return;

    setPending(true);
    setError(null);
    const supabase = createClient();

    const { error: cause } =
      mode === "conversion"
        ? await supabase.auth.updateUser({ email: email.trim() })
        : await supabase.auth.signInWithOtp({ email: email.trim() });

    setPending(false);

    if (cause) {
      console.error(cause);
      setError(
        /already/i.test(cause.message)
          ? "Cette adresse a déjà un compte. Déconnecte-toi pour t'y reconnecter."
          : "L'envoi du code a échoué. Vérifie l'adresse et réessaie.",
      );
      return;
    }

    setEtape("code");
  }

  async function verifierCode(event: React.FormEvent) {
    event.preventDefault();
    if (pending || code.trim().length < 6) return;

    setPending(true);
    setError(null);

    const { error: cause } = await createClient().auth.verifyOtp({
      email: email.trim(),
      token: code.trim(),
      type: mode === "conversion" ? "email_change" : "email",
    });

    if (cause) {
      console.error(cause);
      setPending(false);
      setError("Code incorrect ou expiré. Redemande un code.");
      return;
    }

    router.replace("/app");
    router.refresh();
  }

  if (etape === "email") {
    return (
      <form onSubmit={envoyerCode} className="flex flex-col gap-4">
        <label htmlFor="email" className="text-sm font-medium">
          Ton adresse email
        </label>
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="toi@exemple.fr"
          className="w-full rounded-2xl border border-border bg-surface px-4 py-4 text-lg outline-none placeholder:text-muted/60 focus:border-pois-fort"
        />
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending || !email.trim()}
          className="rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition disabled:opacity-40"
        >
          {pending ? "Envoi…" : "Recevoir mon code"}
        </button>
        <p className="text-xs text-muted">
          On t&apos;envoie un code à 6 chiffres. Pas de mot de passe à retenir.
        </p>
      </form>
    );
  }

  return (
    <form onSubmit={verifierCode} className="flex flex-col gap-4">
      <label htmlFor="code" className="text-sm font-medium">
        Le code envoyé à {email}
      </label>
      <input
        id="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        maxLength={6}
        required
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        placeholder="123456"
        className="w-full rounded-2xl border border-border bg-surface px-4 py-4 text-center font-mono text-3xl tracking-[0.4em] outline-none placeholder:text-muted/40 focus:border-pois-fort"
      />
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || code.length < 6}
        className="rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition disabled:opacity-40"
      >
        {pending ? "Vérification…" : "Valider"}
      </button>
      <button
        type="button"
        onClick={() => {
          setEtape("email");
          setCode("");
          setError(null);
        }}
        className="text-sm text-muted underline-offset-4 hover:underline"
      >
        Changer d&apos;adresse ou redemander un code
      </button>
    </form>
  );
}
