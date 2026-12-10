/**
 * Application error model.
 *
 * Every error carries an HTTP status and a stable business error code of the
 * form HTTP_STATUS * 100 + sequence (for example 40401 = "not found").
 * The global error handler converts these into the unified JSON envelope:
 *   { "code": 40401, "message": "...", "data": null }
 */

export const ErrorCode = {
  VALIDATION: 40001,
  BAD_REQUEST: 40002,
  UNAUTHORIZED: 40101,
  INVALID_CREDENTIALS: 40102,
  FORBIDDEN: 40301,
  ACCOUNT_SUSPENDED: 40302,
  NOT_FOUND: 40401,
  ENDPOINT_NOT_FOUND: 40400,
  CONFLICT: 40901,
  DUPLICATE: 40902,
  PAYLOAD_TOO_LARGE: 41301,
  UNSUPPORTED_MEDIA: 41501,
  INTERNAL: 50001,
} as const;

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: number;
  public readonly details?: unknown;

  constructor(status: number, code: number, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message: string, code: number = ErrorCode.VALIDATION): ApiError =>
  new ApiError(400, code, message);

export const unauthorized = (message = 'Authentication required. Please log in.'): ApiError =>
  new ApiError(401, ErrorCode.UNAUTHORIZED, message);

export const forbidden = (message = 'You do not have permission to perform this action.'): ApiError =>
  new ApiError(403, ErrorCode.FORBIDDEN, message);

export const notFound = (message = 'The requested resource was not found.'): ApiError =>
  new ApiError(404, ErrorCode.NOT_FOUND, message);

export const conflict = (message: string, code: number = ErrorCode.CONFLICT): ApiError =>
  new ApiError(409, code, message);
