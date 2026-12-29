import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { MIcon, type MIconName } from "./icons";

type Item = { id: string; label: string };

const ICONS: Record<string, MIconName> = {
  home: "home", basics: "edit", design: "palette", photos: "photos", sections: "article", guests: "group",
  settings: "settings", payment: "card", pricing: "card", couples: "store", chat: "chat", messages: "chat", visits: "chart",
};
/** The four used most; everything else is under More. */
const MAIN = ["home", "design", "guests", "chat"];
const OWNER_MAIN = ["home", "couples", "messages", "design"];
/** Order of the rest in the More sheet. */
const REST = ["visits", "photos", "basics", "sections", "payment", "settings", "pricing", "guests"];
const SHORT: Record<string, string> = { home: "Home", photos: "Photos", chat: "Chat", couples: "Customers", messages: "Messages" };

/** Phones and tablets: an app-style bar at the bottom, with a sheet for the rest. Hidden on a laptop or PC (dash.css). */
export default function PhoneNav({ tabs, current, badges, owner, onGo, onSignOut, onAdd }: {
  tabs: Item[]; current: string; badges: Partial<Record<string, number>>; owner: boolean; onGo: (id: string) => void; onSignOut: () => void; onAdd?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const first = owner ? OWNER_MAIN : MAIN;
  const main = first.map((id) => tabs.find((t) => t.id === id)).filter((t): t is Item => !!t);
  const rank = (id: string) => (REST.indexOf(id) + 1 || 99);
  const rest = tabs.filter((t) => !first.includes(t.id)).sort((a, b) => rank(a.id) - rank(b.id));
  const restBadge = rest.reduce((sum, t) => sum + (badges[t.id] ?? 0), 0);
  const inMore = rest.some((t) => t.id === current);

  useEffect(() => {
    const box = sheet.current;
    if (!box) return;
    if (open && !box.open) box.showModal();
    if (!open && box.open) box.close();
  }, [open]);

  function go(id: string) {
    setOpen(false);
    onGo(id);
    window.scrollTo({ top: 0 });
  }

  const button = (id: string, label: string, active: boolean, onClick: () => void, extra?: number) => (
    <button key={id} type="button" className="d-nav-item" aria-current={active ? "page" : undefined} onClick={onClick}>
      <span className="d-nav-icon"><MIcon name={id === "more" ? "more" : ICONS[id] ?? "article"} />{!!extra && <b className="d-nav-badge" aria-label={`${extra} to check`}>{extra}</b>}</span>
      <span className="d-nav-label">{label}</span>
    </button>
  );

  return <>
    <nav className="d-bottom-nav" aria-label="Menu">
      {main.map((t) => button(t.id, SHORT[t.id] ?? t.label, current === t.id, () => go(t.id), badges[t.id]))}
      {button("more", "More", inMore || open, () => setOpen(true), restBadge)}
    </nav>
    <dialog ref={sheet} className="d-sheet" aria-label="More" onClose={() => setOpen(false)} onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div className="d-sheet-box">
        <span className="d-sheet-grip" aria-hidden="true" />
        <div className="d-sheet-head"><h3>More</h3><button type="button" className="d-icon-button" onClick={() => setOpen(false)} aria-label="Close"><MIcon name="close" size={22} /></button></div>
        {onAdd && <button type="button" className="d-button primary d-sheet-add" onClick={() => { setOpen(false); onAdd(); }}><Plus size={18} /> Add another event</button>}
        <ul>
          {rest.map((t) => (
            <li key={t.id}>
              <button type="button" aria-current={current === t.id ? "page" : undefined} onClick={() => go(t.id)}>
                <span className="d-sheet-icon"><MIcon name={ICONS[t.id] ?? "article"} size={22} /></span>
                <span>{t.label}</span>
                {!!badges[t.id] && <b className="d-nav-badge inline">{badges[t.id]}</b>}
                <MIcon name="chevron" size={20} />
              </button>
            </li>
          ))}
          <li className="d-sheet-out">
            <button type="button" onClick={() => { setOpen(false); onSignOut(); }}>
              <span className="d-sheet-icon"><MIcon name="logout" size={22} /></span><span>Sign out</span>
            </button>
          </li>
        </ul>
      </div>
    </dialog>
  </>;
}
