/** Calls Laravel's /api routes with the session cookie; every request echoes the XSRF-TOKEN cookie back. */
export type Result<T> = { ok: boolean; status: number; data: T; message: string };

/** One of the account's events: its number, address, kind, who it is for, and whether it still has to be paid. */
export type MyEvent = { id: number; slug: string; event: string; names: string; paid: boolean; unpaid: boolean };

/** The event this page has open. Every request says so, so two tabs with two events never mix them up. */
let openEvent: number | null = null;
export const setOpenEvent = (id: number) => { openEvent = id; };
/** For plain links, which can't send the header. */
export const eventQuery = () => (openEvent === null ? "" : `?event=${openEvent}`);

export async function api<T = Record<string, never>>(path: string, method = "GET", body?: unknown, retried = false): Promise<Result<T>> {
  const xsrf = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]+)/)?.[1];
  const headers: Record<string, string> = { Accept: "application/json" };
  if (xsrf) headers["X-XSRF-TOKEN"] = decodeURIComponent(xsrf);
  if (openEvent !== null) headers["X-Event"] = String(openEvent);
  const isForm = body instanceof FormData;
  if (body !== undefined && !isForm) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, { method, headers, credentials: "same-origin", body: body === undefined ? undefined : isForm ? body : JSON.stringify(body) });
  } catch {
    return { ok: false, status: 0, data: {} as T, message: "Can't reach the server. Check your connection and try again." };
  }
  // 419: the page's token is missing or old. Fetch a new one and try once more.
  if (res.status === 419 && !retried) {
    await api("session");
    return api<T>(path, method, body, true);
  }
  const data = await res.json().catch(() => ({}));
  const first = data.errors ? (Object.values(data.errors)[0] as string[])?.[0] : undefined;
  const message = res.ok ? "" : first
    ?? (res.status === 401 ? "You were signed out. Open the sign-in page in another tab, sign in, then try again here."
      : res.status === 429 ? data.message && !/^Too Many/.test(data.message) ? data.message : "Too many tries. Wait a minute and try again."
      : res.status === 413 ? "That file is too large."
      : res.status >= 500 ? "Something went wrong on our side. Try again."
      : data.message || "Something went wrong. Try again.");
  return { ok: res.ok, status: res.status, data, message };
}

export type Reply = { attendance: "yes" | "no"; guestCount: number; phone: string; message: string; answer: string };
export type Rsvp = Reply & { id: number; inviteId: number | null; guestName: string; createdAt: string };
export type Invite = { id: number; code: string; name: string; seats: number; createdAt: string; reply: Reply | null };
/** `hiddenReplies`: until the invitation is paid, only how many replies came in (null once paid, or when free). */
export type GuestData = { rsvps: Rsvp[]; invites: Invite[]; maxInviteSeats: number; hiddenReplies: number | null };

/** A payment receipt: "review" while the owner checks it, then "paid" or "declined" (`note` says why). */
export type Receipt = { id: number; status: "review" | "paid" | "declined"; amount: number; reference: string; note: string; sentAt: string };

export type Uploaded = { src: string; width?: number; height?: number };

/** A smaller copy of a picture, made in the browser so phone photos upload quickly. Throws when the browser can't read it. */
export async function shrink(file: File, limit: number, type = "image/jpeg"): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject()), type, 0.9));
}

export async function upload(file: File, kind: "photo" | "logo" | "music"): Promise<Result<Uploaded>> {
  let blob: Blob = file;
  if (kind !== "music") {
    try {
      blob = kind === "logo" ? await shrink(file, 1024, "image/png") : await shrink(file, 2048);
    } catch {
      return { ok: false, status: 0, data: {} as Uploaded, message: `${file.name}: this browser can't read that photo. Save it as JPG or PNG first.` };
    }
  }
  const form = new FormData();
  form.append("file", blob, kind === "music" ? "song.mp3" : kind === "logo" ? "logo.png" : "photo.jpg");
  form.append("kind", kind);
  return api<Uploaded>("my/upload", "POST", form);
}
