import { describe, expect, it } from 'vitest';
import { fillTemplate } from '../../src/engine/text';
import { makeDynasty, makeState } from '../helpers';

describe('fillTemplate', () => {
  it('replaces tokens', () => {
    const s = makeState({ regnalName: '李某', eraName: '開元', year: 713, reignYear: 2, age: 28 });
    const d = makeDynasty();
    expect(fillTemplate('{dynasty}の{name}', s, d)).toBe('唐の李某');
    expect(fillTemplate('{era}{reign}年/{year}/{age}/{name}{name}', s, d)).toBe('開元2年/713/28/李某李某');
    expect(fillTemplate('{era}', makeState(), d)).toBe('');
  });
});
