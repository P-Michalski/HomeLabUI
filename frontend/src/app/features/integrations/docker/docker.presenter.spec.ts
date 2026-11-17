import {containerState, presentDocker} from './docker.presenter';

describe('Docker presenter', () => {
  it('tells a clean stop from a failure', () => {
    expect(containerState({state: 'exited', status: 'Exited (0) 3 days ago'})).toEqual({label: 'Stopped', status: 'idle'});
    expect(containerState({state: 'exited', status: 'Exited (137) 2 minutes ago'})).toEqual({label: 'Failed (exit 137)', status: 'bad'});
    expect(containerState({state: 'running', health: 'unhealthy'}).status).toBe('bad');
    expect(containerState({state: 'running', health: 'starting'}).status).toBe('warning');
  });

  it('offers restart and stop for running containers and start for the others', () => {
    const content = presentDocker('containers', [
      {id: 'a'.repeat(64), name: 'web', image: 'nginx', state: 'running', status: 'Up 3 hours', health: null, project: 'stack', ports: [8080]},
      {id: 'b'.repeat(64), name: 'job', image: 'busybox', state: 'exited', status: 'Exited (0) 1 hour ago', health: null, project: null, ports: []},
    ]);

    expect(content.kind).toBe('rows');
    if (content.kind === 'rows') {
      expect(content.summary).toBe('1 of 2 running');
      expect(content.rows[0].subtitle).toBe('nginx :8080');
      expect(content.rows[0].actions?.map(action => action.action)).toEqual(['restart', 'stop']);
      expect(content.rows[1].actions?.map(action => action.action)).toEqual(['start']);
    }
  });
});
