/** The homelab map from GET /api/map, and the tree layout the page draws it with. Pure functions, tested on their own. */

export type MapStatus = 'OK' | 'OFF' | 'UNKNOWN' | 'WARNING' | 'ERROR';
export type MapKind = 'CLUSTER' | 'SERVER' | 'VM' | 'LXC' | 'DOCKER_HOST' | 'CONTAINER' | 'NETWORK_DEVICE' | 'DEVICE' | 'HOST' | 'SERVICE';

export interface MapIntegration {
  id: string;
  name: string;
  type: string;
}

export interface MapProblem {
  id: number;
  severity: string;
  title: string;
  detail: string | null;
  acknowledged: boolean;
}

export interface MapNode {
  id: string;
  kind: MapKind;
  label: string;
  status: MapStatus;
  parent: string | null;
  integrations: MapIntegration[];
  ips: string[];
  facts: Record<string, string | number | boolean>;
  problems: MapProblem[];
  url: string | null;
}

export interface MapLink {
  from: string;
  to: string;
  kind: string;
}

export interface MapSource {
  integrationId: string;
  name: string;
  type: string;
  state: 'MAPPED' | 'SERVICE' | 'FAILED';
  message: string | null;
}

export interface MapGraph {
  generatedAt: string;
  nodes: MapNode[];
  links: MapLink[];
  sources: MapSource[];
}

/** One node with what is below it. `worst` is the worst state in the whole branch, so a folded branch still shows trouble. */
export interface MapTree {
  node: MapNode;
  children: MapTree[];
  depth: number;
  worst: MapStatus;
  /** How many nodes are below it, at any depth. */
  size: number;
}

export interface PlacedNode {
  tree: MapTree;
  x: number;
  y: number;
  folded: boolean;
  /** How many nodes the fold hides. */
  hidden: number;
}

export interface PlacedEdge {
  id: string;
  path: string;
  kind: 'runs-on' | 'network';
}

export interface MapLayout {
  nodes: PlacedNode[];
  edges: PlacedEdge[];
  width: number;
  height: number;
}

export const NODE_WIDTH = 216;
export const NODE_HEIGHT = 48;
const COLUMN = NODE_WIDTH + 64;
const ROW = NODE_HEIGHT + 12;
const TREE_GAP = 20;
const MARGIN = 16;

const STATUS_ORDER: MapStatus[] = ['OFF', 'OK', 'UNKNOWN', 'WARNING', 'ERROR'];
/** Machines first, what runs on them after; within a kind, alphabetical. */
const KIND_ORDER: MapKind[] = ['CLUSTER', 'SERVER', 'NETWORK_DEVICE', 'DEVICE', 'HOST', 'VM', 'LXC', 'DOCKER_HOST', 'CONTAINER', 'SERVICE'];

export function worse(a: MapStatus, b: MapStatus): MapStatus {
  return STATUS_ORDER.indexOf(b) > STATUS_ORDER.indexOf(a) ? b : a;
}

/** Something to look at: a warning, an error, or a state nobody could read. */
export function needsAttention(status: MapStatus): boolean {
  return status === 'WARNING' || status === 'ERROR' || status === 'UNKNOWN';
}

function compare(a: MapTree, b: MapTree): number {
  return KIND_ORDER.indexOf(a.node.kind) - KIND_ORDER.indexOf(b.node.kind)
    || a.node.label.localeCompare(b.node.label, undefined, {numeric: true, sensitivity: 'base'});
}

/** Turns the flat list into trees. A node whose parent is missing becomes a root rather than disappearing. */
export function buildTrees(graph: MapGraph): MapTree[] {
  const trees = new Map<string, MapTree>();
  for (const node of graph.nodes) {
    trees.set(node.id, {node, children: [], depth: 0, worst: node.status, size: 0});
  }
  const roots: MapTree[] = [];
  for (const tree of trees.values()) {
    const parent = tree.node.parent ? trees.get(tree.node.parent) : undefined;
    if (parent && parent !== tree) parent.children.push(tree); else roots.push(tree);
  }
  const visit = (tree: MapTree, depth: number, path: Set<MapTree>) => {
    tree.depth = depth;
    tree.children = tree.children.filter(child => !path.has(child));
    tree.children.sort(compare);
    path.add(tree);
    for (const child of tree.children) {
      visit(child, depth + 1, path);
      tree.worst = worse(tree.worst, child.worst);
      tree.size += child.size + 1;
    }
    path.delete(tree);
  };
  roots.sort(compare);
  roots.forEach(root => visit(root, 0, new Set()));
  return roots;
}

