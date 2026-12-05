import type {
  EducationLevel,
  Familiarity,
  GoalStatus,
  ReportCategory,
  ReportStatus,
  RequestStatus,
  SessionStatus,
  VerificationStatus,
} from "@prisma/client";

export const EDUCATION_LEVELS: { value: EducationLevel; label: string }[] = [
  { value: "PRIMARY", label: "Primary school" },
  { value: "SECONDARY", label: "Secondary school" },
  { value: "HIGHER_SECONDARY", label: "Higher secondary" },
  { value: "UNDERGRADUATE", label: "Undergraduate" },
  { value: "POSTGRADUATE", label: "Postgraduate" },
  { value: "ADULT", label: "Adult learner" },
];
export const EDUCATION_ORDER: EducationLevel[] = EDUCATION_LEVELS.map((l) => l.value);
export const educationLabel = (v: EducationLevel) =>
  EDUCATION_LEVELS.find((l) => l.value === v)?.label ?? v;

export const FAMILIARITY: { value: Familiarity; label: string }[] = [
  { value: "COMPLETE_BEGINNER", label: "I am a complete beginner" },
  { value: "KNOWS_BASICS", label: "I understand the basics" },
  { value: "NEEDS_PROBLEM_HELP", label: "I need help solving problems" },
  { value: "EXAM_PREPARATION", label: "I need examination preparation" },
];
export const familiarityLabel = (v: Familiarity) => FAMILIARITY.find((f) => f.value === v)?.label ?? v;

export const TIME_SLOTS = [
  { value: "MORNING", label: "Mornings (before 12 PM)" },
  { value: "AFTERNOON", label: "Afternoons (12–5 PM)" },
  { value: "EVENING", label: "Evenings (after 5 PM)" },
  { value: "WEEKEND", label: "Weekends" },
] as const;

export const LANGUAGES = [
  "English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada",
  "Malayalam", "Punjabi", "Urdu", "Odia", "Spanish", "French", "German", "Arabic",
  "Portuguese", "Mandarin", "Japanese", "Swahili",
];

export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const SESSION_DURATIONS = [30, 60] as const;

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  PENDING: "Pending",
  ACCEPTED: "Accepted",
  RESCHEDULING_REQUESTED: "Rescheduling requested",
  SCHEDULED: "Scheduled",
  DECLINED: "Declined",
  CANCELLED: "Cancelled",
};

export const SESSION_STATUS_LABEL: Record<SessionStatus, string> = {
  SCHEDULED: "Scheduled",
  AWAITING_CONFIRMATION: "Awaiting confirmation",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
  NO_SHOW: "No show",
  UNDER_REVIEW: "Under review",
};

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  SUSPENDED: "Suspended",
};

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  NOT_STARTED: "Not started",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
};

export const REPORT_CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: "INAPPROPRIATE_BEHAVIOUR", label: "Inappropriate behaviour" },
  { value: "HARASSMENT", label: "Harassment" },
  { value: "MISREPRESENTATION", label: "Misrepresentation of qualifications" },
  { value: "UNWANTED_CONTACT", label: "Unwanted contact" },
  { value: "INAPPROPRIATE_MATERIAL", label: "Inappropriate teaching material" },
  { value: "SAFETY_CONCERN", label: "Safety concern" },
  { value: "SUSPICIOUS_ACTIVITY", label: "Suspicious activity" },
];
export const reportCategoryLabel = (v: ReportCategory) =>
  REPORT_CATEGORIES.find((c) => c.value === v)?.label ?? v;

export const REPORT_STATUS_LABEL: Record<ReportStatus, string> = {
  SUBMITTED: "Submitted",
  UNDER_INVESTIGATION: "Under investigation",
  ACTION_REQUIRED: "Action required",
  RESOLVED: "Resolved",
  ESCALATED: "Escalated",
};

export const VERIFICATION_METHODS = [
  "Partner institution confirmation",
  "NGO volunteer programme validation",
  "Video interview with moderator",
  "Identity document check (not stored)",
  "Professional reference check",
];

/** Statuses that occupy a tutor's (or learner's) time slot. */
export const BLOCKING_SESSION_STATUSES: SessionStatus[] = [
  "SCHEDULED",
  "AWAITING_CONFIRMATION",
  "UNDER_REVIEW",
  "COMPLETED",
];

/** Minimum notice (minutes) before a session may start when requesting. */
export const MIN_BOOKING_NOTICE_MINUTES = 120;
/** How far ahead learners can book. */
export const BOOKING_HORIZON_DAYS = 21;
