import { Suspense } from "react";
import Requests from "./Requests";

export default function RequestsPage() {
  return (
    <Suspense fallback={<RequestsFallback />}>
      <Requests />
    </Suspense>
  );
}

function RequestsFallback() {
  return (
    <main className="min-h-screen bg-[#F7F5FA]">
      <div className="sticky top-0 z-30 h-[72px] w-full border-b border-[#E8E1ED] bg-white shadow-sm" />

      <div className="flex">
        <div className="hidden lg:block lg:w-[220px] shrink-0 border-r border-[#E8E1ED] bg-white lg:h-[calc(100dvh-72px)]" />

        <section className="flex-1 min-w-0 p-4 sm:p-6">
          <h1 className="text-2xl font-bold text-[#34243F]">Requests</h1>
          <p className="mt-1 text-sm text-gray-500">Loading requests…</p>
        </section>
      </div>
    </main>
  );
}
