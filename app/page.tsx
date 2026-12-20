import SkyCredApp from "@/components/SkyCredApp";

export default function HomePage() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden">
      {/* Decorative sky glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[34rem] overflow-hidden"
      >
        <div className="absolute -top-40 left-[8%] h-80 w-80 rounded-full bg-violet-600/20 blur-[110px]" />
        <div className="absolute -top-28 right-[6%] h-72 w-72 rounded-full bg-amber-300/15 blur-[110px]" />
        <div className="absolute left-1/2 top-24 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-fuchsia-500/[0.06] blur-[120px]" />
      </div>
      <SkyCredApp />
    </main>
  );
}
