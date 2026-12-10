import {
  activeWidgetState,
  aggregate,
  applyElementRules,
  formatValue,
  interpolate,
  listFields,
  listItemFields,
  percentOf,
  queryArray,
  resolveItems,
  resolvePath,
  resolveValue,
  sparkPath,
  statusTone,
  testCondition
} from './custom-widget-data';
import {CustomElementConfig, WidgetStateRule} from './custom-widget.model';

const data = {
  status: 'running',
  cpu: 82.5,
  memory: {used: 6, total: 8},
  items: [
    {name: 'a', state: 'running', cpu: 3},
    {name: 'b', state: 'exited', cpu: 0},
    {name: 'c', state: 'running', cpu: 9}
  ],
  disks: {sda: {used: 10}, sdb: {used: 20}}
};

describe('custom widget data', () => {
  describe('resolvePath', () => {
    it('reads dotted, bracketed, JSONPath-style and negative-index paths', () => {
      expect(resolvePath(data, 'memory.used')).toBe(6);
      expect(resolvePath(data, '$.items[1].name')).toBe('b');
      expect(resolvePath(data, 'items.0.name')).toBe('a');
      expect(resolvePath(data, 'items[-1].name')).toBe('c');
      expect(resolvePath(data, 'items.length')).toBe(3);
    });

    it('gives undefined for a path that does not exist', () => {
      expect(resolvePath(data, 'memory.free.x')).toBeUndefined();
      expect(resolvePath(data, 'items.foo')).toBeUndefined();
      expect(resolvePath(null, 'a')).toBeUndefined();
    });
  });

  describe('field explorer', () => {
    it('lists nested fields with their kinds', () => {
      const fields = listFields(data);
      const byPath = new Map(fields.map(f => [f.path, f.kind]));
      expect(byPath.get('status')).toBe('string');
      expect(byPath.get('memory.total')).toBe('number');
      expect(byPath.get('items')).toBe('array');
    });

    it('lists the fields of the elements of a list', () => {
      const paths = listItemFields(data, 'items').map(f => f.path);
      expect(paths).toEqual(expect.arrayContaining(['name', 'state', 'cpu']));
    });
  });

  describe('conditions', () => {
    it.each([
      [{op: 'eq', value: 'RUNNING'}, 'running', true],
      [{op: 'neq', value: 'running'}, 'running', false],
      [{op: 'in', value: 'up, running'}, 'running', true],
      [{op: 'gt', value: '80'}, 82.5, true],
      [{op: 'lte', value: '80'}, '82.5', false],
      [{op: 'between', value: '10', value2: '90'}, 50, true],
      [{op: 'contains', value: 'net'}, 'ethernet', true],
      [{op: 'not_contains', value: 'x'}, 'abc', true],
      [{op: 'starts_with', value: 'v1'}, 'v1.2', true],
      [{op: 'matches', value: '^v\\d+'}, 'v12', true],
      [{op: 'matches', value: '('}, 'v12', false],
      [{op: 'empty'}, [], true],
      [{op: 'not_empty'}, 'x', true],
      [{op: 'truthy'}, 'online', true],
      [{op: 'falsy'}, 0, true],
      [{op: 'gt', value: 'abc'}, 5, false]
    ] as const)('%o on %o is %s', (condition, value, expected) => {
      expect(testCondition(value, condition as never)).toBe(expected);
    });

    it('compares booleans with yes/no words', () => {
      expect(testCondition(true, {op: 'eq', value: 'true'})).toBe(true);
      expect(testCondition(false, {op: 'eq', value: 'yes'})).toBe(false);
    });
  });

  describe('lists', () => {
    it('filters, sorts and limits', () => {
      const items = queryArray(data.items, {filter: {path: 'state', op: 'eq', value: 'running'}, sortBy: 'cpu', sortDir: 'desc', limit: 1});
      expect(items).toEqual([{name: 'c', state: 'running', cpu: 9}]);
    });

    it('aggregates a list into one value', () => {
      expect(aggregate(data.items, {aggregate: 'count'})).toBe(3);
      expect(aggregate(data.items, {aggregate: 'sum', aggregatePath: 'cpu'})).toBe(12);
      expect(aggregate(data.items, {aggregate: 'avg', aggregatePath: 'cpu'})).toBe(4);
      expect(aggregate(data.items, {aggregate: 'max', aggregatePath: 'cpu'})).toBe(9);
      expect(aggregate(data.items, {aggregate: 'join', aggregatePath: 'name'})).toBe('a, b, c');
      expect(aggregate([], {aggregate: 'sum'})).toBeNull();
    });

    it('counts the items that match a filter as one value', () => {
      expect(resolveValue(data, 'items', {filter: {path: 'state', op: 'eq', value: 'running'}, aggregate: 'count'})).toBe(2);
    });

    it('shows an object of objects as a list of its entries', () => {
      expect(resolveItems(data, 'disks')).toEqual([{key: 'sda', used: 10}, {key: 'sdb', used: 20}]);
    });
  });

  describe('formatValue', () => {
    it('formats numbers, percentages, sizes and durations', () => {
      expect(formatValue(3.14159, {format: 'number', decimals: 2, locale: 'en'})).toBe('3.14');
      expect(formatValue(42.25, {format: 'percent', decimals: 1, locale: 'en'})).toBe('42.3%');
      expect(formatValue(1536, {format: 'bytes', decimals: 1, locale: 'en'})).toBe('1.5 KB');
      expect(formatValue(90061, {format: 'duration'})).toMatch(/^1d/);
      expect(formatValue(0.5, {format: 'percent', scale: 100, decimals: 0, locale: 'en'})).toBe('50%');
    });

    it('adds a prefix and a unit, and shows a fallback for missing values', () => {
      expect(formatValue(12, {format: 'number', unit: 'ms', prefix: '~', decimals: 0, locale: 'en'})).toBe('~12 ms');
      expect(formatValue(undefined)).toBe('—');
      expect(formatValue(null, {fallback: 'n/a'})).toBe('n/a');
    });

    it('formats yes/no and letter case', () => {
      expect(formatValue('online', {format: 'boolean', yes: 'Yes', no: 'No'})).toBe('Yes');
      expect(formatValue('abc', {format: 'uppercase'})).toBe('ABC');
    });
  });

  it('fills placeholders with formatted values', () => {
    expect(interpolate('{{status}} at {{cpu|percent:0}}', data, 'en')).toBe('running at 83%');
    expect(interpolate('{{ missing }}', data)).toBe('—');
    expect(interpolate('plain', data)).toBe('plain');
  });

  it('works out a share of a range, with the maximum from a field', () => {
    expect(percentOf(6, data, {maxPath: 'memory.total'})).toBe(75);
    expect(percentOf(150, data, {})).toBe(100);
    expect(percentOf(5, data, {min: 0, max: 10})).toBe(50);
  });

  it('draws a path through the points', () => {
    expect(sparkPath([])).toBe('');
    expect(sparkPath([1, 2, 3])).toMatch(/^M0\.00 /);
    expect(sparkPath([1, 2], true)).toMatch(/ Z$/);
  });

  it('tells good, warning and bad status values apart', () => {
    expect(statusTone('Running')).toBe('ok');
    expect(statusTone('degraded')).toBe('warn');
    expect(statusTone('exited')).toBe('bad');
    expect(statusTone(undefined)).toBe('unknown');
    expect(statusTone('green', 'green, blue')).toBe('ok');
    expect(statusTone('running', 'green')).toBe('bad');
  });

  describe('states', () => {
    const element = (): CustomElementConfig => ({
      id: 'e', type: 'METRIC', position: {x: 0, y: 0, w: 1, h: 1},
      props: {label: 'CPU', bindPath: 'cpu'},
      style: {textColor: '#000'},
      rules: [
        {id: 'hot', name: 'Hot', when: {op: 'gt', value: '80'}, style: {textColor: '#f00'}, label: 'CPU hot'},
        {id: 'down', name: 'Down', when: {path: 'status', op: 'eq', value: 'down'}, hide: true}
      ]
    });

    it('applies the rules that hold, on the element value or on their own path', () => {
      const applied = applyElementRules(element(), data);
      expect(applied.matched).toEqual(['hot']);
      expect(applied.element.style.textColor).toBe('#f00');
      expect(applied.element.props.label).toBe('CPU hot');
      expect(applied.hidden).toBe(false);
      expect(applyElementRules(element(), {...data, status: 'down'}).hidden).toBe(true);
    });

    it('applies no rule while there is no data', () => {
      expect(applyElementRules(element(), undefined).matched).toEqual([]);
    });

    it('picks the first widget state that holds', () => {
      const states: WidgetStateRule[] = [
        {id: 'a', name: 'Down', when: {path: 'status', op: 'eq', value: 'down'}, tone: 'bad'},
        {id: 'b', name: 'Hot', when: {path: 'cpu', op: 'gt', value: '80'}, tone: 'warn'},
        {id: 'c', name: 'Busy', when: {path: 'cpu', op: 'gt', value: '50'}, tone: 'info'}
      ];
      expect(activeWidgetState(states, data)?.id).toBe('b');
      expect(activeWidgetState(states, {...data, cpu: 10})).toBeNull();
    });
  });
});
