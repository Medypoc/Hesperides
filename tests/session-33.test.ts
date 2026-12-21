import { it } from 'vitest';
import { session } from './session';
it('полчаса игры, зерно 33', () => session(33), 120000);
