"use client";

import { useEffect, useState, useRef } from "react";
import type { FormEvent } from "react";

const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
type Message = { role: string; content: string };
type Cart = { items: { dishId: string; name: string; quantity: number; lineTotalPaise: number }[];
  subtotalPaise: number; chargesPaise: number; totalPaise: number; version: number; delivery?: { etaMinutes: number } | null };
type Preview = { approvalId: string; approvalChallenge: string; summary: Cart & { expiresAt: string; requiresAdditionalConfirmation: boolean } };
type Option = { id: string; name: string; pricePaise: number; delivery: { etaMinutes: number } };
type Profile = { city: string; diet: string; allergens: string[]; budgetPaise: number | null };
const money = (paise: number) => '₹' + (paise / 100).toFixed(2);

export default function GeniePage() {
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [signup, setSignup] = useState(false);
  const [profile, setProfile] = useState<Profile>();
  const [editingProfile, setEditingProfile] = useState(false);
  const [conversations, setConversations] = useState<{ id: string; updatedAt: string }[]>([]);
  const [id, setId] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [reply, setReply] = useState("");
  const [trace, setTrace] = useState<string[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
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
        budgetPaise: budget ? Math.round(Number(budget) * 100) : null }), method: "PATCH" });
      setProfile(await response.json());
      setEditingProfile(false); clearPreview(); setOptions([]);
      if (id) setCart(await (await api("/cart")).json());
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }
  function logout() {
    setToken(""); setEmail(""); setPassword(""); setSignup(false); setProfile(undefined); setEditingProfile(false);
    setConversations([]); setId(""); setMessages([]); setReply(""); setTrace([]); setOptions([]);
    setCart(undefined); setDraft(""); setError(""); clearPreview();
  }
  async function newConversation() {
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

  const field = "rounded border border-slate-400 bg-white p-2 text-slate-900";
  const button = "rounded bg-slate-800 px-3 py-2 text-white disabled:opacity-50";
  return <main className="mx-auto max-w-4xl space-y-5 p-6">
    <h1 className="text-3xl font-bold">Genie chat</h1>
    {error && <p role="alert" className="text-red-600">{error}</p>}
    {!token ? <form onSubmit={auth} className="grid max-w-md gap-3">
      <label>Email <input className={field} required type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label>Password <input className={field} required type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {signup && <label>City <select className={field} value={city} onChange={(e) => setCity(e.target.value)}>
        {["Bengaluru","Mumbai","Delhi","Hyderabad","Chennai","Pune"].map((value) => <option key={value}>{value}</option>)}
      </select></label>}
      <button className={button} disabled={busy}>{signup ? "Create account" : "Sign in"}</button>
      <button type="button" onClick={() => setSignup(!signup)}>{signup ? "Use existing account" : "Create a vegetarian account"}</button>
    </form> : <>
      <div className="flex flex-wrap gap-3">
        <button className={button} disabled={busy} onClick={newConversation}>New chat</button>
        <button className={button} disabled={busy} onClick={() => setEditingProfile(!editingProfile)}>Profile</button>
        <button className={button} disabled={busy} onClick={logout}>Sign out</button>
        <select className={field} aria-label="Conversation history" value={id} disabled={busy} onChange={(e) => { void selectConversation(e.target.value); }}>
          <option value="" disabled>Select a chat</option>
          {conversations.map((item) => <option key={item.id} value={item.id}>{new Date(item.updatedAt).toLocaleString()} · {item.id.slice(0, 6)}</option>)}
        </select>
      </div>
      {editingProfile && profile && <form onSubmit={saveProfile} className="grid max-w-md gap-3">
        <label>Delivery city <select className={field} name="city" defaultValue={profile.city}>
          {["Bengaluru", "Mumbai", "Delhi", "Hyderabad", "Chennai", "Pune"].map((value) => <option key={value}>{value}</option>)}
        </select></label>
        <label>Diet <select className={field} name="diet" defaultValue={profile.diet}>
          <option value="veg">Vegetarian</option><option value="jain">Jain</option>
          <option value="eggetarian">Eggetarian</option><option value="nonveg">Nonvegetarian</option>
        </select></label>
        <label>Allergens (comma-separated) <input className={field} name="allergens" defaultValue={profile.allergens.join(", ")} /></label>
        <label>Budget (INR) <input className={field} name="budget" type="number" min="0.01" step="0.01"
          defaultValue={profile.budgetPaise === null ? "" : profile.budgetPaise / 100} /></label>
        <button className={button} disabled={busy}>Save profile</button>
      </form>}
      {id && <div className="grid gap-6 md:grid-cols-[2fr_1fr]">
        <section className="space-y-3">
          <div aria-live="polite" className="space-y-2">
            {messages.map((item, index) => <p className="rounded border p-2 whitespace-pre-wrap" key={index}><b>{item.role === "user" ? "You" : "Genie"}</b> {item.content}</p>)}
            {reply && <p>{reply}</p>}
          </div>
          {options.length > 0 && <ol className="list-decimal pl-5">{options.map((dish) => <li key={dish.id}>{dish.name} · {money(dish.pricePaise)} · about {dish.delivery.etaMinutes} min</li>)}</ol>}
          <form onSubmit={send} className="flex gap-2">
            <input className={field + " min-w-0 flex-1"} aria-label="Message" placeholder="What would you like to eat?" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={4000} />
            <button className={button} disabled={busy || !draft.trim()}>Send</button>
            {busy && controller.current && <button type="button" onClick={() => controller.current?.abort()}>Stop</button>}
          </form>
          {busy && <p role="status">Working…</p>}
          {trace.length > 0 && <details open><summary>Tool activity</summary>{trace.map((item, index) => <p key={index}>{item}</p>)}</details>}
        </section>
        <aside className="space-y-4">
          <h2 className="text-lg font-semibold">Cart</h2>
          {cart?.items.map((item) => <p key={item.dishId}>{item.quantity} × {item.name} · {money(item.lineTotalPaise)}</p>)}
          {cart && <p>Subtotal {money(cart.subtotalPaise)} · Charges {money(cart.chargesPaise)} · Total {money(cart.totalPaise)}{cart.delivery && ` · about ${cart.delivery.etaMinutes} min`}</p>}
          {preview && <section className="space-y-2 rounded border p-3">
            <h2 className="font-semibold">Order preview</h2>
            {preview.summary.items.map((item) => <p key={item.dishId}>{item.quantity} × {item.name} · {money(item.lineTotalPaise)}</p>)}
            <p>Total {money(preview.summary.totalPaise)}</p>
            {preview.summary.delivery && <p>Estimated delivery in {preview.summary.delivery.etaMinutes} minutes</p>}
            <button className={button} disabled={busy} onClick={approve}>{extra ? "Confirm high-value order " + money(preview.summary.totalPaise) : "Confirm order"}</button>
            <button className="ml-2 underline" disabled={busy} onClick={() => {
              void api(`/genie/conversations/${id}/checkout/${preview.approvalId}/dismiss`, post({}))
                .then(clearPreview).catch((cause: Error) => setError(cause.message));
            }}>Dismiss</button>
          </section>}
        </aside>
      </div>}
    </>}
  </main>;
}
