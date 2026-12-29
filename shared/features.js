/**
 * Central Feature Flag definitions shared by client and server.
 * Features can be toggled safely via overrides or environment variables
 * without deleting existing code or routes.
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

function readEnvFlag(flag) {
  const envName =
    flag === 'groupCircle'
      ? 'FEATURE_GROUP_CIRCLE'
      : flag === 'feedback'
        ? 'FEATURE_FEEDBACK'
        : null;
  if (!envName) return undefined;

  // Browser (Vite) env
  try {
    const viteVal = import.meta?.env?.[`VITE_${envName}`];
    const parsed = parseFeatureBool(viteVal);
    if (parsed !== undefined) return parsed;
  } catch {
    // ignore outside Vite
  }

  // Node server env
  try {
    if (typeof process !== 'undefined' && process.env) {
      const nodeVal = parseFeatureBool(process.env[envName] ?? process.env[`VITE_${envName}`]);
      if (nodeVal !== undefined) return nodeVal;
    }
  } catch {
    // ignore in browser
  }

  return undefined;
}

/**
 * Returns whether a feature flag is enabled.
 * Precedence: explicit overrides -> environment variable -> DEFAULT_FEATURES.
 * Unknown flags safely resolve to false.
 */
export function isFeatureEnabled(flag, overrides = null) {
  if (typeof flag !== 'string' || !Object.prototype.hasOwnProperty.call(DEFAULT_FEATURES, flag)) {
    return false;
  }
  if (overrides && typeof overrides === 'object') {
    const overrideVal = parseFeatureBool(overrides[flag]);
    if (overrideVal !== undefined) return overrideVal;
  }
  const envVal = readEnvFlag(flag);
  if (envVal !== undefined) return envVal;
  return DEFAULT_FEATURES[flag];
}
