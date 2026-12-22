import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto grid min-h-screen max-w-5xl content-center px-8 py-20">
      <h1 className="text-6xl font-black tracking-tight text-orange-700">Twiggy Genie</h1>
      <p className="mt-5 text-xl">AI-powered food ordering</p>
      <Link href="/genie" className="mt-5 w-fit rounded bg-orange-700 px-4 py-2 text-white">Open Genie chat</Link>
    </main>
  );
}
