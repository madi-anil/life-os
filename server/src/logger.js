import crypto from 'node:crypto';
import pino from 'pino';
import pinoHttp from 'pino-http';

const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'req.body.passcode',
  'req.body.pin',
  'req.body.password',
  'req.body.token',
  'req.body.ciphertext',
  'req.body.currentPasscode',
  'req.body.newPasscode',
  'req.body.inviteCode',
  'req.body.invite_code',
  'req.body.turnstileToken',
  'req.body.transactions',
  'req.body.statement',
  'req.body.upiId',
  'req.body.imageDataUrl',
  'passcode',
  'passcode_hash',
  'invite_code_hash',
  'vault',
  'ciphertext',
  'upiId',
];

export function createLogger(level = 'info') {
  return pino({
    level,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
  });
}

export function createHttpLogger(logger) {
  return pinoHttp({
    logger,
    genReqId(req, res) {
      const existing = req.headers['x-request-id'];
      const id =
        typeof existing === 'string' && existing.length > 0 && existing.length <= 100
          ? existing
          : crypto.randomUUID();
      res.setHeader('x-request-id', id);
      return id;
    },
    autoLogging: {
      ignore(req) {
        return req.url === '/health' || req.url === '/api/health';
      },
    },
  });
}
