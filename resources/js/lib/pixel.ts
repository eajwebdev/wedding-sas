/** Meta Pixel events. The Pixel is only on the page when the server set it up (META_PIXEL_ID); otherwise these do nothing. */
type Fbq = (command: "track" | "trackCustom", event: string, params?: Record<string, unknown>, options?: { eventID?: string }) => void;

export function track(event: string, params?: Record<string, unknown>, eventId?: string) {
  const fbq = (window as unknown as { fbq?: Fbq }).fbq;
  try { fbq?.("track", event, params, eventId ? { eventID: eventId } : undefined); } catch {}
}

/** Tracks the event, then gives the Pixel a moment to send it before the page goes elsewhere. */
export function trackThenGo(event: string, href: string, eventId?: string) {
  const has = typeof (window as unknown as { fbq?: Fbq }).fbq === "function";
  track(event, undefined, eventId);
  window.setTimeout(() => window.location.assign(href), has ? 400 : 0);
}
