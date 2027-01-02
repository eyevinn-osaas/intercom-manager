// Keep the module-level side effects in server.ts (DB manager construction,
// heavy imports, startup warnings) from doing anything real when the module is
// imported here. mockWarn is a stable reference so warning emission can be
// asserted (the `mock` prefix lets it be referenced inside the hoisted factory).
const mockWarn = jest.fn();
jest.mock('./log', () => ({
  Log: () => ({
    info: jest.fn(),
    error: jest.fn(),
    debug: jest.fn(),
    warn: mockWarn
  })
}));
jest.mock('./db/mongodb');
jest.mock('./db/couchdb');
jest.mock('./api', () => ({
  __esModule: true,
  default: jest.fn()
}));

import { resolveReAuthKey, warnIfReauthUnprotected } from './server';

// AC1 root cause: REAUTH_AUTH_KEY must NOT inherit WHIP_AUTH_KEY. Before the fix
// resolveReAuthKey would have returned the WHIP key here, gating /api/v1/reauth
// on a key the web app never sends (OI-17 / #480).
describe('resolveReAuthKey (#480 WHIP/reauth decoupling)', () => {
  it('returns undefined when only WHIP_AUTH_KEY is set (no WHIP fallback)', () => {
    const key = resolveReAuthKey({
      WHIP_AUTH_KEY: 'whip-secret'
    } as NodeJS.ProcessEnv);
    expect(key).toBeUndefined();
  });

  it('returns REAUTH_AUTH_KEY when it is set explicitly', () => {
    const key = resolveReAuthKey({
      REAUTH_AUTH_KEY: 'reauth-secret',
      WHIP_AUTH_KEY: 'whip-secret'
    } as NodeJS.ProcessEnv);
    expect(key).toBe('reauth-secret');
  });

  it('returns undefined when neither key is set', () => {
    expect(resolveReAuthKey({} as NodeJS.ProcessEnv)).toBeUndefined();
  });
});

// AC4: when OSC_ACCESS_TOKEN is set and no usable REAUTH_AUTH_KEY, warn at
// startup — including when WHIP_AUTH_KEY is set (previously nothing was logged
// in that case). The warning must not present WHIP_AUTH_KEY as protection.
describe('warnIfReauthUnprotected (#480 startup warning)', () => {
  beforeEach(() => {
    mockWarn.mockClear();
  });

  it('warns when OSC_ACCESS_TOKEN is set and no reauth key, even if WHIP_AUTH_KEY is set', () => {
    warnIfReauthUnprotected(undefined, {
      OSC_ACCESS_TOKEN: 'a-token',
      WHIP_AUTH_KEY: 'whip-secret'
    } as NodeJS.ProcessEnv);

    expect(mockWarn).toHaveBeenCalledTimes(1);
    const message = String(mockWarn.mock.calls[0][0]);
    expect(message).toContain('/api/v1/reauth');
    expect(message).toContain('REAUTH_AUTH_KEY');
    // The warning must NOT name WHIP_AUTH_KEY as protection for reauth.
    expect(message).not.toContain('WHIP_AUTH_KEY');
  });

  it('warns when OSC_ACCESS_TOKEN is set and REAUTH_AUTH_KEY is whitespace only', () => {
    warnIfReauthUnprotected('   ', {
      OSC_ACCESS_TOKEN: 'a-token'
    } as NodeJS.ProcessEnv);

    expect(mockWarn).toHaveBeenCalledTimes(1);
    const message = String(mockWarn.mock.calls[0][0]);
    expect(message).toContain('empty or whitespace only');
    expect(message).not.toContain('WHIP_AUTH_KEY');
  });

  it('does not warn when REAUTH_AUTH_KEY is set', () => {
    warnIfReauthUnprotected('reauth-secret', {
      OSC_ACCESS_TOKEN: 'a-token'
    } as NodeJS.ProcessEnv);
    expect(mockWarn).not.toHaveBeenCalled();
  });

  it('does not warn when OSC_ACCESS_TOKEN is not set', () => {
    warnIfReauthUnprotected(undefined, {
      WHIP_AUTH_KEY: 'whip-secret'
    } as NodeJS.ProcessEnv);
    expect(mockWarn).not.toHaveBeenCalled();
  });
});
