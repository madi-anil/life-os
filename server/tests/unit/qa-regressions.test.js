import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { amountSchema, monthlyLimitSchema } from '@life-os/shared';
import { resolvePoolConfig } from '../../src/db.js';
import { parseCommand } from '../../src/services/commandParser.js';
import { parseEnvValue, readRootTurnstileSiteKey } from '../../../client/vite.config.js';

describe('QA regression unit checks', () => {
  it('keeps relaxed TLS strictly scoped to Render Postgres hosts', () => {
    const otherCloud = 'postgresql://u:p@db.othercloud.com:5432/app?sslmode=require';
    expect(resolvePoolConfig(otherCloud, 'production', '')).toEqual({
      connectionString: otherCloud,
    });

    const dockerInternal = 'postgresql://u:p@postgres:5432/app';
    expect(resolvePoolConfig(dockerInternal, 'production', '')).toEqual({
      connectionString: dockerInternal,
    });
  });

  it('parses command bar move/add titles containing "to" or "at"', () => {
    expect(parseCommand('move go to gym to 6pm')).toEqual({
      type: 'move',
      query: 'go to gym',
      time: '18:00',
    });
    expect(parseCommand('add lunch at cafe at 2 PM')).toEqual({
      type: 'add',
      title: 'lunch at cafe',
      time: '14:00',
    });
  });

  it('rejects scientific notation and non-decimal money inputs cleanly', () => {
    for (const bad of ['1e-7', '0x10', '1e2', 1e-7, '-0.01', '12.345', '0']) {
      expect(amountSchema.safeParse(bad).success).toBe(false);
    }
    for (const badBudget of ['1e-7', '0x10', '1e2', 1e-7, '-1', '9.999']) {
      expect(monthlyLimitSchema.safeParse(badBudget).success).toBe(false);
    }
    expect(amountSchema.parse('25.50')).toBe(25.5);
    expect(monthlyLimitSchema.parse('0')).toBe(0);
  });

  it('parses quoted env values with inline comments and prefers the last definition', () => {
    expect(parseEnvValue('"0x4AAAAAA_REAL" # inline comment')).toBe('0x4AAAAAA_REAL');
    expect(parseEnvValue("'0x4AAAAAA_SINGLE' # comment")).toBe('0x4AAAAAA_SINGLE');
    expect(parseEnvValue('1x000000AA # unquoted')).toBe('1x000000AA');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'life-os-env-'));
    const envPath = path.join(tmpDir, '.env');
    try {
      fs.writeFileSync(
        envPath,
        [
          'NODE_ENV=development',
          'VITE_TURNSTILE_SITE_KEY="first_val" # first comment',
          "VITE_TURNSTILE_SITE_KEY='second_val' # last wins",
        ].join('\n'),
      );
      expect(readRootTurnstileSiteKey(envPath, {})).toBe('second_val');
      expect(readRootTurnstileSiteKey(envPath, { VITE_TURNSTILE_SITE_KEY: 'from_env' })).toBe(
        'from_env',
      );
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
