import { describe, expect, it, vi } from 'vitest';

vi.mock('@capacitor/app', () => ({ App: {} }));
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {} }));
vi.mock('@capgo/capacitor-share-target', () => ({ CapacitorShareTarget: {} }));

const { routeOf } = await import('./NativeBridge');
const { newerVersion } = await import('./update');

describe('APK links and updates', () => {
  it('maps launcher shortcut links to routes', () => {
    expect(routeOf('poppy://open/journal?log=1')).toBe('/journal?log=1');
    expect(routeOf('poppy://open/tasks/new')).toBe('/tasks/new');
    expect(routeOf('poppy://open')).toBe('/');
    expect(routeOf('https://evil.example/x')).toBeNull();
    expect(routeOf('poppy://other/x')).toBeNull();
  });

  it('compares versions numerically', () => {
    expect(newerVersion('0.2.0', '0.1.9')).toBe(true);
    expect(newerVersion('0.10.0', '0.9.0')).toBe(true);
    expect(newerVersion('0.1.0', '0.1.0')).toBe(false);
    expect(newerVersion('0.1.0', '1.0.0')).toBe(false);
  });
});
