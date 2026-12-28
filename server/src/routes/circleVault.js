import express from 'express';
import {
  changeMemberPin,
  claimModeratorPasscode,
  deleteMemberAccount,
  extractBearerSession,
  getCircleAuditLogs,
  getCircleStatus,
  getCircleWeeklyAggregate,
  getModeratorOverview,
  getUserVault,
  loginCircleUser,
  loginModerator,
  registerCircleUser,
  resetMemberByModerator,
  revokeBearerSession,
  saveUserVault,
  setMemberLocked,
  updateCircleConfig,
} from '../services/circleVault.js';

export function createCircleVaultRouter({ pool, config, apiLimiter }) {
  const router = express.Router();
  const limit = apiLimiter || ((_req, _res, next) => next());

  // ---- Public & Friend Circle Auth ----
  router.get('/circle/status', limit, async (_req, res, next) => {
    try {
      res.json(await getCircleStatus(pool, config));
    } catch (err) {
      next(err);
    }
  });

  router.post('/circle/register', limit, async (req, res, next) => {
    try {
      const result = await registerCircleUser(pool, {
        username: String(req.body?.username || ''),
        displayName: String(req.body?.displayName || ''),
        pin: String(req.body?.pin || ''),
      });
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.status(result.status).json({ token: result.token, user: result.user });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/circle/login', limit, async (req, res, next) => {
    try {
      const result = await loginCircleUser(pool, {
        username: String(req.body?.username || ''),
        pin: String(req.body?.pin || ''),
      });
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({
        token: result.token,
        user: result.user,
        publicState: result.publicState,
        encryptedPrivate: result.encryptedPrivate,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/circle/logout', limit, async (req, res, next) => {
    try {
      await revokeBearerSession(pool, req.headers.authorization);
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/vault', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role === 'moderator') {
        return res
          .status(401)
          .json({ error: 'Sign in with your friend account to load your encrypted vault.' });
      }
      const result = await getUserVault(pool, session.username);
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({
        publicState: result.publicState,
        encryptedPrivate: result.encryptedPrivate,
      });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/vault', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role === 'moderator') {
        return res
          .status(401)
          .json({ error: 'Sign in with your friend account to save your encrypted vault.' });
      }
      const result = await saveUserVault(pool, session.username, {
        publicState: req.body?.publicState,
        encryptedPrivate: req.body?.encryptedPrivate,
      });
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/circle/change-pin', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role === 'moderator') {
        return res.status(401).json({ error: 'Sign in with your friend account first.' });
      }
      const result = await changeMemberPin(
        pool,
        session.username,
        String(req.body?.currentPin || ''),
        String(req.body?.newPin || ''),
        req.body?.encryptedPrivate,
      );
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/circle/delete-account', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role === 'moderator') {
        return res.status(401).json({ error: 'Sign in with your friend account first.' });
      }
      const result = await deleteMemberAccount(
        pool,
        session.username,
        String(req.body?.pin || ''),
      );
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/circle/weekly-recap', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session) {
        return res.status(401).json({ error: 'Sign in to view anonymous circle weekly totals.' });
      }
      return res.json(await getCircleWeeklyAggregate(pool));
    } catch (err) {
      return next(err);
    }
  });

  // ---- Moderator Portal (Aggregate Only — Zero Private Data Access) ----
  router.post('/moderator/claim', limit, async (req, res, next) => {
    try {
      const result = await claimModeratorPasscode(pool, String(req.body?.passcode || ''));
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.status(result.status).json({ token: result.token });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/moderator/login', limit, async (req, res, next) => {
    try {
      const result = await loginModerator(pool, String(req.body?.passcode || ''));
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ token: result.token });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/moderator/overview', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role !== 'moderator') {
        return res.status(401).json({ error: 'Moderator authentication required.' });
      }
      return res.json(await getModeratorOverview(pool));
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/moderator/config', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role !== 'moderator') {
        return res.status(401).json({ error: 'Moderator authentication required.' });
      }
      const nextConfig = await updateCircleConfig(pool, {
        maxMembers: req.body?.maxMembers,
        announcement: req.body?.announcement,
      });
      return res.json({ config: nextConfig });
    } catch (err) {
      return next(err);
    }
  });

  router.patch('/moderator/members/:username/lock', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role !== 'moderator') {
        return res.status(401).json({ error: 'Moderator authentication required.' });
      }
      const result = await setMemberLocked(
        pool,
        req.params.username,
        Boolean(req.body?.locked),
      );
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/moderator/members/:username', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role !== 'moderator') {
        return res.status(401).json({ error: 'Moderator authentication required.' });
      }
      const result = await resetMemberByModerator(pool, req.params.username);
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/moderator/circle-audit-logs', limit, async (req, res, next) => {
    try {
      const session = await extractBearerSession(pool, req.headers.authorization);
      if (!session || session.role !== 'moderator') {
        return res.status(401).json({ error: 'Moderator authentication required.' });
      }
      const rawLimit = req.query.limit !== undefined ? Number(req.query.limit) : 25;
      const rawOffset = req.query.offset !== undefined ? Number(req.query.offset) : 0;
      const result = await getCircleAuditLogs(pool, { limit: rawLimit, offset: rawOffset });
      if (!result.ok) return res.status(result.status).json({ error: result.error });
      return res.json({
        items: result.items,
        total: result.total,
        limit: result.limit,
        offset: result.offset,
      });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
