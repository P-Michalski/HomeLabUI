import {describeFacts, safeServiceUrl} from './map-facts';
import {MapNode} from './map-layout';

function node(facts: MapNode['facts']): MapNode {
  return {id: 'x', kind: 'LXC', label: 'x', status: 'OK', parent: null, integrations: [], ips: [], facts, problems: [], url: null};
}

describe('homelab map details', () => {
  it('shows known facts in a fixed order, in readable units', () => {
    const facts = describeFacts(node({uptime: 90_000, cpu: 0.016, cpus: 2, memoryUsed: 876_609_536, memoryTotal: 2_684_354_560,
      wakeable: true, network: 'wired', somethingNew: 'ignored'}));

    expect(facts.map(fact => fact.key)).toEqual(['APP.MAP.FACT.CPU', 'APP.MAP.FACT.MEMORY', 'APP.MAP.FACT.UPTIME',
      'APP.MAP.FACT.NETWORK', 'APP.MAP.FACT.WAKEABLE']);
    expect(facts[0].value).toBe('1.6% · 2 CPU');
    expect(facts[1].value).toBe('836 MiB / 2.5 GiB');
    expect(facts[2].value).toBe('1d 1h');
    expect(facts[3]).toEqual({key: 'APP.MAP.FACT.NETWORK', value: 'APP.MAP.WIRED', translate: true});
  });

  it('links only to web addresses', () => {
    expect(safeServiceUrl('https://192.168.1.143:8007')).toBe('https://192.168.1.143:8007/');
    expect(safeServiceUrl('javascript:alert(1)')).toBeNull();
    expect(safeServiceUrl('not a url')).toBeNull();
    expect(safeServiceUrl(null)).toBeNull();
  });
});
