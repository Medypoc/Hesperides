import { it } from 'vitest';
import { session } from './session';
it('полчаса игры, зерно 11', () => session(11), 120000);
