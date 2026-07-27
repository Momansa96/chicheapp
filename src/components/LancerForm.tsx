"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { createChiche } from "@/lib/chiche";
import { createClient } from "@/lib/supabase/client";

const EMOJIS = ["🫘", "🍻", "🎬", "🏔️", "🍕", "🎉", "☕", "🏃"];

const MAX_TITLE = 140;

export function LancerForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || pending) return;

    setPending(true);
    setError(null);
    try {
      // La session anonyme est créée ici, silencieusement : aucun compte n'est
      // demandé avant d'avoir livré la valeur (§8).
      const { slug, ownerToken } = await createChiche(createClient(), {
        title,
        type: "group",
        config: { emoji },
      });
      router.push(`/r/${slug}?t=${ownerToken}`);
    } catch (cause) {
      console.error(cause);
      setError("Le chiche n'a pas pu être lancé. Réessaie dans un instant.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex w-full flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="title" className="text-sm font-medium">
          Ton chiche
        </label>
        <textarea
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value.slice(0, MAX_TITLE))}
          rows={3}
          autoFocus
          placeholder="On se fait un ciné vendredi soir&nbsp;?"
          className="w-full resize-none rounded-2xl border border-border bg-surface p-4 text-lg outline-none placeholder:text-muted/60 focus:border-pois-fort"
        />
        <span className="self-end text-xs text-muted">
          {title.length}/{MAX_TITLE}
        </span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Une touche perso</legend>
        <div className="flex flex-wrap gap-2">
          {EMOJIS.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setEmoji(option)}
              aria-pressed={emoji === option}
              className={`h-11 w-11 rounded-full text-xl transition ${
                emoji === option
                  ? "bg-pois ring-2 ring-pois-fort"
                  : "bg-surface border border-border hover:border-pois"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={!title.trim() || pending}
        className="rounded-full bg-pois-fort px-6 py-4 text-lg font-semibold text-background transition disabled:opacity-40"
      >
        {pending ? "On lance…" : "Lance un chiche"}
      </button>
      <p className="text-center text-xs text-muted">
        Sans compte, sans installation. Tes amis répondent en un tap.
      </p>
    </form>
  );
}
