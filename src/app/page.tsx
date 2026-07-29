import Link from "next/link";

import { LancerForm } from "@/components/LancerForm";
import { PoisChiche } from "@/components/PoisChiche";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-5 py-12">
      <header className="flex flex-col items-center gap-3 text-center">
        <PoisChiche className="animate-pois-pop h-20 w-20 text-chiche" />
        <h1 className="text-3xl font-bold tracking-tight">Chiche</h1>
        <p className="text-balance text-muted">
          Lance un chiche, partage le lien, vois qui relève.
        </p>
      </header>

      <LancerForm />

      {/* Sans ce lien, quelqu'un qui revient sur la landing n'a aucun chemin
          vers ses chiches : il faudrait connaître l'URL du shell. */}
      <Link
        href="/app"
        className="text-center text-sm text-muted underline-offset-4 hover:underline"
      >
        J&apos;ai déjà lancé des chiches
      </Link>
    </main>
  );
}
