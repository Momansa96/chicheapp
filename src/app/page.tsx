import { LancerForm } from "@/components/LancerForm";
import { PoisChiche } from "@/components/PoisChiche";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-5 py-12">
      <header className="flex flex-col items-center gap-3 text-center">
        <PoisChiche className="h-16 w-16 text-pois" />
        <h1 className="text-3xl font-bold tracking-tight">Chiche</h1>
        <p className="text-balance text-muted">
          Lance un chiche, partage le lien, vois qui relève.
        </p>
      </header>
      <LancerForm />
    </main>
  );
}
