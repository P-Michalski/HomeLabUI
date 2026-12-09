import {DesignHistory, elementForField, guessFormat, labelFromPath} from './studio-helpers';
import {studioDemoData} from './studio-demo-data';
import {listFields} from '../../../../core/models/integrations/custom-widget-data';
import {WIDGET_BUNDLES, WIDGET_PRESETS} from '../../../../core/models/integrations/custom-widget.model';

describe('Widget Studio helpers', () => {
  const demo = studioDemoData(Date.UTC(2026, 0, 1));
  const field = (path: string) => listFields(demo).find(f => f.path === path)!;

  it('makes a readable label from a path', () => {
    expect(labelFromPath('memory.used_bytes')).toBe('Used bytes');
    expect(labelFromPath('items[0].lastSeen')).toBe('Last seen');
  });

  it('guesses a format from the name and the value', () => {
    expect(guessFormat('cpu_usage', 42)).toBe('percent');
    expect(guessFormat('free_bytes', 5_000_000)).toBe('bytes');
    expect(guessFormat('uptime', 3600)).toBe('duration');
    expect(guessFormat('last_backup', '2026-01-01T10:00:00Z')).toBe('relative');
    expect(guessFormat('hostname', 'nas')).toBe('auto');
  });

  it('picks a fitting element for a field', () => {
    expect(elementForField(field('services'), demo)).toMatchObject({
      type: 'LIST', props: {bindPath: 'services', itemLabelPath: 'name', itemStatusPath: 'status', itemValuePath: 'latency'}
    });
    expect(elementForField(field('traffic'), demo).type).toBe('CHART');
    expect(elementForField(field('running'), demo).type).toBe('STATUS_DOT');
    expect(elementForField(field('cpu_usage'), demo).type).toBe('GAUGE');
    expect(elementForField(field('num_dns_queries'), demo).type).toBe('METRIC');
    expect(elementForField(field('hostname'), demo).type).toBe('KEY_VALUE');
  });

  it('binds every ready-made block and pack to a field of the example data', () => {
    const paths = new Set(listFields(demo).map(f => f.path));
    const bound = [
      ...WIDGET_PRESETS.map(p => p.defaultProps.bindPath),
      ...WIDGET_BUNDLES.flatMap(b => b.items.map(i => i.props.bindPath))
    ].filter((p): p is string => !!p && !p.includes('.length'));
    const missing = bound.filter(p => !paths.has(p.replace(/^\$\.?/, '')));
    expect(missing).toEqual([]);
  });

  describe('DesignHistory', () => {
    it('undoes and redoes steps', () => {
      const history = new DesignHistory(10, 0);
      history.reset('a');
      history.record('b', 1000);
      history.record('c', 2000);
      expect(history.undo()).toBe('b');
      expect(history.undo()).toBe('a');
      expect(history.canUndo).toBe(false);
      expect(history.redo()).toBe('b');
      history.record('d', 3000);
      expect(history.canRedo).toBe(false);
    });

    it('groups quick changes into one step', () => {
      const history = new DesignHistory(10, 600);
      history.reset('a');
      history.record('ab', 1000);
      history.record('abc', 1200);
      history.record('abcd', 1400);
      expect(history.undo()).toBe('a');
      expect(history.canUndo).toBe(false);
    });

    it('ignores records that change nothing', () => {
      const history = new DesignHistory();
      history.reset('a');
      expect(history.record('a')).toBe(false);
      expect(history.canUndo).toBe(false);
    });
  });
});
