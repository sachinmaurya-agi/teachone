/** Errors thrown by the service layer. Their messages are safe to show to users. */
export class AppError extends Error {
  constructor(message: string, public readonly code: string = "APP_ERROR") {
    super(message);
    this.name = "AppError";
  }
}
export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to do that.") {
    super(message, "FORBIDDEN");
  }
}
export class NotFoundError extends AppError {
  constructor(message = "Not found.") {
    super(message, "NOT_FOUND");
  }
}
export class ValidationError extends AppError {
  constructor(message: string) {
    super(message, "VALIDATION");
  }
}
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, "CONFLICT");
  }
}
export class RateLimitError extends AppError {
  constructor(message = "Too many attempts. Please wait a little and try again.") {
    super(message, "RATE_LIMIT");
  }
}
