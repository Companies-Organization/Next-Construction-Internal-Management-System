import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rate-limit';

describe('RateLimiter', () => {
  it('allows up to the limit, then blocks until the window resets', () => {
    let now = 0;
    const rl = new RateLimiter(3, 1000, () => now);
    expect(rl.hit('ip').allowed).toBe(true);
    expect(rl.hit('ip').allowed).toBe(true);
    expect(rl.hit('ip').allowed).toBe(true);
    const blocked = rl.hit('ip');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(1000);
    now = 1000;
    expect(rl.hit('ip').allowed).toBe(true);
  });

  it('tracks keys separately and can be reset', () => {
    const rl = new RateLimiter(1, 1000, () => 0);
    expect(rl.hit('a').allowed).toBe(true);
    expect(rl.hit('b').allowed).toBe(true);
    expect(rl.hit('a').allowed).toBe(false);
    rl.reset('a');
    expect(rl.hit('a').allowed).toBe(true);
  });
});
