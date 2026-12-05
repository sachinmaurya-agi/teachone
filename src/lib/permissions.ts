/**
 * Pure, server-side authorisation rules. Every service calls these before
 * reading or changing sensitive data — hiding UI is never relied upon.
 */
import type { AccountStatus, ConsentStatus, ProfileType, Role } from "@prisma/client";
import { ForbiddenError } from "./errors";

export interface Actor {
  id: string;
  role: Role;
  accountStatus: AccountStatus;
  name?: string;
  timezone?: string;
  emailVerified?: Date | null;
}

export interface LearnerProfileAccess {
  userId: string | null;
  profileType: ProfileType;
  guardianLinks: { guardianId: string; consentStatus: ConsentStatus }[];
}

export interface SessionAccess {
  tutorUserId: string;
  learner: LearnerProfileAccess;
}

export const isAdmin = (a: Actor) => a.role === "ADMIN";
export const isStaff = (a: Actor) => a.role === "ADMIN" || a.role === "MODERATOR";

export function assertActive(actor: Actor | null | undefined): asserts actor is Actor {
  if (!actor) throw new ForbiddenError("Please log in to continue.");
  if (actor.accountStatus !== "ACTIVE") throw new ForbiddenError("Your account is not active.");
}

export function assertRole(actor: Actor | null | undefined, ...roles: Role[]): asserts actor is Actor {
  assertActive(actor);
  if (!roles.includes(actor.role)) throw new ForbiddenError();
}

/** Learner themself (adult) or a linked guardian whose consent has not been withdrawn. */
export function canManageLearner(actor: Actor, profile: LearnerProfileAccess) {
  if (profile.profileType === "ADULT" && profile.userId === actor.id) return true;
  return profile.guardianLinks.some((g) => g.guardianId === actor.id && g.consentStatus !== "WITHDRAWN");
}

/** Booking on behalf of a learner additionally requires recorded guardian consent for minors. */
export function canBookForLearner(actor: Actor, profile: LearnerProfileAccess) {
  if (actor.role !== "LEARNER" && actor.role !== "GUARDIAN") return false;
  if (profile.profileType === "MINOR") {
    return (
      actor.role === "GUARDIAN" &&
      profile.guardianLinks.some((g) => g.guardianId === actor.id && g.consentStatus === "GRANTED")
    );
  }
  return profile.userId === actor.id;
}

/** Who may confirm attendance / give feedback: adult learner, or guardian for a minor. */
export function canConfirmForLearner(actor: Actor, profile: LearnerProfileAccess) {
  if (profile.profileType === "MINOR") {
    return profile.guardianLinks.some((g) => g.guardianId === actor.id && g.consentStatus === "GRANTED");
  }
  return profile.userId === actor.id;
}

export function sessionRoleOf(actor: Actor, s: SessionAccess) {
  return {
    isTutor: s.tutorUserId === actor.id,
    isLearnerSide: canManageLearner(actor, s.learner),
    isStaff: isStaff(actor),
  };
}

export function canViewSession(actor: Actor, s: SessionAccess) {
  const r = sessionRoleOf(actor, s);
  return r.isTutor || r.isLearnerSide || r.isStaff;
}

/** Meeting links are visible only to the session's own participants — not even to staff. */
export function canSeeMeetingLink(actor: Actor, s: SessionAccess) {
  const r = sessionRoleOf(actor, s);
  return r.isTutor || r.isLearnerSide;
}
