import Link from "next/link";

import { PoisChiche } from "@/components/PoisChiche";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-4 px-5 py-12 text-center">
      <PoisChiche humeur="triste" className="h-20 w-20 text-chiche/50" />
      <h1 className="text-xl font-bold">Ce chiche n&apos;existe plus</h1>
      <p className="text-sm text-muted">
        Le lien est peut-être incomplet, ou le chiche a été clos.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-full border border-pois-fort px-6 py-3 font-semibold text-pois-fort transition hover:bg-pois-fort hover:text-background"
      >
        Lance ton propre chiche
      </Link>
    </main>
  );
}
