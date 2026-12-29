import { useRef } from "react";
import { Check, ChevronsUpDown, Plus, X } from "lucide-react";
import { eventOf } from "@/lib/events";
import type { MyEvent } from "./api";

/** Every event of the account in plain sight, one tap to open it, with the add button below: in the side menu, and on Overview on phones. */
export function EventList({ events, current, onPick, onAdd }: { events: MyEvent[]; current: number; onPick: (e: MyEvent) => void; onAdd: () => void }) {
  return (
    <div className="d-my-events" role="group" aria-label="Your events">
      <h3>Your events</h3>
      {events.map((e) => (
        <button key={e.id} type="button" className="d-my-event" aria-current={e.id === current ? "true" : undefined} onClick={() => { if (e.id !== current) onPick(e); }}>
          <img src={eventOf(e.event).image} alt="" />
          <span><strong>{e.names}</strong><small>{eventOf(e.event).label}{e.unpaid && " · Not paid"}</small></span>
          {e.id === current && <Check size={17} aria-label="Open now" />}
        </button>
      ))}
      <button type="button" className="d-add-event" onClick={onAdd}><Plus size={18} /> Add another event</button>
    </div>
  );
}

/** The name at the top of the dashboard. A tap lists every event of the account, to open another one or add one. */
export default function EventSwitcher({ events, current, unread, onOpen, onPick, onAdd }: {
  events: MyEvent[]; current: number; unread: number; onOpen: () => void; onPick: (e: MyEvent) => void; onAdd: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null);
  const close = () => box.current?.close();
  const open = events.find((e) => e.id === current);
  return <>
    <button type="button" className="d-event-now" aria-haspopup="dialog" onClick={() => { onOpen(); box.current?.showModal(); }}>
      <strong>{open?.names}</strong><ChevronsUpDown size={16} aria-hidden="true" />
      {unread > 0 && <b className="d-nav-badge inline" aria-label={`${unread} unread in your other events`}>{unread}</b>}
      <span className="d-sr">Change or add an event</span>
    </button>
    <dialog ref={box} className="d-modal d-events" aria-labelledby="d-events-title" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="d-modal-box">
        <div className="d-events-head"><h3 id="d-events-title">Your events</h3><button type="button" className="d-icon-button" onClick={close} aria-label="Close"><X size={18} /></button></div>
        <ul>
          {events.map((e) => (
            <li key={e.id}>
              <button type="button" aria-current={e.id === current ? "true" : undefined} onClick={() => { close(); if (e.id !== current) onPick(e); }}>
                <img src={eventOf(e.event).image} alt="" />
                <span><strong>{e.names}</strong><small>{eventOf(e.event).label} · /{e.slug}</small></span>
                {e.paid ? <span className="d-pill good">Paid</span> : e.unpaid && <span className="d-pill warn">Not paid</span>}
                {e.id === current && <Check size={18} aria-label="Open now" />}
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="d-button wide" onClick={() => { close(); onAdd(); }}><Plus size={17} /> Add another event</button>
        <p>Each event has its own link, design, guest list and payment.</p>
      </div>
    </dialog>
  </>;
}
