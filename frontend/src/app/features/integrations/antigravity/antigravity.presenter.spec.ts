import {presentAntigravity, tokens} from './antigravity.presenter';

describe('Antigravity presenter', () => {
  it('shows the task counts and the tokens of the month', () => {
    const content = presentAntigravity('overview', {running: 2, needsInput: 1, toReview: 3, failed: 0, accepted: 4,
      localProjects: 1, cloudSandboxes: 5, tokens30Days: 1_250_000, agent: 'antigravity-preview-09-2026'});

    expect(content.kind).toBe('tiles');
    if (content.kind === 'tiles') {
      expect(content.tiles.map(tile => tile.value)).toEqual(['2', '1', '3', '0', '1', '1.3M']);
      expect(content.tiles[4].detail).toBe('5 cloud sandboxes');
    }
  });

  it('lists connected computers before cloud sandboxes, each with a delete that asks first', () => {
    const content = presentAntigravity('environments', [
      {id: 'env_c', kind: 'CLOUD', name: 'Fix login', status: 'expired', files: 12, sizeBytes: 2048, created: 1764400000, lastAccessed: null},
      {id: 'env_l', kind: 'LOCAL', name: 'HomeLabUI', status: 'active', files: null, sizeBytes: null, created: 1764400000, lastAccessed: 1764410000},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 computer · 1 cloud sandbox');
      expect(content.rows.map(row => row.title)).toEqual(['HomeLabUI', 'Fix login']);
      expect(content.rows.map(row => row.status)).toEqual(['good', 'idle']);
      expect(content.rows[1].meta?.[0]).toBe('12 files');
      expect(content.rows[0].actions?.[0]).toEqual(expect.objectContaining({action: 'deleteEnvironment', params: {id: 'env_l'}, danger: true}));
    }
  });

  it('writes token counts short', () => {
    expect([tokens(0), tokens(950), tokens(48_400), tokens(3_000_000)]).toEqual(['0', '950', '48k', '3.0M']);
  });
});
