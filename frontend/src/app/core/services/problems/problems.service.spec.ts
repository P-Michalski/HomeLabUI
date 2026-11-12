import {stableTitle} from './problems.service';

describe('stableTitle', () => {
  it('keeps a problem the same while only its numbers change', () => {
    expect(stableTitle('Node memory at 89.0%')).toBe(stableTitle('Node memory at 91.2%'));
    expect(stableTitle('VM memory at 90.7%')).not.toBe(stableTitle('Node memory at 90.7%'));
    expect(stableTitle('Missing service')).toBe('Missing service');
  });
});
