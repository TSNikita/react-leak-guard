import { afterEach, describe, expect, it, vi } from 'vitest';
import { LeakGuardEngine } from '../engine';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('diagnostic mode', () => {
  it.each([
    ['development', 'development'],
    ['test', 'development'],
    ['production', 'production'],
    ['staging', 'production'],
  ])('uses %s environment as %s', async (env, expected) => {
    vi.stubEnv('NODE_ENV', env);
    vi.resetModules();
    const { globalEngine } = await import('../engine');
    expect(globalEngine.mode).toBe(expected);
  });
  it('changes report detail without losing recorded events', () => {
    const engine = new LeakGuardEngine('production');
    const component = {};
    engine.register(component);
    const setter = engine.createSafeSetter(component, vi.fn(), 'Example');
    engine.unregister(component);
    setter(1);
    expect(engine.getReport().totalLeaks).toBe(1);
    expect(engine.getReport().leaks).toEqual([]);
    engine.setMode('development');
    expect(engine.getReport().totalLeaks).toBe(1);
    expect(engine.getReport().leaks).toHaveLength(1);
    engine.setMode('production');
    expect(engine.getReport().leaks).toEqual([]);
  });
  it('rejects an invalid mode', () => {
    const engine = new LeakGuardEngine();
    expect(() => engine.setMode('invalid' as never)).toThrow(TypeError);
    expect(engine.mode).toBe('production');
  });
});
