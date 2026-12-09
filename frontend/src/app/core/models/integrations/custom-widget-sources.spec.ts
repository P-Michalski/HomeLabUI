import {evaluateExpression, expressionError} from './custom-widget-expr';
import {
  actionScope,
  activeSourceState,
  applyDataSteps,
  fillEndpoint,
  fillPayload,
  parseOptions,
  sourceIdOf,
  splitAnswer,
  widgetSources
} from './custom-widget-sources';
import {WidgetDataSource, WidgetStateRule} from './custom-widget.model';

const answer = {
  mem: {used: 6, total: 8},
  status: 'running',
  vms: [
    {name: 'web', state: 'running', cpu: 12, node: 'pve1', disks: [{id: 'a'}, {id: 'b'}]},
    {name: 'db', state: 'stopped', cpu: 0, node: 'pve2', disks: [{id: 'c'}]},
    {name: 'ci', state: 'running', cpu: 55, node: 'pve1', disks: []}
  ],
  ports: {http: 80, https: 443}
};

describe('evaluateExpression', () => {
  it('does arithmetic on fields with the usual precedence', () => {
    expect(evaluateExpression('mem.used / mem.total * 100', answer)).toBe(75);
    expect(evaluateExpression('round(mem.used / mem.total * 100, 1)', answer)).toBe(75);
    expect(evaluateExpression('2 + 3 * 4', {})).toBe(14);
    expect(evaluateExpression('(2 + 3) * 4', {})).toBe(20);
    expect(evaluateExpression('-mem.used + 1', answer)).toBe(-5);
    expect(evaluateExpression('10 % 4', {})).toBe(2);
  });

  it('compares, joins texts and chooses', () => {
    expect(evaluateExpression('status == "running" ? "up" : "down"', answer)).toBe('up');
    expect(evaluateExpression("status != 'running'", answer)).toBe(false);
    expect(evaluateExpression('mem.used >= 6 && mem.total < 10', answer)).toBe(true);
    expect(evaluateExpression('"CPU " + vms[0].cpu + "%"', answer)).toBe('CPU 12%');
    expect(evaluateExpression('vms.length', answer)).toBe(3);
    expect(evaluateExpression('missing.field', answer)).toBeNull();
  });

  it('has functions for lists, texts and dates', () => {
    expect(evaluateExpression('sum(vms, "cpu")', answer)).toBe(67);
    expect(evaluateExpression('avg(vms, "cpu")', answer)).toBeCloseTo(22.33, 2);
    expect(evaluateExpression('max(1, 9, 3)', {})).toBe(9);
    expect(evaluateExpression('count(vms)', answer)).toBe(3);
    expect(evaluateExpression('upper(status)', answer)).toBe('RUNNING');
    expect(evaluateExpression('if(mem.used > 7, "full", "ok")', answer)).toBe('ok');
    expect(evaluateExpression('coalesce(nothing, "", "x")', answer)).toBe('x');
    expect(evaluateExpression('percent(mem.used, mem.total)', answer)).toBe(75);
    expect(evaluateExpression('contains(status, "RUN")', answer)).toBe(true);
  });

  it('never runs code and explains mistakes', () => {
    expect(() => evaluateExpression('constructor.constructor("x")()', {})).toThrow();
    expect(() => evaluateExpression('alert(1)', {})).toThrow(/Unknown function/);
    expect(expressionError('1 +', {})).toBeTruthy();
    expect(expressionError('(1', {})).toMatch(/\)/);
    expect(expressionError('mem.used * 2', answer)).toBeNull();
    expect(evaluateExpression('1 / 0', {})).toBeNull();
  });
});

