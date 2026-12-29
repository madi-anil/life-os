/**
 * Central Feature Flag definitions shared by client and server.
 * Precedence: per-user overrides -> envOverrides / environment vars -> DEFAULT_FEATURES.
 * Features can be toggled globally or per-user without deleting code or routes.
 */

export const DEFAULT_FEATURES = Object.freeze({
  groupCircle: false,
  feedback: true,
});

function parseFeatureBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'on') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'off') return false;
  }
  return undefined;
}

const FLAG_ENV_KEYS = Object.freeze({
  groupCircle: ['ENABLE_GROUP_CIRCLE', 'FEATURE_GROUP_CIRCLE', 'VITE_FEATURE_GROUP_CIRCLE'],
  feedback: ['ENABLE_FEEDBACK', 'FEATURE_FEEDBACK', 'VITE_FEATURE_FEEDBACK'],
});

function readEnvFlag(flag) {
  const keys = FLAG_ENV_KEYS[flag];
  if (!keys) return undefined;

  // Browser (Vite) env
  try {
    const envObj = import.meta?.env;
    if (envObj) {
      for (const k of keys) {
        const parsed = parseFeatureBool(envObj[k]);
        if (parsed !== undefined) return parsed;
      }
    }
  } catch {
    // ignore outside Vite
  }

  // Node server env
  try {
    if (typeof process !== 'undefined' && process.env) {
      for (const k of keys) {
        const parsed = parseFeatureBool(process.env[k]);
        if (parsed !== undefined) return parsed;
      }
    }
  } catch {
    // ignore in browser
  }

  return undefined;
}

/**
 * Returns whether a feature flag is enabled.
 * Accepts either `{ envOverrides, userOverrides }` OR a flat overrides object `{ [flag]: boolean }`.
 * Unknown flags safely resolve to false.
 */
export function isFeatureEnabled(flag, options = null) {
  if (typeof flag !== 'string' || !Object.prototype.hasOwnProperty.call(DEFAULT_FEATURES, flag)) {
    return false;
  }

  if (options && typeof options === 'object') {
    const hasScoped = 'userOverrides' in options || 'envOverrides' in options;
    if (hasScoped) {
      const userVal = parseFeatureBool(options.userOverrides?.[flag]);
      if (userVal !== undefined) return userVal;
      const envOverrideVal = parseFeatureBool(options.envOverrides?.[flag]);
      if (envOverrideVal !== undefined) return envOverrideVal;
    } else {
      const directVal = parseFeatureBool(options[flag]);
      if (directVal !== undefined) return directVal;
    }
  }

  const envVal = readEnvFlag(flag);
  if (envVal !== undefined) return envVal;
  return DEFAULT_FEATURES[flag];
}

/**
 * Resolves all known feature flags for a user session.
 */
export function resolveEffectiveFeatures(userOverrides = null, envOverrides = null) {
  return {
    groupCircle: isFeatureEnabled('groupCircle', { envOverrides, userOverrides }),
    feedback: isFeatureEnabled('feedback', { envOverrides, userOverrides }),
  };
}
