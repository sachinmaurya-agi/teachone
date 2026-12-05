/**
 * Lightweight text screening. TeachOne keeps all coordination on-platform, so
 * personal contact details are rejected in free-text fields, and abusive
 * language in feedback is held for moderator review.
 */
const CONTACT_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i, label: "an email address" },
  { re: /(?:\+?\d[\s-]?){9,}\d/, label: "a phone number" },
  { re: /\b(?:whats\s?app|telegram|snapchat|signal|insta(?:gram)?|wa\.me|t\.me)\b/i, label: "a private messaging handle" },
];

const BLOCKED_WORDS = ["idiot", "stupid", "dumb", "hate you", "shut up", "kill", "sexy", "porn", "bastard", "bitch", "fuck", "shit"];

export function findContactDetails(text: string) {
  for (const p of CONTACT_PATTERNS) if (p.re.test(text)) return p.label;
  return null;
}

export function containsAbuse(text: string) {
  const lower = text.toLowerCase();
  return BLOCKED_WORDS.some((w) => new RegExp(`\\b${w}\\b`).test(lower));
}

export function contactDetailsMessage(label: string) {
  return `Please remove ${label}. To keep everyone safe, TeachOne does not allow sharing personal contact details — all coordination happens through the platform.`;
}

/** Returns the moderation status a piece of feedback should start with. */
export function screenFeedback(text: string | null | undefined): "VISIBLE" | "FLAGGED" {
  if (!text) return "VISIBLE";
  return containsAbuse(text) || findContactDetails(text) ? "FLAGGED" : "VISIBLE";
}
