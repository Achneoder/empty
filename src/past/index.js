// Von save-past.js geschrieben, nicht von Hand ändern.
import { unpack } from './pack.js';
import day4 from './day4.js';
import day8 from './day8.js';

export const saved = [day4, day8].map(unpack);
