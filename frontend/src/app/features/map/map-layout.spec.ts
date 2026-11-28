import {ancestorsOf, buildTrees, defaultFolded, findNodes, layoutTrees, MapGraph, MapKind, MapNode, MapStatus, needsAttention} from './map-layout';

function node(id: string, kind: MapKind, parent: string | null, status: MapStatus = 'OK', extra: Partial<MapNode> = {}): MapNode {
  return {id, kind, label: id, status, parent, integrations: [], ips: [], facts: {}, problems: [], url: null, ...extra};
}

function graph(...nodes: MapNode[]): MapGraph {
  return {generatedAt: '2026-11-14T00:00:00Z', nodes, links: [], sources: []};
}

describe('homelab map layout', () => {
  const lab = graph(
    node('svc', 'SERVICE', 'ctr-b'),
    node('cluster', 'CLUSTER', null),
    node('olgierd', 'SERVER', 'cluster', 'OK', {ips: ['192.168.1.197']}),
    node('tools', 'LXC', 'olgierd'),
    node('ctr-b', 'CONTAINER', 'tools', 'ERROR', {facts: {image: 'louislam/uptime-kuma'}}),
    node('ctr-a', 'CONTAINER', 'tools'),
    node('desktop', 'DEVICE', null, 'OFF'),
    node('lost', 'SERVICE', 'missing-parent'),
  );

  it('builds trees with the worst state of each branch', () => {
    const trees = buildTrees(lab);

    expect(trees.map(tree => tree.node.id)).toEqual(['cluster', 'desktop', 'lost']);
    const cluster = trees[0];
    expect(cluster.worst).toBe('ERROR');
    expect(cluster.size).toBe(5);
    const tools = cluster.children[0].children[0];
    expect(tools.children.map(child => child.node.id)).toEqual(['ctr-a', 'ctr-b']);
    expect(tools.children[1].children[0].depth).toBe(4);
  });

  it('centres a parent on its children and folds branches', () => {
    const trees = buildTrees(lab);
    const open = layoutTrees(trees, new Set());
    const at = (id: string) => open.nodes.find(placed => placed.tree.node.id === id)!;
    expect(at('tools').y).toBe((at('ctr-a').y + at('ctr-b').y) / 2);
    expect(at('ctr-b').x).toBeGreaterThan(at('tools').x);
    expect(open.edges.filter(edge => edge.kind === 'runs-on').length).toBe(5);

    const folded = layoutTrees(trees, new Set(['tools']));
    const tools = folded.nodes.find(placed => placed.tree.node.id === 'tools')!;
    expect(tools.folded).toBe(true);
    expect(tools.hidden).toBe(3);
    expect(folded.nodes.some(placed => placed.tree.node.id === 'ctr-a')).toBe(false);
  });

  it('grows downwards when the tree is turned on its side', () => {
    const trees = buildTrees(lab);
    const across = layoutTrees(trees, new Set());
    const down = layoutTrees(trees, new Set(), () => true, [], 'vertical');
    const at = (id: string) => down.nodes.find(placed => placed.tree.node.id === id)!;

    // Each level is one row lower; the parent sits in the middle above its children.
    expect(at('ctr-b').y).toBeGreaterThan(at('tools').y);
    expect(at('tools').x).toBe((at('ctr-a').x + at('ctr-b').x) / 2);
    expect(new Set(down.nodes.filter(placed => placed.tree.depth === 3).map(placed => placed.y)).size).toBe(1);
    // Every card fits inside the drawing, which is one row per level deep.
    for (const placed of down.nodes) {
      expect(placed.x + 216).toBeLessThanOrEqual(down.width);
      expect(placed.y + 48).toBeLessThanOrEqual(down.height);
    }
    expect(down.height).toBe(16 * 2 + 4 * (48 + 56) + 48);
    expect(down.width).toBeLessThan(across.width * 3);
    expect(down.edges.find(edge => edge.id === 'tools>ctr-b')!.path).toMatch(/^M [\d.]+ [\d.]+ C/);
  });

  it('keeps only the branches that need attention when asked', () => {
    const trees = buildTrees(lab);
    const layout = layoutTrees(trees, new Set(), tree => needsAttention(tree.worst));

    // The healthy service inside the failing container is left out too.
    expect(layout.nodes.map(placed => placed.tree.node.id).sort()).toEqual(['cluster', 'ctr-b', 'olgierd', 'tools']);
  });

  it('folds big healthy groups by default but never one with a problem', () => {
    const many = Array.from({length: 8}, (_, i) => node(`c${i}`, 'CONTAINER', 'host'));
    const trees = buildTrees(graph(node('host', 'LXC', null), ...many, node('sick', 'LXC', null),
      ...many.map(item => ({...item, id: `s${item.id}`, parent: 'sick', status: (item.id === 'c0' ? 'ERROR' : 'OK') as MapStatus}))));

    expect([...defaultFolded(trees)]).toEqual(['host']);
  });

  it('finds nodes by name, address or image and unfolds the way to them', () => {
    const trees = buildTrees(lab);

    expect([...findNodes(trees, '192.168.1.197')]).toEqual(['olgierd']);
    expect([...findNodes(trees, 'uptime KUMA')]).toEqual(['ctr-b']);
    expect(findNodes(trees, '  ').size).toBe(0);
    expect([...ancestorsOf(lab, ['svc'])].sort()).toEqual(['cluster', 'ctr-b', 'olgierd', 'tools']);
  });

  it('draws network links only between visible nodes', () => {
    const withLinks = {...lab, links: [{from: 'desktop', to: 'olgierd', kind: 'network'}, {from: 'desktop', to: 'ctr-a', kind: 'network'}]};
    const layout = layoutTrees(buildTrees(withLinks), new Set(['tools']), () => true, withLinks.links);

    expect(layout.edges.filter(edge => edge.kind === 'network').map(edge => edge.id)).toEqual(['desktop~olgierd']);
  });
});
