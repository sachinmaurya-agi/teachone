import { describe, expect, it } from "vitest";
import { canBookForLearner, canConfirmForLearner, canSeeMeetingLink, canViewSession, type Actor } from "@/lib/permissions";
import { findContactDetails, screenFeedback } from "@/lib/moderation";

const actor = (id: string, role: Actor["role"]): Actor => ({ id, role, accountStatus: "ACTIVE" });
const minor = { userId: null, profileType: "MINOR" as const, guardianLinks: [{ guardianId: "g1", consentStatus: "GRANTED" as const }] };
const adult = { userId: "l1", profileType: "ADULT" as const, guardianLinks: [] };

describe("server-side permissions", () => {
  it("only consenting guardians can book for minors", () => {
    expect(canBookForLearner(actor("g1", "GUARDIAN"), minor)).toBe(true);
    expect(canBookForLearner(actor("g2", "GUARDIAN"), minor)).toBe(false);
    expect(canBookForLearner(actor("t1", "TUTOR"), minor)).toBe(false);
    expect(canBookForLearner(actor("g1", "GUARDIAN"), { ...minor, guardianLinks: [{ guardianId: "g1", consentStatus: "WITHDRAWN" }] })).toBe(false);
  });
  it("adult learners book only for themselves", () => {
    expect(canBookForLearner(actor("l1", "LEARNER"), adult)).toBe(true);
    expect(canBookForLearner(actor("l2", "LEARNER"), adult)).toBe(false);
  });
  it("only the guardian confirms attendance for a minor", () => {
    expect(canConfirmForLearner(actor("g1", "GUARDIAN"), minor)).toBe(true);
    expect(canConfirmForLearner(actor("t1", "TUTOR"), minor)).toBe(false);
  });
  it("meeting links are visible to participants only, not staff", () => {
    const s = { tutorUserId: "t1", learner: minor };
    expect(canSeeMeetingLink(actor("t1", "TUTOR"), s)).toBe(true);
    expect(canSeeMeetingLink(actor("g1", "GUARDIAN"), s)).toBe(true);
    expect(canSeeMeetingLink(actor("a1", "ADMIN"), s)).toBe(false);
    expect(canViewSession(actor("a1", "ADMIN"), s)).toBe(true);
    expect(canViewSession(actor("x", "LEARNER"), s)).toBe(false);
  });
});

describe("content screening", () => {
  it("detects personal contact details", () => {
    expect(findContactDetails("mail me at kid@example.com")).toBe("an email address");
    expect(findContactDetails("call +91 98765 43210")).toBe("a phone number");
    expect(findContactDetails("add me on WhatsApp")).toBe("a private messaging handle");
    expect(findContactDetails("Quadratic equations, chapter 4")).toBeNull();
  });
  it("holds abusive or contact-sharing feedback for moderation", () => {
    expect(screenFeedback("Very clear, thank you")).toBe("VISIBLE");
    expect(screenFeedback("you are stupid")).toBe("FLAGGED");
    expect(screenFeedback("text me 9876543210")).toBe("FLAGGED");
  });
});
