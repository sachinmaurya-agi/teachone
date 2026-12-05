import { randomToken } from "./tokens";

/** Free, account-less video meetings. Room names are long and unguessable. */
export function createMeeting() {
  const base = (process.env.MEETING_BASE_URL || "https://meet.jit.si").replace(/\/$/, "");
  const room = `TeachOne-${randomToken(18).replace(/[^A-Za-z0-9]/g, "")}`;
  return { provider: "Jitsi Meet", reference: `${base}/${room}` };
}

const ALLOWED_HOSTS = ["meet.jit.si", "meet.google.com", "zoom.us", "teams.microsoft.com", "teams.live.com"];

/** Tutors may replace the generated room with a link from an approved provider. */
export function validateMeetingUrl(url: string) {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return ALLOWED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}
