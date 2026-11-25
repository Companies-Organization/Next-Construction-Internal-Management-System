/** Thrown when there is no valid session. */
export class UnauthorizedError extends Error {
  constructor(message = 'Please sign in again.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

/** Thrown when the session is valid but the role is not allowed. */
export class ForbiddenError extends Error {
  constructor(message = 'You do not have permission to do that.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

/** A business-rule failure whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
