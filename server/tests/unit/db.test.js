import { describe, expect, it } from 'vitest';
import { resolvePoolConfig } from '../../src/db.js';

describe('resolvePoolConfig', () => {
  it('keeps local and CI PostgreSQL connections without forcing SSL', () => {
    const localUrl = 'postgresql://postgres:postgres@localhost:5432/life_os_test';
    expect(resolvePoolConfig(localUrl, 'test', '')).toEqual({ connectionString: localUrl });

    const ipv4Url = 'postgresql://postgres:postgres@127.0.0.1:5433/life_os_test';
    expect(resolvePoolConfig(ipv4Url, 'production', '')).toEqual({ connectionString: ipv4Url });

    const socketPath = '/var/run/postgresql';
    expect(resolvePoolConfig(socketPath, 'production', '')).toEqual({
      connectionString: socketPath,
    });
  });

  it('enforces verified TLS on Neon (*.neon.tech) without disabling rejectUnauthorized or adding uselibpqcompat', () => {
    const neonPooledNoQuery =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345-pooler.ap-southeast-1.aws.neon.tech/neondb';
    const pooledCfg = resolvePoolConfig(neonPooledNoQuery, 'production', '');
    expect(pooledCfg).toEqual({
      connectionString: `${neonPooledNoQuery}?sslmode=verify-full`,
    });
    expect(pooledCfg.ssl).toBeUndefined();
    expect(pooledCfg.connectionString).not.toContain('uselibpqcompat');

    const neonPrefer =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=prefer';
    const preferCfg = resolvePoolConfig(neonPrefer, 'development', '');
    expect(preferCfg).toEqual({
      connectionString:
        'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full',
    });
    expect(preferCfg.ssl).toBeUndefined();

    const neonSslTrue =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?ssl=true';
    const sslTrueCfg = resolvePoolConfig(neonSslTrue, 'production', '');
    expect(sslTrueCfg).toEqual({
      connectionString:
        'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full',
    });
    expect(sslTrueCfg.ssl).toBeUndefined();
  });

  it('preserves ?sslmode=require on Neon URLs without uselibpqcompat=true or rejectUnauthorized=false', () => {
    const neonRequire =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require';
    const cfg = resolvePoolConfig(neonRequire, 'production', '');
    expect(cfg).toEqual({ connectionString: neonRequire });
    expect(cfg.ssl).toBeUndefined();
    expect(cfg.connectionString).not.toContain('uselibpqcompat');
  });

  it('strips weakening flags if supplied on Neon URLs and respects explicit disable or strict verify modes', () => {
    const neonWeak =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&uselibpqcompat=true';
    const hardenedCfg = resolvePoolConfig(neonWeak, 'production', '');
    expect(hardenedCfg).toEqual({
      connectionString:
        'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
    });
    expect(hardenedCfg.ssl).toBeUndefined();

    const disabled =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb?sslmode=disable';
    expect(resolvePoolConfig(disabled, 'production', '')).toEqual({
      connectionString: disabled,
    });

    const envDisabled =
      'postgresql://neondb_owner:secret@ep-cool-sky-12345.ap-southeast-1.aws.neon.tech/neondb';
    expect(resolvePoolConfig(envDisabled, 'test', 'disable')).toEqual({
      connectionString: envDisabled,
    });

    const strictVerify = 'postgresql://user:secret@db.example.com:5432/life_os?sslmode=verify-full';
    expect(resolvePoolConfig(strictVerify, 'production', '')).toEqual({
      connectionString: strictVerify,
    });
  });
});
