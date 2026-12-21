import { it } from 'vitest';
import { session } from './session';
it('полчаса игры, зерно 22', () => session(22), 120000);
