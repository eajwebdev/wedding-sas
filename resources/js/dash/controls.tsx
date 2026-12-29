import { useId, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from "lucide-react";
import type { Content } from "@/lib/content";
import { giftIcons, programIcons } from "@/components/Sections";
import styles from "../../content/styles.json";
import { upload, type Uploaded } from "./api";
import type { FieldSpec, ListSpec } from "./fields";

export type Edit = { content: Content; set: (path: string, value: unknown) => void };

export const getAt = (source: unknown, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], source);
export function setAt<T>(source: T, path: string, value: unknown): T {
  const [key, ...rest] = path.split(".");
  return { ...source, [key]: rest.length ? setAt((source as Record<string, unknown>)[key], rest.join("."), value) : value } as T;
}

type TextProps = { label: string; value: string; onChange: (v: string) => void; area?: boolean; hint?: ReactNode; type?: string; placeholder?: string; maxLength?: number };
export function TextField({ label, value, onChange, area, hint, type = "text", placeholder, maxLength = area ? 1500 : 400 }: TextProps) {
  const id = useId();
  const shared = { id, value, placeholder, maxLength, "aria-describedby": hint ? `${id}-hint` : undefined, onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value) };
  return (
    <div className="d-field">
      <label htmlFor={id}>{label}</label>
      {area ? <textarea {...shared} rows={Math.min(6, Math.max(2, value.split("\n").length, Math.ceil(value.length / 48)))} /> : <input {...shared} type={type} />}
      {hint && <p id={`${id}-hint`} className="d-hint">{hint}</p>}
    </div>
  );
}

export function NumberField({ label, value, min, max, onChange, hint }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void; hint?: string }) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  return (
    <div className="d-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="number" inputMode="numeric" min={min} max={max} value={draft}
        onChange={(e) => { setDraft(e.target.value); const n = Number(e.target.value); if (e.target.value && Number.isInteger(n) && n >= min && n <= max) onChange(n); }}
        onBlur={() => setDraft(String(value))} />
      {hint && <p className="d-hint">{hint}</p>}
    </div>
  );
}

export function SelectField({ label, value, options, onChange, style }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void; style?: (v: string) => React.CSSProperties }) {
  const id = useId();
  return (
    <div className="d-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} style={style?.(value)}>
        {options.map((o) => <option key={o} value={o} style={style?.(o)}>{o.replace(/_/g, " ")}</option>)}
      </select>
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint, name }: { label: string; name?: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="d-toggle">
      <input type="checkbox" role="switch" aria-label={name} checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="d-switch" aria-hidden="true" />
      <span>{label}{hint && <small>{hint}</small>}</span>
    </label>
  );
}

/** One design choice from resources/content/styles.json, as a row of buttons. */
export function StyleField({ name, edit, hint }: { name: keyof typeof styles; edit: Edit; hint?: string }) {
  const { label, options } = styles[name];
  return (
    <fieldset className="d-field d-choice">
      <legend>{label}</legend>
      <div>{Object.entries(options).map(([value, text]) => (
        <button key={value} type="button" aria-pressed={edit.content.style[name] === value} onClick={() => edit.set(`style.${name}`, value)}>{text}</button>
      ))}</div>
      {hint && <p className="d-hint">{hint}</p>}
    </fieldset>
  );
}

/** The gallery styles, each with a small moving drawing of what it does (.gp-* in dash.css). */
export function GalleryField({ edit, onPick }: { edit: Edit; onPick: () => void }) {
  return (
    <div className="d-galleries">
      {Object.entries(styles.gallery.options).map(([value, text]) => (
        <button key={value} type="button" aria-pressed={edit.content.style.gallery === value} onClick={() => { edit.set("style.gallery", value); onPick(); }}>
          <span className={`gp gp-${value}`} aria-hidden="true"><b>{[0, 1, 2, 3, 4, 5].map((i) => <i key={i} />)}</b></span>{text}
        </button>
      ))}
    </div>
  );
}

/** Color picker plus a box for typing the code. */
export function ColorField({ label, value, onChange, hint }: { label: string; value: string; onChange: (v: string) => void; hint?: string }) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className="d-field">
      <label htmlFor={id}>{label}</label>
      <div className="d-color">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={`${label}: pick a color`} />
        <input id={id} type="text" value={draft ?? value} maxLength={7} spellCheck={false}
          onChange={(e) => {
            const v = e.target.value.trim();
            setDraft(v);
            const hex = v.startsWith("#") ? v : `#${v}`;
            if (/^#[0-9a-f]{6}$/i.test(hex)) onChange(hex.toLowerCase());
          }}
          onBlur={() => setDraft(null)} />
      </div>
      {hint && <p className="d-hint">{hint}</p>}
    </div>
  );
}

