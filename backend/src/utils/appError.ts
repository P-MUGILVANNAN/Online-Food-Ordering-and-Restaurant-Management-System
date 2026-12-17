export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly errors: unknown[];

  constructor(
    message: string,
    statusCode = 400,
    code = 'BAD_REQUEST',
    errors: unknown[] = []
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
