import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, MessageCircle, Search, SendHorizontal } from "lucide-react";
import { eventOf } from "@/lib/events";
import { api } from "./api";

export type ChatMessage = { id: number; clientId: string | null; body: string; mine: boolean; at: string; read: boolean };
type Thread = { messages: ChatMessage[]; more: boolean; seenUpTo: number };
export type ChatSummary = { weddingId: number; names: string; event: string; slug: string; paid: boolean; last: string; lastFromOwner: boolean; at: string; unread: number };

const POLL_MS = 3000;
const time = new Intl.DateTimeFormat("en-PH", { hour: "numeric", minute: "2-digit" });
const day = new Intl.DateTimeFormat("en-PH", { weekday: "short", month: "short", day: "numeric" });
const dayKey = (iso: string) => new Date(iso).toDateString();
function dayLabel(iso: string) {
  const d = new Date(iso), today = new Date(), yesterday = new Date(Date.now() - 864e5);
  return d.toDateString() === today.toDateString() ? "Today" : d.toDateString() === yesterday.toDateString() ? "Yesterday" : day.format(d);
}
function ago(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? time.format(d) : day.format(d);
}

/** Runs `tick` every few seconds while the page is visible, and right away on coming back to it. */
function usePoll(tick: () => void, ms: number) {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    const run = () => { if (!document.hidden) latest.current(); };
    const timer = window.setInterval(run, ms);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("focus", run);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", run); window.removeEventListener("focus", run); };
  }, [ms]);
}

type Pending = { clientId: string; body: string; at: string; failed: boolean };
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);

/**
 * One conversation. `path` reads it (with ?after= for new messages, ?before= for older ones) and takes new messages by POST.
 * New messages arrive every few seconds while it is open. A message shows at once as "Sending…"; it is sent with an id
 * made here, so sending it again after a lost connection never makes a duplicate. Messages go out one at a time, in order.
 * An unsent draft is kept on this device until it is sent.
 */
