"use client";
import { useEffect, useState } from "react";

type Venue = { id: string; name: string; cuisine: string; rating: number; isOpen: boolean };
type Food = { id: string; name: string; vegType: string; jainFriendly: boolean; allergens: string[] | null;
  pricePaise: number; rating: number; available: boolean; spiceLevel: number; delivery: { etaMinutes: number } };
type Order = { id: string; status: string; restaurant: Venue; totalPaise: number; estimatedDeliveryAt: string;
  items: { dishId: string; name: string; quantity: number }[] };
type Props = { token: string; pane: "browse" | "orders"; busy: boolean; add: (id: string) => void };
const url = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
const stages = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const pageSize = 50;
export default function Storefront({ token, pane, busy, add }: Props) {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [venue, setVenue] = useState<Venue>();
  const [menu, setMenu] = useState<Food[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderPage, setOrderPage] = useState(0);
  const [orderTotal, setOrderTotal] = useState(0);
  const [term, setTerm] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const path = pane === "orders" ? "/orders?limit=" + pageSize + "&offset=" + orderPage * pageSize :
      venue ? "/restaurants/" + venue.id + "/menu?limit=50" : "/restaurants?limit=50";
    async function load() {
      try {
        const response = await fetch(url + "/api" + path, { headers: { Authorization: "Bearer " + token }, signal: abort.signal });
        if (!response.ok) throw new Error("Could not load this view.");
        const data = await response.json();
        if (abort.signal.aborted) return;
        if (pane === "orders") { setOrders(data.items); setOrderTotal(data.total); }
        else if (venue) setMenu(data.items); else setVenues(data.items);
        setError("");
      } catch (cause) { if (!abort.signal.aborted) setError((cause as Error).message); }
      finally { if (!abort.signal.aborted) setLoading(false); }
    }
    let timer: ReturnType<typeof setInterval> | undefined;
    async function track() {
      try {
        const stream = await fetch(url + "/api/orders/updates", { headers: { Authorization: "Bearer " + token }, signal: abort.signal });
        if (!stream.ok || !stream.body) throw new Error("Tracking stream unavailable");
        const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const chunk = await reader.read(); if (chunk.done) break;
          buffer += chunk.value;
          let boundary: number;
          while ((boundary = buffer.indexOf("\n\n")) >= 0) {
            const frame = buffer.slice(0,boundary); buffer = buffer.slice(boundary+2);
            if (frame.startsWith("data: ") && !abort.signal.aborted) {
              const data = JSON.parse(frame.slice(6));
              setOrders(data.items); setOrderTotal(data.total); setLoading(false);
            }
          }
        }
      } catch { /* Authenticated polling also works behind buffering proxies. */ }
      if (!abort.signal.aborted) { void load(); timer = setInterval(() => { if (!document.hidden) void load(); }, 6000); }
    }
    setLoading(true);
    if (pane === "orders" && orderPage === 0) void track(); else void load();
    return () => { abort.abort(); clearInterval(timer); };
  }, [pane, token, venue, revision, orderPage]);
  async function cancel(id: string) {
    if (!window.confirm("Cancel this simulated order?")) return;
    try { const response = await fetch(url + "/api/orders/" + id + "/cancel", { method: "POST", headers: { Authorization: "Bearer " + token } });
      if (!response.ok) throw new Error((await response.json()).error.message);
      const cancelled = await response.json() as Order;
      setOrders(previous => previous.map(order => order.id === cancelled.id ? cancelled : order));
    } catch (cause) { setError((cause as Error).message); }
  }
  const visibleVenues = venues.filter(x => (!cuisine || x.cuisine === cuisine) && x.name.toLowerCase().includes(term.toLowerCase()));
  const visibleDishes = menu.filter(x => x.name.toLowerCase().includes(term.toLowerCase()));
  return <section className="shop"><h2>{pane === "orders" ? "Your orders" : venue?.name || "Explore restaurants"}</h2>
    {error && <p role="alert">{error} <button onClick={() => refresh(x => x + 1)}>Retry</button></p>}
    {pane === "browse" && <div className="filters">{venue && <button onClick={() => { setVenue(undefined); setTerm(""); }}>← Restaurants</button>}
      <input aria-label={venue ? "Search dishes" : "Search restaurants"} placeholder={venue ? "Search dishes" : "Search restaurants"} value={term} onChange={e => setTerm(e.target.value)}/>
      {!venue && <select aria-label="Cuisine" value={cuisine} onChange={e => setCuisine(e.target.value)}><option value="">All cuisines</option>
        {[...new Set(venues.map(x => x.cuisine))].sort().map(x => <option key={x}>{x}</option>)}</select>}</div>}
    {loading ? <p role="status">Loading…</p> : pane === "orders" ? <>{!orders.length && <p>No orders yet.</p>}{orders.map(o => <article key={o.id}><small>Simulated order · {o.id}</small><h3>{o.restaurant.name}</h3>
      <strong>{o.status.replaceAll("_"," ")}</strong><p>{o.items.map(i => i.quantity + " × " + i.name).join(", ")} · ₹{o.totalPaise / 100}</p>
      {o.status !== "CANCELLED" && <><p>Estimated arrival {new Date(o.estimatedDeliveryAt).toLocaleTimeString()}</p><ol className="timeline">{stages.map((s,i) => <li key={s} aria-current={s === o.status ? "step" : undefined}>{i <= stages.indexOf(o.status) ? "●" : "○"} {s.replaceAll("_"," ")}</li>)}</ol></>}
      {["PLACED","ACCEPTED"].includes(o.status) && <button onClick={() => void cancel(o.id)}>Cancel order</button>}</article>)}</> :
    <div className="tiles">{venue ? visibleDishes.map(d => <article key={d.id}><small>{venue.cuisine} · ★ {d.rating}</small><h3>{d.name}</h3>
      <p>{d.vegType} {d.jainFriendly && "· Jain-friendly"} · Spice {d.spiceLevel}/5</p><p>Allergens: {d.allergens?.join(", ") || (d.allergens ? "none declared" : "unknown")}</p>
      <p>₹{d.pricePaise / 100} · about {d.delivery.etaMinutes} min</p><button disabled={busy || !d.available} onClick={() => add(d.id)}>{d.available ? "Add to cart" : "Closed"}</button></article>) :
      visibleVenues.map(v => <article key={v.id}><small>{v.isOpen ? "Open" : "Closed"} · ★ {v.rating}</small><h3>{v.name}</h3><p>{v.cuisine}</p><button onClick={() => { setVenue(v); setTerm(""); }}>View menu</button></article>)}
      {!(venue ? visibleDishes : visibleVenues).length && <p>No matches for these preferences.</p>}</div>}
    {pane === "orders" && !loading && orderTotal > pageSize && <nav aria-label="Order history pages" className="filters">
      <button disabled={orderPage===0} onClick={()=>setOrderPage(page=>page-1)}>Newer orders</button>
      <span aria-live="polite">Page {orderPage+1} of {Math.ceil(orderTotal/pageSize)}</span>
      <button disabled={(orderPage+1)*pageSize>=orderTotal} onClick={()=>setOrderPage(page=>page+1)}>Older orders</button>
    </nav>}
  </section>;
}
