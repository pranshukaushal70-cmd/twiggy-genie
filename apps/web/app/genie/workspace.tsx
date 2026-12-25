"use client";

import { useEffect, useState, useRef } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import Storefront from "./storefront";

const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Message = { role: string; content: string };
type Cart = { items: { dishId: string; name: string; quantity: number; lineTotalPaise: number }[];
  checkoutIssue?: { message: string } | null;
  subtotalPaise: number; chargesPaise: number; totalPaise: number; version: number; delivery?: { etaMinutes: number } | null };
type Preview = { approvalId: string; approvalChallenge: string; summary: Cart & { expiresAt: string; requiresAdditionalConfirmation: boolean } };
type Option = { id: string; name: string; pricePaise: number; delivery: { etaMinutes: number } };
type Profile = { city: string; address: string | null; diet: string; allergens: string[]; budgetPaise: number | null };
const money = (paise: number) => '₹' + (paise / 100).toFixed(2);

function MessageText({ text }: { text: string }) {
  return <>{text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part,i) => part.startsWith("**") && part.endsWith("**")
    ? <strong key={i}>{part.slice(2,-2)}</strong> : part.startsWith("`") && part.endsWith("`")
      ? <code key={i}>{part.slice(1,-1)}</code> : part)}</>;
}

export default function Workspace({ screen = "genie" }: { screen?: string }) {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [signup, setSignup] = useState(screen === "signup");
  const [pane, setPane] = useState<"chat" | "browse" | "orders">(screen === "orders" ? "orders" : ["restaurants","cart"].includes(screen) ? "browse" : "chat");
  const [profile, setProfile] = useState<Profile>();
  const [editingProfile, setEditingProfile] = useState(screen === "profile");
  const [conversations, setConversations] = useState<{ id: string; updatedAt: string }[]>([]);
  const [id, setId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState("");
  const [trace, setTrace] = useState<string[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [addingDish, setAddingDish] = useState<string | null>(null);
  const [cartNotice, setCartNotice] = useState("");
  const [cart, setCart] = useState<Cart>();
  const [preview, setPreview] = useState<Preview>();
  const [extra, setExtra] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const turnBusy = useRef(false);
  useEffect(() => () => controller.current?.abort(), []);

  async function api(path: string, config: RequestInit = {}, bearer = token) {
    const response = await fetch(base + "/api" + path, { ...config,
      headers: { ...(bearer && { Authorization: "Bearer " + bearer }), ...(config.body && { "Content-Type": "application/json" }) },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error?.message || "Request failed.");
    }
    return response;
  }
  function post(body: unknown): RequestInit { return { method: "POST", body: JSON.stringify(body) }; }
  function clearPreview() { setPreview(undefined); setExtra(""); }
  async function openConversation(next: string, bearer = token) {
    const [data, currentCart] = await Promise.all([
      api("/genie/conversations/" + next, {}, bearer).then((response) => response.json()),
      api("/cart", {}, bearer).then((response) => response.json()),
    ]);
    setId(next);
    setMessages(data.messages);
    setReply(""); setTrace([]); setOptions([]); clearPreview();
    setCart(currentCart);
  }
  async function selectConversation(next: string) {
    setBusy(true); setError("");
    try { await openConversation(next); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function auth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const path = signup ? "/auth/signup" : "/auth/login";
      const result = await (await api(path, post({ email, password, ...(signup && { profile: { city, diet: "veg", allergens: [] } }) }), "")).json();
      const list = (await (await api("/genie/conversations", {}, result.token)).json()).items;
      setProfile(await (await api("/profile", {}, result.token)).json());
      setCart(await (await api("/cart", {}, result.token)).json());
      setToken(result.token); setPassword(""); setConversations(list);
      if (list[0]) await openConversation(list[0].id, result.token);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const budget = String(fields.get("budget") || "").trim();
    setBusy(true); setError("");
    try {
      const response = await api("/profile", { ...post({ city: fields.get("city"), diet: fields.get("diet"),
        allergens: String(fields.get("allergens") || "").split(",").map((item) => item.trim()).filter(Boolean),
        address: String(fields.get("address") || "").trim() || null, budgetPaise: budget ? Math.round(Number(budget) * 100) : null }), method: "PATCH" });
      setProfile(await response.json());
      setEditingProfile(false); clearPreview(); setOptions([]);
      if (id) setCart(await (await api("/cart")).json());
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function logout() {
    setPane("chat");
    setToken(""); setEmail(""); setPassword(""); setSignup(false); setProfile(undefined); setEditingProfile(false);
    setConversations([]); setId(""); setMessages([]); setReply(""); setTrace([]); setOptions([]);
    setCart(undefined); setDraft(""); setError(""); clearPreview();
  }
  async function newConversation() {
    setPane("chat");
    setBusy(true); setError("");
    try {
      const created = await (await api("/genie/conversations", post({}))).json();
      setConversations((list) => [created, ...list]);
      await openConversation(created.id);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  async function approve() {
    if (!preview || turnBusy.current) return;
    turnBusy.current = true; setBusy(true); setError("");
    const path = `/genie/conversations/${id}/checkout/${preview.approvalId}`;
    try {
      const approval = await (await api(path + "/approve", post({
        approvalChallenge: preview.approvalChallenge, version: preview.summary.version, totalPaise: preview.summary.totalPaise,
        decision: extra ? "approve_high_value" : "approve", ...(extra && { additionalApprovalChallenge: extra }),
      }))).json();
      if (approval.state === "additional_approval_required") { setExtra(approval.additionalApprovalChallenge); return; }
      const order = await (await api(path + "/place", post({ approvalChallenge: preview.approvalChallenge }))).json();
      clearPreview();
      setMessages((list) => [...list, { role: "assistant", content: `Order ${order.orderId} placed for ${money(order.totalPaise)}.` }]);
      setCart(await (await api("/cart")).json());
    } catch (cause) { setError((cause as Error).message); clearPreview(); }
    finally { turnBusy.current = false; setBusy(false); }
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || turnBusy.current) return;
    setDraft("");
    if (preview && /^(?:yes|confirm|yes,? place (?:it|the order))[.!]?$/i.test(text)) { await approve(); return; }
    turnBusy.current = true; setBusy(true); setError(""); setTrace([]); setReply(""); clearPreview();
    setMessages((list) => [...list, { role: "user", content: text }]);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const response = await api(`/genie/conversations/${id}/messages`, { ...post({ messageId: crypto.randomUUID(), text }), signal: abort.signal });
      if (!response.body) throw new Error("The chat stream was unavailable.");
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      let complete = false;
      let content = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let boundary: number;
        while ((boundary = buffer.indexOf("\n\n")) >= 0) {
          const frame = buffer.slice(0, boundary).split("\n");
          buffer = buffer.slice(boundary + 2);
          const type = frame[0]?.slice(7);
          if (!frame[1]?.startsWith("data: ")) continue;
          const data = JSON.parse(frame[1].slice(6));
          if (type === "assistant_delta") { content += data.text; setReply(content); }
          if (type === "cart_updated") setCart(data);
          if (type === "recommendations") setOptions(data.items);
          if (type === "order_preview") setPreview(data);
          if (type === "error") setError(data.message);
          if (type === "message_completed") complete = true;
          if (type?.startsWith("tool_")) setTrace((list) => [...list, data.tool.replaceAll("_", " ") + " · " + type.slice(5)]);
        }
      }
      if (!complete) throw new Error("The stream ended early. Check your cart before retrying.");
      if (content) setMessages((list) => [...list, { role: "assistant", content }]);
      setReply("");
    } catch (cause) { setError(abort.signal.aborted ? "Turn stopped. Check your cart before retrying." : (cause as Error).message); }
    finally { turnBusy.current = false; controller.current = null; setBusy(false); }
  }

  async function cartAction(path: string, config: RequestInit) {
    if (turnBusy.current) return;
    turnBusy.current = true; setBusy(true); setError(""); clearPreview();
    try { setCart(await (await api(path, config)).json()); }
    catch (cause) { setError((cause as Error).message); }
    finally { turnBusy.current = false; setBusy(false); }
  }
  async function addRecommendation(dish: Option) {
    if (turnBusy.current || addingDish) return;
    setAddingDish(dish.id); setCartNotice(""); turnBusy.current = true; setBusy(true); setError(""); clearPreview();
    try {
      const response = await api("/cart/items", post({ dishId: dish.id, quantity: 1 }));
      setCart(await response.json()); setCartNotice(`${dish.name} added to cart.`);
    } catch (cause) { setCartNotice(""); setError((cause as Error).message); }
    finally { turnBusy.current = false; setBusy(false); setAddingDish(null); }
  }
  async function reviewCart() {
    if (turnBusy.current) return;
    turnBusy.current = true; setBusy(true); setError(""); clearPreview();
    try {
      let conversation = id;
      if (!conversation) {
        const created = await (await api("/genie/conversations", post({}))).json();
        conversation = created.id; setId(created.id); setConversations(list => [created, ...list]);
      }
      setPreview(await (await api("/genie/conversations/" + conversation + "/checkout/preview", post({}))).json());
    } catch (cause) { setError((cause as Error).message); }
    finally { turnBusy.current = false; setBusy(false); }
  }
  const field = "rounded border border-orange-200 bg-white p-2 text-slate-900";
  const button = "action disabled:opacity-50";
  return <main className="workspace mx-auto max-w-6xl space-y-5 p-6">
    <header className="mast"><Link className="brand" href="/">Twiggy<span>Genie</span></Link><Link href="/">Storefront ↗</Link></header>
    <h1 className="text-3xl font-bold">{pane === "browse" ? "Food market" : pane === "orders" ? "Order history" : "Genie chat"}</h1>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {error && token && id && messages.some(m => m.role === "user") && <button disabled={busy} onClick={() => setDraft(messages.filter(m => m.role === "user").at(-1)!.content)}>Edit previous request</button>}
    {!token ? <form onSubmit={auth} className="grid max-w-md gap-3">
      <label>Email <input className={field} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password <input className={field} required type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {signup && <label>City <select className={field} value={city} onChange={(e) => setCity(e.target.value)}>
        {["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map((value) => <option key={value}>{value}</option>)}
      </select></label>}
      <button className={button} disabled={busy}>{signup ? "Create account" : "Sign in"}</button>
      <button type="button" onClick={() => setSignup(!signup)}>{signup ? "Use existing account" : "Create a vegetarian account"}</button>
    </form> : <>
      <nav className="flex flex-wrap gap-3" aria-label="Ordering workspace">
        <button className={button} disabled={busy} onClick={() => setPane("browse")}>Browse food</button>
        <button className={button} disabled={busy} onClick={() => setPane("orders")}>Order history</button>
        <button className={button} disabled={busy} onClick={() => setPane("chat")}>Chat</button>
        <button className={button} disabled={busy} onClick={newConversation}>New chat</button>
        <button className={button} disabled={busy} onClick={() => setEditingProfile(!editingProfile)}>Profile</button>
        <button className={button} disabled={busy} onClick={logout}>Sign out</button>
        <select className={field} aria-label="Conversation history" value={id} disabled={busy} onChange={(e) => { void selectConversation(e.target.value); }}>
          <option value="" disabled>Select a chat</option>
          {conversations.map((item) => <option key={item.id} value={item.id}>{new Date(item.updatedAt).toLocaleString()} · {item.id.slice(0, 6)}</option>)}
        </select>
      </nav>
      {editingProfile && profile && <form onSubmit={saveProfile} className="grid max-w-md gap-3">
        <label>Delivery address <input className={field} name="address" maxLength={300} defaultValue={profile.address || ""}/></label>
        <label>Delivery city <select className={field} name="city" defaultValue={profile.city}>
          {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label>Diet <select className={field} name="diet" defaultValue={profile.diet}>
          <option value="veg">Vegetarian</option><option value="jain">Jain</option>
          <option value="eggetarian">Eggetarian</option><option value="nonveg">Nonvegetarian</option>
        </select></label>
        <label>Allergens (comma-separated) <input className={field} name="allergens" defaultValue={profile.allergens.join(", ")} /></label>
        <label>Default order budget (INR) <input className={field} name="budget" type="number" min="0.01" step="0.01"
          defaultValue={profile.budgetPaise === null ? "" : profile.budgetPaise / 100} /></label>
        <p className="text-sm text-stone-600">New accounts start at ₹500. Clear this field to remove the budget cap.</p>
        <button className={button} disabled={busy}>Save profile</button>
      </form>}
      {(id || pane !== "chat") && <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {pane !== "chat" ? <Storefront key={pane + JSON.stringify(profile)} token={token} pane={pane} busy={busy} add={dishId => void cartAction("/cart/items", post({ dishId, quantity: 1 }))}/> : <section className="space-y-3">
          <nav className="chat-history" aria-label="Saved conversations">{conversations.map(item => <button key={item.id} disabled={busy || item.id === id} onClick={() => void selectConversation(item.id)}>{new Date(item.updatedAt).toLocaleDateString()} · {item.id.slice(0,6)}</button>)}</nav>
          {!messages.length && <div className="filters">{["Find vegetarian food under ₹300", "Find something spicy within 30 minutes"].map(prompt => <button disabled={busy} key={prompt} onClick={() => setDraft(prompt)}>{prompt}</button>)}</div>}
          <div aria-live="polite" className="space-y-2">
            {messages.map((item, index) => <p className="rounded border p-2 whitespace-pre-wrap" key={index}><b>{item.role === "user" ? "You" : "Genie"}</b> <MessageText text={item.content}/></p>)}
            {reply && <p>{reply}</p>}
          </div>
          {options.length > 0 && <ol className="list-decimal pl-5">{options.map((dish) => <li key={dish.id} className="py-1">{dish.name} · {money(dish.pricePaise)} · about {dish.delivery.etaMinutes} min <button className="ml-2 underline" disabled={busy || addingDish !== null} onClick={() => void addRecommendation(dish)}>{addingDish === dish.id ? "Adding…" : "Add to cart"}</button></li>)}</ol>}
          {cartNotice && <p role="status">{cartNotice}</p>}
          <form onSubmit={send} className="flex gap-2">
            <input className={field + " min-w-0 flex-1"} aria-label="Message" placeholder="What would you like to eat?" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} />
            <button className={button} disabled={busy || !draft.trim()}>Send</button>
            {busy && controller.current && <button type="button" onClick={() => controller.current?.abort()}>Stop</button>}
          </form>
          {busy && <p role="status">Working…</p>}
          {trace.length > 0 && <details open><summary>Tool activity</summary>{trace.map((item, index) => <p key={index}>{item}</p>)}</details>}
        </section>}
        <aside className="space-y-4">
          <details open><summary className="text-lg font-semibold">Cart</summary>
          {cart?.checkoutIssue && <p role="status">{cart.checkoutIssue.message}</p>}
          {cart?.items.map(item => <div className="filters" key={item.dishId}><button aria-label={"Decrease " + item.name} disabled={busy} onClick={() => void cartAction("/cart/items/" + item.dishId, item.quantity === 1 ? { method: "DELETE" } : { ...post({quantity:item.quantity-1}),method:"PATCH" })}>−</button>
            <button aria-label={"Increase " + item.name} disabled={busy || item.quantity >= 25} onClick={() => void cartAction("/cart/items/" + item.dishId, { ...post({quantity:item.quantity+1}),method:"PATCH" })}>+</button>
            <button disabled={busy} onClick={() => void cartAction("/cart/items/" + item.dishId, {method:"DELETE"})}>Remove {item.name}</button></div>)}
          {cart?.items.map((item) => <p key={item.dishId}>{item.quantity} × {item.name} · {money(item.lineTotalPaise)}</p>)}
          {cart && <p>Subtotal {money(cart.subtotalPaise)} · Charges {money(cart.chargesPaise)} · Total {money(cart.totalPaise)}{cart.delivery && ` · about ${cart.delivery.etaMinutes} min`}</p>}
          {cart && profile?.budgetPaise && <p>Budget: {money(cart.totalPaise)} of {money(profile.budgetPaise)}</p>}
          {!!cart?.items.length && !preview && <button className={button} disabled={busy} onClick={reviewCart}>Review simulated order</button>}
          {preview && <section aria-labelledby="genie-order-preview" className="space-y-2 rounded border p-3">
            <h2 id="genie-order-preview" className="font-semibold">Order preview</h2>
            {preview.summary.items.map((item) => <p key={item.dishId}>{item.quantity} × {item.name} · {money(item.lineTotalPaise)}</p>)}
            <p>Total {money(preview.summary.totalPaise)}</p>
            <p>Simulated delivery · {profile?.address || profile?.city}</p><p>Valid until {new Date(preview.summary.expiresAt).toLocaleTimeString()}</p>
            {preview.summary.requiresAdditionalConfirmation && <p role="status">{extra ? "First approval recorded. Confirm again to place this simulated order." : "This total requires two separate approvals."}</p>}
            {preview.summary.delivery && <p>Estimated delivery in {preview.summary.delivery.etaMinutes} minutes</p>}
            <button className={button} disabled={busy} onClick={approve}>{extra ? "Confirm high-value order " + money(preview.summary.totalPaise) : "Confirm order"}</button>
            <button className="ml-2 underline" disabled={busy} onClick={() => {
              void api(`/genie/conversations/${id}/checkout/${preview.approvalId}/dismiss`, post({}))
                .then(clearPreview).catch((cause: Error) => setError(cause.message));
            }}>Dismiss</button>
          </section>}
          </details></aside>
      </div>}
    </>}
  </main>;
}
