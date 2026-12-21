import { it } from 'vitest';
import { session } from './session';
it('полчаса игры, зерно 44', () => session(44), 120000);
