import { describe, expect, it } from 'vitest';
import { resolvePoolConfig } from '../../src/db.js';

describe('resolvePoolConfig', () => {
  it('keeps local and CI PostgreSQL connections without forcing SSL', () => {
    const localUrl = 'postgresql://postgres:postgres@localhost:5432/life_os_test';
    expect(resolvePoolConfig(localUrl, 'test', '')).toEqual({ connectionString: localUrl });

    const ipv4Url = 'postgresql://postgres:postgres@127.0.0.1:5433/life_os_test';
    expect(resolvePoolConfig(ipv4Url, 'production', '')).toEqual({ connectionString: ipv4Url });
  });

  it('enables TLS with rejectUnauthorized=false for Render Internal and External URLs', () => {
    const internalUrl = 'postgresql://life_os_user:secret@dpg-d0abc123-a/life_os';
    expect(resolvePoolConfig(internalUrl, 'production', '')).toEqual({
      connectionString: internalUrl,
      ssl: { rejectUnauthorized: false },
    });

    const externalUrl =
      'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os';
    expect(resolvePoolConfig(externalUrl, 'development', '')).toEqual({
      connectionString: externalUrl,
      ssl: { rejectUnauthorized: false },
    });
  });

  it('adds uselibpqcompat=true when ?sslmode=require is present on Render URLs', () => {
    const externalRequire =
      'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os?sslmode=require';
    expect(resolvePoolConfig(externalRequire, 'development', '')).toEqual({
      connectionString:
        'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os?sslmode=require&uselibpqcompat=true',
    });
  });

  it('normalizes ?ssl=true on Render URLs and respects explicit disable or strict verify modes', () => {
    const sslTrue =
      'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os?ssl=true';
    expect(resolvePoolConfig(sslTrue, 'development', '')).toEqual({
      connectionString:
        'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os',
      ssl: { rejectUnauthorized: false },
    });

    const disabled =
      'postgresql://life_os_user:secret@dpg-d0abc123-a.singapore-postgres.render.com/life_os?sslmode=disable';
    expect(resolvePoolConfig(disabled, 'production', '')).toEqual({
      connectionString: disabled,
    });

    const strictVerify = 'postgresql://user:secret@db.example.com:5432/life_os?sslmode=verify-full';
    expect(resolvePoolConfig(strictVerify, 'production', '')).toEqual({
      connectionString: strictVerify,
    });
  });
});