describe('applyDataSteps', () => {
  it('picks, filters, sorts and limits a list', () => {
    const result = applyDataSteps(answer, [
      {id: '1', kind: 'pick', path: 'vms'},
      {id: '2', kind: 'filter', condition: {path: 'state', op: 'eq', value: 'running'}},
      {id: '3', kind: 'sort', path: 'cpu', dir: 'desc'},
      {id: '4', kind: 'limit', limit: 1}
    ]) as {name: string}[];
    expect(result.map(v => v.name)).toEqual(['ci']);
  });

  it('keeps every row while a filter is not filled in yet', () => {
    const rows = applyDataSteps(answer, [
      {id: '1', kind: 'pick', path: 'vms'},
      {id: '2', kind: 'filter', condition: {path: '', op: 'eq', value: ''}}
    ]) as unknown[];
    expect(rows.length).toBe((answer as {vms: unknown[]}).vms.length);
  });

  it('adds computed fields to every row, or to the answer', () => {
    const rows = applyDataSteps(answer, [
      {id: '1', kind: 'pick', path: 'vms'},
      {id: '2', kind: 'compute', target: 'label', expression: 'upper(name) + "@" + node'},
      {id: '3', kind: 'compute', target: 'share', expression: 'round(cpu / sum(root.vms, "cpu") * 100)'}
    ]) as {label: string; share: number}[];
    expect(rows[0].label).toBe('WEB@pve1');
    expect(rows[2].share).toBe(82);
    const top = applyDataSteps(answer, [{id: '1', kind: 'compute', target: 'memPct', expression: 'mem.used / mem.total * 100'}]) as {memPct: number};
    expect(top.memPct).toBe(75);
    // A broken expression gives an empty field, not an error.
    const broken = applyDataSteps(answer, [{id: '1', kind: 'compute', target: 'x', expression: '1 +'}]) as {x: unknown};
    expect(broken.x).toBeNull();
  });

  it('turns objects into lists, groups and flattens', () => {
    expect(applyDataSteps(answer, [{id: '1', kind: 'pick', path: 'ports'}, {id: '2', kind: 'entries'}]))
      .toEqual([{key: 'http', value: 80}, {key: 'https', value: 443}]);
    expect(applyDataSteps(answer.vms, [{id: '1', kind: 'group', path: 'node', sumPath: 'cpu'}]))
      .toEqual([
        jasmineLike({key: 'pve1', count: 2, sum: 67}),
        jasmineLike({key: 'pve2', count: 1, sum: 0})
      ]);
    expect((applyDataSteps(answer.vms, [{id: '1', kind: 'flatten', path: 'disks'}]) as unknown[]).length).toBe(3);
  });

  it('leaves data alone when a step does not fit', () => {
    expect(applyDataSteps({a: 1}, [{id: '1', kind: 'sort', path: 'a'}, {id: '2', kind: 'limit', limit: 2}])).toEqual({a: 1});
    expect(applyDataSteps(answer, undefined)).toBe(answer);
  });
});

/** Matches an object that has at least these fields. */
function jasmineLike(fields: Record<string, unknown>) {
  return expect.objectContaining(fields);
}

describe('sources', () => {
  const sources: WidgetDataSource[] = [
    {id: 'main', name: 'Main', endpoint: '/status'},
    {id: 'vms', name: 'VMs', endpoint: '/vms', steps: [{id: 's', kind: 'pick', path: 'items'}]}
  ];

  it('falls back to the old single endpoint', () => {
    expect(widgetSources({dataSource: {endpoint: '/old'}})).toEqual([{id: 'main', name: '', endpoint: '/old', method: 'GET'}]);
    expect(widgetSources({dataSources: sources})).toEqual(sources);
  });

  it('reads the first source for elements without a source or with a removed one', () => {
    expect(sourceIdOf(undefined, sources)).toBe('main');
    expect(sourceIdOf('gone', sources)).toBe('main');
    expect(sourceIdOf('vms', sources)).toBe('vms');
  });

  it('splits the backend envelope and applies each source operations', () => {
    const split = splitAnswer({$multi: 1, sources: {main: {ok: true}, vms: {items: [1, 2]}}, errors: {}}, sources);
    expect(split.data['main']).toEqual({ok: true});
    expect(split.data['vms']).toEqual([1, 2]);
    const partial = splitAnswer({$multi: 1, sources: {main: {ok: true}}, errors: {vms: 'HTTP 500'}}, sources);
    expect(partial.errors).toEqual({vms: 'HTTP 500'});
    expect(splitAnswer({plain: 1}, sources).data).toEqual({main: {plain: 1}});
  });

  it('picks the widget state of each source', () => {
    const states: WidgetStateRule[] = [
      {id: '1', name: 'vms down', sourceId: 'vms', tone: 'bad', when: {path: 'length', op: 'lt', value: '1'}},
      {id: '2', name: 'main bad', tone: 'warn', when: {path: 'ok', op: 'falsy'}}
    ];
    expect(activeSourceState(states, {main: {ok: false}, vms: [1]}, sources)?.id).toBe('2');
    expect(activeSourceState(states, {main: {ok: true}, vms: []}, sources)?.id).toBe('1');
    expect(activeSourceState(states, {main: {ok: true}, vms: [1]}, sources)).toBeNull();
  });
});

describe('action templates', () => {
  const scope = actionScope(answer, answer.vms[0], 42);

  it('fills addresses with encoded row fields', () => {
    expect(fillEndpoint('/vms/{{name}}/start', scope)).toBe('/vms/web/start');
    expect(fillEndpoint('/nodes/{{root.status}}/{{ item.node }}', scope)).toBe('/nodes/running/pve1');
    expect(fillEndpoint('/q/{{name}}', actionScope({}, {name: 'a b/c'}))).toBe('/q/a%20b%2Fc');
  });

  it('keeps the type of a whole placeholder in the body', () => {
    expect(fillPayload({level: '{{value}}', vm: '{{name}}', note: 'cpu {{cpu}}', nested: ['{{node}}'], fixed: true}, scope))
      .toEqual({level: 42, vm: 'web', note: 'cpu 12', nested: ['pve1'], fixed: true});
  });

  it('reads SELECT options', () => {
    expect(parseOptions('low, medium')).toEqual([{label: 'low', value: 'low'}, {label: 'medium', value: 'medium'}]);
    expect(parseOptions('Eco=1, Turbo=3')).toEqual([{label: 'Eco', value: '1'}, {label: 'Turbo', value: '3'}]);
    expect(parseOptions('')).toEqual([]);
  });
});