export function* walk(trees: MapTree[]): Generator<MapTree> {
  for (const tree of trees) {
    yield tree;
    yield* walk(tree.children);
  }
}

/**
 * Branches folded when the map opens: big groups (more than `limit` children) where everything is fine, so the
 * first view shows the machines and whatever needs attention, not every healthy container.
 */
export function defaultFolded(trees: MapTree[], limit = 6): Set<string> {
  const folded = new Set<string>();
  for (const tree of walk(trees)) {
    if (tree.children.length > limit && !needsAttention(tree.worst)) folded.add(tree.node.id);
  }
  return folded;
}

/** Text a node can be found by: its name, addresses, kind and the integrations that see it. */
function searchText(node: MapNode): string {
  return [node.label, ...node.ips, node.kind, ...node.integrations.map(ref => ref.name), String(node.facts['image'] ?? '')]
    .join(' ').toLowerCase();
}

/** Nodes matching every word of the query. */
export function findNodes(trees: MapTree[], query: string): Set<string> {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = new Set<string>();
  if (!words.length) return found;
  for (const tree of walk(trees)) {
    const text = searchText(tree.node);
    if (words.every(word => text.includes(word))) found.add(tree.node.id);
  }
  return found;
}

/** The ids of the nodes above each given node, to unfold the way to them. */
export function ancestorsOf(graph: MapGraph, ids: Iterable<string>): Set<string> {
  const byId = new Map(graph.nodes.map(node => [node.id, node]));
  const above = new Set<string>();
  for (const id of ids) {
    let parent = byId.get(id)?.parent ?? null;
    while (parent && !above.has(parent)) {
      above.add(parent);
      parent = byId.get(parent)?.parent ?? null;
    }
  }
  return above;
}

/**
 * Places the trees left to right: one column per depth, one row per visible leaf, each parent centred on its
 * children. `keep` decides which branches are shown at all (for "only problems").
 */
export function layoutTrees(trees: MapTree[], folded: Set<string>, keep: (tree: MapTree) => boolean = () => true,
                            links: MapLink[] = []): MapLayout {
  const nodes: PlacedNode[] = [];
  const edges: PlacedEdge[] = [];
  const placed = new Map<string, PlacedNode>();
  let cursor = MARGIN;
  let maxDepth = 0;

  const place = (tree: MapTree): PlacedNode => {
    const isFolded = folded.has(tree.node.id) && tree.children.length > 0;
    const shown = isFolded ? [] : tree.children.filter(keep);
    let y: number;
    const children = shown.map(place);
    if (children.length) {
      y = (children[0].y + children[children.length - 1].y) / 2;
    } else {
      y = cursor;
      cursor += ROW;
    }
    const node: PlacedNode = {tree, x: MARGIN + tree.depth * COLUMN, y, folded: isFolded, hidden: isFolded ? tree.size : 0};
    maxDepth = Math.max(maxDepth, tree.depth);
    nodes.push(node);
    placed.set(tree.node.id, node);
    for (const child of children) {
      edges.push({id: `${tree.node.id}>${child.tree.node.id}`, path: curve(node, child), kind: 'runs-on'});
    }
    return node;
  };

  for (const root of trees.filter(keep)) {
    place(root);
    cursor += TREE_GAP;
  }
  for (const link of links) {
    const from = placed.get(link.from);
    const to = placed.get(link.to);
    if (from && to) edges.push({id: `${link.from}~${link.to}`, path: curve(from, to), kind: 'network'});
  }
  return {
    nodes,
    edges,
    width: MARGIN * 2 + maxDepth * COLUMN + NODE_WIDTH,
    height: Math.max(cursor - TREE_GAP + MARGIN, NODE_HEIGHT + MARGIN * 2),
  };
}

/** A curve from the right edge of one card to the left edge of another (or between two cards in one column). */
function curve(from: PlacedNode, to: PlacedNode): string {
  const y1 = from.y + NODE_HEIGHT / 2;
  const y2 = to.y + NODE_HEIGHT / 2;
  if (from.x === to.x) {
    const x = from.x + NODE_WIDTH;
    return `M ${x} ${y1} C ${x + 48} ${y1}, ${x + 48} ${y2}, ${x} ${y2}`;
  }
  const [left, right, ly, ry] = from.x < to.x ? [from, to, y1, y2] : [to, from, y2, y1];
  const x1 = left.x + NODE_WIDTH;
  const x2 = right.x;
  const middle = (x1 + x2) / 2;
  return `M ${x1} ${ly} C ${middle} ${ly}, ${middle} ${ry}, ${x2} ${ry}`;
}