function IconPicker({ label, value, icons, onChange }: { label: string; value: string; icons: typeof giftIcons; onChange: (v: string) => void }) {
  return (
    <fieldset className="d-field d-icons">
      <legend>{label}</legend>
      <div>{Object.entries(icons).map(([name, Icon]) => (
        <button key={name} type="button" aria-label={name} aria-pressed={name === value} onClick={() => onChange(name)}><Icon size={17} strokeWidth={1.6} /></button>
      ))}</div>
    </fieldset>
  );
}

export function Fields({ specs, edit }: { specs: FieldSpec[]; edit: Edit }) {
  return <>{specs.map((f) => (
    <TextField key={f.path} label={f.label} area={f.area} hint={f.hint} value={String(getAt(edit.content, f.path) ?? "")} onChange={(v) => edit.set(f.path, v)} />
  ))}</>;
}

/** Moves one item of a list up or down. */
export function moved<T>(list: T[], from: number, by: number) {
  const next = [...list];
  next.splice(from + by, 0, ...next.splice(from, 1));
  return next;
}

export function MoveButtons({ index, count, name, onMove }: { index: number; count: number; name: string; onMove: (by: number) => void }) {
  return <>
    <button type="button" className="d-icon-button" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move ${name} up`}><ArrowUp size={16} /></button>
    <button type="button" className="d-icon-button" disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${name} down`}><ArrowDown size={16} /></button>
  </>;
}

/** Add, edit, reorder and remove the items of one list. */
export function ListEditor({ spec, edit }: { spec: ListSpec; edit: Edit }) {
  const items = getAt(edit.content, spec.path) as Record<string, string>[];
  const save = (next: Record<string, string>[]) => edit.set(spec.path, next);
  return (
    <div className="d-list">
      <h4>{spec.title}</h4>
      {items.map((item, i) => {
        const name = `${spec.title.toLowerCase()} ${i + 1}`;
        const change = (key: string, value: string) => save(items.map((it, j) => (j === i ? { ...it, [key]: value } : it)));
        return (
          <div key={i} className="d-item">
            <div className="d-item-head">
              <span>{i + 1}</span>
              <MoveButtons index={i} count={items.length} name={name} onMove={(by) => save(moved(items, i, by))} />
              <button type="button" className="d-icon-button danger" onClick={() => save(items.filter((_, j) => j !== i))} aria-label={`Remove ${name}`}><Trash2 size={16} /></button>
            </div>
            {spec.fields.map((f) => f.kind === "color" ? <ColorField key={f.key} label={f.label} value={item[f.key]} onChange={(v) => change(f.key, v)} />
              : f.kind === "programIcon" || f.kind === "giftIcon" ? <IconPicker key={f.key} label={f.label} value={item[f.key]} icons={f.kind === "giftIcon" ? giftIcons : programIcons} onChange={(v) => change(f.key, v)} />
              : <TextField key={f.key} label={f.label} area={f.kind === "area"} value={item[f.key]} onChange={(v) => change(f.key, v)} />)}
          </div>
        );
      })}
      <button type="button" className="d-button" disabled={items.length >= spec.max} onClick={() => save([...items, { ...spec.blank }])}><Plus size={16} /> {spec.add}</button>
    </div>
  );
}

/** A button that uploads one or more files, one at a time, and reports each as it lands. */
export function UploadButton({ kind, label, multiple, onDone }: { kind: "photo" | "logo" | "music"; label: string; multiple?: boolean; onDone: (file: Uploaded) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    setErrors([]);
    for (const [i, file] of files.entries()) {
      setStatus(files.length > 1 ? `Uploading ${i + 1} of ${files.length}…` : "Uploading…");
      const res = await upload(file, kind);
      if (res.ok) done.current(res.data); else setErrors((list) => [...list, res.message]);
    }
    setStatus("");
  }
  return (
    <div className="d-upload">
      <input ref={input} type="file" hidden multiple={multiple} accept={kind === "music" ? ".mp3,audio/mpeg" : "image/*"} onChange={pick} />
      <button type="button" className="d-button" disabled={!!status} onClick={() => input.current?.click()}><Upload size={16} /> {status || label}</button>
      {errors.map((m, i) => <p key={i} className="d-error" role="alert">{m}</p>)}
    </div>
  );
}
