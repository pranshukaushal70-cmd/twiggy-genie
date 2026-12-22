import Link from "next/link";

type Selection = {
  restaurants: { id: string; name: string; city: string; cuisine: string; rating: number }[];
  dishes: { id: string; name: string; pricePaise: number; rating: number; restaurant: { name: string; city: string } }[];
};
export const dynamic = "force-dynamic";

export default async function Home() {
  let picks: Selection | undefined;
  try {
    const result = await fetch((process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000") + "/api/storefront", { cache: "no-store", signal: AbortSignal.timeout(3500) });
    if (result.ok) picks = await result.json();
  } catch { /* The navigation and chat remain available during a catalog outage. */ }
  return <main className="market">
    <header className="mast"><Link className="brand" href="/">Twiggy<span>Genie</span></Link><nav><a href="#restaurants">Restaurants</a><Link href="/login">Sign in ↗</Link></nav></header>
    <section className="hero"><div><h1>What are you<br/><em>craving?</em></h1><p>Find a dish that fits your diet, budget and delivery time.</p><Link className="action" href="/genie">Order with Genie ↗</Link></div>
    <div className="prompt-board"><span aria-hidden="true" className="spark">✳</span><h2>Ask Genie</h2><blockquote>“Something spicy, vegetarian and under ₹300.”</blockquote><Link href="/genie">Start a conversation →</Link></div></section>
    <p className="cities">Bengaluru · Chennai · Delhi · Hyderabad · Mumbai · Pune</p>
    <section id="restaurants"><h2>Featured restaurants</h2><div className="tiles">{picks?.restaurants.map(item => <article key={item.id}><small>{item.city} · ★ {item.rating}</small><h3>{item.name}</h3><p>{item.cuisine}</p></article>)}</div></section>
    <section><h2>Top-rated dishes</h2><div className="tiles">{picks?.dishes.map(item => <article key={item.id}><small>{item.restaurant.city} · ★ {item.rating}</small><h3>{item.name}</h3><p>{item.restaurant.name} · ₹{item.pricePaise / 100}</p></article>)}</div>
    {!picks && <p>The catalog is temporarily unavailable.</p>}<Link className="action" href="/restaurants">Browse with my preferences →</Link></section>
  </main>;
}
