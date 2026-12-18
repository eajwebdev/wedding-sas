import { useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";

/** One question for the person: a title, a line of detail, and the button that does it. */
/** `type`: a word the person must type before the main button works, for what can't be undone. */
export type Ask = { title: string; body?: string; ok: string; danger?: boolean; type?: string };
type Open = Ask & { resolve: (yes: boolean) => void };

let show: ((ask: Open) => void) | null = null;

/** A simple modal in place of the browser's own "127.0.0.1 says" box. Resolves true only when the main button is pressed. */
export function confirmAction(ask: Ask): Promise<boolean> {
  return new Promise((resolve) => (show ? show({ ...ask, resolve }) : resolve(window.confirm(ask.title))));
}

/** Mounted once in the dashboard. Esc, Cancel or a click outside the box all mean "no". */
export function ConfirmHost() {
  const [open, setOpen] = useState<Open | null>(null);
  const [typed, setTyped] = useState("");
  const box = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    show = (ask) => { setTyped(""); setOpen((current) => { current?.resolve(false); return ask; }); };
    return () => { show = null; };
  }, []);
  useEffect(() => { if (open && !box.current?.open) box.current?.showModal(); }, [open]);

  function answer(yes: boolean) {
    open?.resolve(yes);
    box.current?.close();
    setOpen(null);
  }

  return (
    <dialog ref={box} className="d-modal" aria-labelledby="d-modal-title" aria-describedby={open?.body ? "d-modal-body" : undefined}
      onCancel={(e) => { e.preventDefault(); answer(false); }} onClick={(e) => e.target === e.currentTarget && answer(false)}>
      {open && (
        <div className="d-modal-box">
          <span className={`d-modal-icon ${open.danger ? "danger" : ""}`} aria-hidden="true">{open.danger ? <AlertTriangle size={22} /> : <HelpCircle size={22} />}</span>
          <h3 id="d-modal-title">{open.title}</h3>
          {open.body && <p id="d-modal-body">{open.body}</p>}
          {open.type && <div className="d-field d-modal-type">
            <label htmlFor="d-modal-typed">Type <b>{open.type}</b> to confirm</label>
            <input id="d-modal-typed" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
          </div>}
          <div className="d-modal-actions">
            {/* Opening focuses the first button, Cancel, so a stray Enter never does anything. */}
            <button type="button" className="d-button" onClick={() => answer(false)}>Cancel</button>
            <button type="button" className={`d-button ${open.danger ? "danger" : "primary"}`} disabled={!!open.type && typed.trim() !== open.type} onClick={() => answer(true)}>{open.ok}</button>
          </div>
        </div>
      )}
    </dialog>
  );
}