export function ChatThread({ path, empty, onRead }: { path: string; empty: string; onRead?: () => void }) {
  const draftKey = `chat-draft:${path}`;
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [more, setMore] = useState(false);
  const [seenUpTo, setSeenUpTo] = useState(0);
  const [text, setText] = useState(() => { try { return localStorage.getItem(draftKey) ?? ""; } catch { return ""; } });
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const [signedOut, setSignedOut] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const stick = useRef(true); // keep the newest message in view unless the person scrolled up to read
  const lastId = useRef(0);
  const polling = useRef(false);
  const queue = useRef<Pending[]>([]);
  const flushing = useRef(false);

  // Keep the draft until it is sent.
  useEffect(() => { try { if (text) localStorage.setItem(draftKey, text); else localStorage.removeItem(draftKey); } catch { /* private mode */ } }, [text, draftKey]);

  const add = useCallback((incoming: ChatMessage[], atStart = false) => {
    if (!incoming.length) return;
    setMessages((now) => {
      const have = new Set((now ?? []).map((m) => m.id));
      const fresh = incoming.filter((m) => !have.has(m.id));
      const next = atStart ? [...fresh, ...(now ?? [])] : [...(now ?? []), ...fresh];
      lastId.current = Math.max(lastId.current, ...next.map((m) => m.id));
      return next;
    });
    // A message the poll brought back before its own send finished: it is no longer pending.
    const sent = new Set(incoming.map((m) => m.clientId).filter(Boolean));
    if (sent.size) {
      queue.current = queue.current.filter((p) => !sent.has(p.clientId));
      setPending([...queue.current]);
    }
  }, []);

  useEffect(() => {
    let live = true;
    setMessages(null); setMore(false); lastId.current = 0; stick.current = true;
    api<Thread>(path).then((r) => {
      if (!live) return;
      if (r.status === 401) { setSignedOut(true); setMessages([]); return; }
      if (!r.ok) { setError(r.message); setMessages([]); return; }
      setMessages(r.data.messages); setMore(r.data.more); setSeenUpTo(r.data.seenUpTo);
      lastId.current = Math.max(0, ...r.data.messages.map((m) => m.id));
      onRead?.();
    });
    return () => { live = false; };
  }, [path]);

  // Sends what is waiting, oldest first; stops at the first failure so the order never changes.
  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    while (queue.current.length && !queue.current[0].failed) {
      const next = queue.current[0];
      const r = await api<{ message: ChatMessage }>(path, "POST", { body: next.body, clientId: next.clientId });
      if (r.ok) {
        queue.current = queue.current.filter((p) => p.clientId !== next.clientId);
        setPending([...queue.current]);
        setError("");
        add([r.data.message]);
        continue;
      }
      if (r.status === 401) setSignedOut(true);
      // A message the server refuses (too long, empty) is dropped with the reason; a lost connection can be retried.
      if (r.status === 422) {
        queue.current = queue.current.filter((p) => p.clientId !== next.clientId);
        setText((t) => t || next.body);
        setError(r.message);
      } else {
        queue.current = queue.current.map((p) => ({ ...p, failed: true }));
        setOffline(r.status === 0);
        if (r.status !== 0 && r.status !== 401) setError(r.message);
      }
      setPending([...queue.current]);
      break;
    }
    flushing.current = false;
  }, [path, add]);

  function retry() {
    queue.current = queue.current.map((p) => ({ ...p, failed: false }));
    setPending([...queue.current]);
    flush();
  }

  const poll = useCallback(async () => {
    if (messages === null || polling.current || signedOut) return;
    polling.current = true;
    const r = await api<Thread>(`${path}?after=${lastId.current}`);
    polling.current = false;
    if (r.status === 401) { setSignedOut(true); return; }
    setOffline(!r.ok && r.status === 0);
    if (!r.ok) return;
    setSeenUpTo(r.data.seenUpTo);
    if (r.data.messages.length) { add(r.data.messages); onRead?.(); }
    // Back online: anything that failed goes out again by itself.
    if (queue.current.some((p) => p.failed)) retry();
  }, [messages === null, signedOut, path, add]);
  usePoll(poll, POLL_MS);
  useEffect(() => {
    const back = () => { setOffline(false); poll(); };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [poll]);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, pending]);

  async function older() {
    const el = list.current;
    const first = messages?.[0]?.id;
    if (!el || !first) return;
    const before = el.scrollHeight;
    const r = await api<Thread>(`${path}?before=${first}`);
    if (!r.ok) { setError(r.message); return; }
    stick.current = false;
    add(r.data.messages, true);
    setMore(r.data.more);
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - before; });
  }

  function send(e?: FormEvent) {
    e?.preventDefault();
    // Read the box itself, not state: a quick double tap must not send the same text twice.
    const body = (box.current ? box.current.value : text).trim();
    if (!body || signedOut) return;
    if (body.length > 2000) { setError("Messages can be up to 2000 characters."); return; }
    if (box.current) box.current.value = "";
    const item: Pending = { clientId: newId(), body, at: new Date().toISOString(), failed: false };
    queue.current = [...queue.current, item];
    setPending([...queue.current]);
    setText("");
    setError("");
    stick.current = true;
    box.current?.focus();
    flush();
  }

  function keys(e: KeyboardEvent<HTMLTextAreaElement>) {
    // On a computer Enter sends and Shift+Enter starts a new line; on a phone the Enter key makes a new line.
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); }
  }

  // The text box grows with the message, up to about five lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  const shown = messages ?? [];
  const lastMine = [...shown].reverse().find((m) => m.mine);
  const failed = pending.some((p) => p.failed);
  return (
    <div className="d-chat">
      <div className="d-chat-list" ref={list} role="log" aria-live="polite" aria-label="Messages"
        onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60; }}>
        {messages === null ? <p className="d-hint d-chat-empty">Loading…</p> : <>
          {more && <button type="button" className="d-button d-chat-older" onClick={older}>Show earlier messages</button>}
          {shown.length === 0 && pending.length === 0 && <div className="d-chat-empty"><MessageCircle size={34} aria-hidden="true" /><p>{empty}</p></div>}
          {shown.map((m, i) => (
            <div key={m.id} className="d-chat-item">
              {(i === 0 || dayKey(shown[i - 1].at) !== dayKey(m.at)) && <p className="d-chat-day"><span>{dayLabel(m.at)}</span></p>}
              <div className={`d-bubble ${m.mine ? "mine" : "theirs"}`}>
                <p>{m.body}</p>
                <time dateTime={m.at}>{time.format(new Date(m.at))}{m.mine && m.id === lastMine?.id && !pending.length && <> · {m.id <= seenUpTo ? "Seen" : "Sent"}</>}</time>
              </div>
            </div>
          ))}
          {pending.map((p) => (
            <div key={p.clientId} className="d-chat-item">
              <div className={`d-bubble mine pending ${p.failed ? "failed" : ""}`}>
                <p>{p.body}</p>
                <time dateTime={p.at}>{p.failed ? "Not sent" : "Sending…"}</time>
              </div>
            </div>
          ))}
          {failed && <button type="button" className="d-chat-retry" onClick={retry}>Not sent. Tap to try again</button>}
        </>}
      </div>
      {signedOut ? <p className="d-chat-offline" role="alert">You were signed out. <a href="/login">Sign in again</a> to keep chatting. Your unsent text is kept.</p>
        : offline && <p className="d-chat-offline" role="status">No connection. Your messages will be sent when you are back online.</p>}
      {error && <p className="d-error" role="alert">{error}</p>}
      <form className="d-chat-form" onSubmit={send}>
        <textarea ref={box} value={text} rows={1} maxLength={2000} placeholder="Type a message" aria-label="Your message" onChange={(e) => setText(e.target.value)} onKeyDown={keys} />
        <button className="d-chat-send" disabled={!text.trim() || signedOut} aria-label="Send"><SendHorizontal size={20} /></button>
      </form>
    </div>
  );
}
/** The couple's side: one conversation with the site owner. */
export function CoupleChat({ onRead }: { onRead: () => void }) {
  return (
    <section className="d-card d-chat-card">
      <div className="d-chat-head"><span className="d-chat-avatar" aria-hidden="true"><MessageCircle size={20} /></span><div><strong>Chat with us</strong><small>Questions about your invitation or payment? Write here.</small></div></div>
      <ChatThread path="my/messages" empty="Send us a message. We usually reply the same day." onRead={onRead} />
    </section>
  );
}

