import { toFieldErrors } from '@life-os/shared';

export class AppError extends Error {
  constructor(status, message, fields = null) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.fields = fields;
  }
}

export function validate(schema, input) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const formatted = toFieldErrors(result.error);
    if (formatted.errors) {
      throw new AppError(400, 'Validation failed', formatted.errors);
    }
    throw new AppError(400, formatted.error || 'Invalid request');
  }
  return result.data;
}

export function createErrorHandler(logger) {
  return function errorHandler(err, req, res, _next) {
    if (err instanceof AppError) {
      if (err.fields) {
        return res.status(err.status).json({ errors: err.fields });
      }
      return res.status(err.status).json({ error: err.message });
    }

    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large' });
    }

    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
      return res.status(400).json({ error: 'Malformed JSON body' });
    }

    // PostgreSQL common constraint / UUID format errors mapped safely.
    if (err?.code === '22P02') {
      return res.status(400).json({ error: 'Invalid input syntax' });
    }
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'Resource already exists' });
    }
    if (err?.code === '23514' || err?.code === '23503') {
      return res.status(400).json({ error: 'Input violates data constraints' });
    }
    if (
      err?.code === 'ECONNREFUSED' ||
      err?.code === 'ENOTFOUND' ||
      err?.code === 'ETIMEDOUT' ||
      err?.code === 'ECONNRESET' ||
      err?.code === '57P01'
    ) {
      let dbHost = 'none';
      try {
        const raw = (process.env.DATABASE_URL || '').trim();
        if (raw) {
          dbHost = raw.startsWith('/') ? 'unix-socket' : new URL(raw).host || 'unknown-host';
        }
      } catch {
        dbHost = 'invalid-url';
      }
      logger?.warn({ code: err.code, dbHost, path: req?.path }, 'Database unreachable');
      return res.status(503).json({
        error: 'Database is unreachable. Check your DATABASE_URL secret in AI Studio.',
      });
    }

    logger?.error({ err, reqId: req?.id, path: req?.path }, 'Unhandled server error');
    return res.status(500).json({ error: 'Something went wrong' });
  };
}