/** The owner's side: every couple who wrote, newest first, and the open conversation. */
export function OwnerInbox({ onRead }: { onRead: () => void }) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [open, setOpen] = useState<ChatSummary | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const r = await api<{ chats: ChatSummary[] }>("owner/chats");
    if (!r.ok) { setError(r.message); return; }
    setError("");
    setChats(r.data.chats);
  }, []);
  useEffect(() => { load(); }, [load]);
  usePoll(load, 5000);

  const q = query.trim().toLowerCase();
  const shown = (chats ?? []).filter((c) => !q || `${c.names} ${c.slug}`.toLowerCase().includes(q));
  return (
    <div className={`d-inbox ${open ? "reading" : ""}`}>
      <section className="d-card d-inbox-list">
        <div className="d-search"><Search size={17} aria-hidden="true" /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a customer" aria-label="Find a conversation" /></div>
        {error && <p className="d-error" role="alert">{error}</p>}
        {chats === null ? <p className="d-hint">Loading…</p> : shown.length === 0 ? <p className="d-hint">{chats.length ? "No conversations match." : "No messages yet. When a customer writes to you, it shows here."}</p> : (
          <ul>
            {shown.map((c) => (
              <li key={c.weddingId}>
                <button type="button" aria-current={open?.weddingId === c.weddingId ? "true" : undefined} onClick={() => { setOpen(c); setChats((all) => all && all.map((x) => x.weddingId === c.weddingId ? { ...x, unread: 0 } : x)); }}>
                  <span className="d-chat-avatar" aria-hidden="true">{c.names.trim().charAt(0).toUpperCase()}</span>
                  <span className="d-inbox-text">
                    <span className="d-inbox-top"><strong>{c.names}</strong><small>{ago(c.at)}</small></span>
                    <span className="d-inbox-last">{c.lastFromOwner && "You: "}{c.last}</span>
                  </span>
                  {c.unread > 0 && <b className="d-nav-badge inline" aria-label={`${c.unread} unread`}>{c.unread}</b>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="d-card d-chat-card d-inbox-thread">
        {open ? <>
          <div className="d-chat-head">
            <button type="button" className="d-icon-button d-inbox-back" onClick={() => setOpen(null)} aria-label="Back to all messages"><ArrowLeft size={20} /></button>
            <span className="d-chat-avatar" aria-hidden="true">{open.names.trim().charAt(0).toUpperCase()}</span>
            <div><strong>{open.names}</strong><small><a href={`/${open.slug}`} target="_blank" rel="noopener">/{open.slug}</a> · {eventOf(open.event).label} · {open.paid ? "Paid" : "Not paid"}</small></div>
          </div>
          <ChatThread key={open.weddingId} path={`owner/chats/${open.weddingId}`} empty="No messages yet." onRead={() => { onRead(); load(); }} />
        </> : <div className="d-chat-empty"><MessageCircle size={34} aria-hidden="true" /><p>Pick a conversation.</p></div>}
      </section>
    </div>
  );
}
