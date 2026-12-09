import {resolvePath} from './custom-widget-data';

/**
 * A small, safe expression language for Widget Studio's computed fields, such as `used / total * 100`,
 * `round(mem.used / mem.total * 100, 1)` or `status == "running" ? "up" : "down"`. It reads fields of the data and
 * never runs code: numbers, strings, true/false/null, paths (`a.b[0].c`, `items.length`), + - * / %, comparisons,
 * && || !, `a ? b : c` and the functions in FUNCTIONS.
 */

export class ExpressionError extends Error {
}

type Token =
  | {kind: 'num'; value: number}
  | {kind: 'str'; value: string}
  | {kind: 'id'; value: string}
  | {kind: 'op'; value: string};

const MAX_LENGTH = 500;
const OPERATORS = ['==', '!=', '>=', '<=', '&&', '||', '+', '-', '*', '/', '%', '>', '<', '!', '?', ':', '(', ')', ',', '[', ']', '.'];

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(source[i + 1] ?? ''))) {
      const match = /^\d*\.?\d+(?:e[+-]?\d+)?|^\d+\.?/i.exec(source.slice(i))!;
      tokens.push({kind: 'num', value: Number(match[0])});
      i += match[0].length;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let text = '';
      while (j < source.length && source[j] !== c) {
        if (source[j] === '\\' && j + 1 < source.length) j++;
        text += source[j];
        j++;
      }
      if (j >= source.length) throw new ExpressionError('Unclosed text');
      tokens.push({kind: 'str', value: text});
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      const match = /^[A-Za-z_$][\w$]*/.exec(source.slice(i))!;
      tokens.push({kind: 'id', value: match[0]});
      i += match[0].length;
      continue;
    }
    const op = OPERATORS.find(o => source.startsWith(o, i));
    if (!op) throw new ExpressionError(`Unexpected "${c}"`);
    tokens.push({kind: 'op', value: op});
    i += op.length;
  }
  return tokens;
}

function num(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === null || value === undefined || value === '') return NaN;
  const n = Number(String(value).trim().replace(/,/g, '.'));
  return n;
}

function truthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value !== '' && !/^(false|0|no|off)$/i.test(value.trim());
  return !!value;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value === null || value === undefined ? [] : [value];
}

function numbers(values: unknown[], path?: unknown): number[] {
  return values.map(v => num(typeof path === 'string' && path ? resolvePath(v, path) : v)).filter(n => !Number.isNaN(n));
}

const FUNCTIONS: Record<string, (args: unknown[]) => unknown> = {
  round: ([x, d]) => {
    const factor = 10 ** Math.max(0, Math.min(10, num(d ?? 0) || 0));
    return Math.round(num(x) * factor) / factor;
  },
  floor: ([x]) => Math.floor(num(x)),
  ceil: ([x]) => Math.ceil(num(x)),
  abs: ([x]) => Math.abs(num(x)),
  min: args => Math.min(...numbers(args.length === 1 ? list(args[0]) : args)),
  max: args => Math.max(...numbers(args.length === 1 ? list(args[0]) : args)),
  sum: ([values, path]) => numbers(list(values), path).reduce((a, b) => a + b, 0),
  avg: ([values, path]) => {
    const n = numbers(list(values), path);
    return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
  },
  count: ([values]) => (typeof values === 'string' ? values.length : list(values).length),
  len: ([values]) => (typeof values === 'string' ? values.length : list(values).length),
  percent: ([part, whole]) => (num(whole) ? (num(part) / num(whole)) * 100 : 0),
  number: ([x]) => {
    const n = num(x);
    return Number.isNaN(n) ? null : n;
  },
  text: ([x]) => (x === null || x === undefined ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x)),
  lower: ([x]) => String(x ?? '').toLowerCase(),
  upper: ([x]) => String(x ?? '').toUpperCase(),
  trim: ([x]) => String(x ?? '').trim(),
  concat: args => args.map(a => (a === null || a === undefined ? '' : String(a))).join(''),
  contains: ([x, y]) => (Array.isArray(x) ? x.some(v => String(v) === String(y)) : String(x ?? '').toLowerCase().includes(String(y ?? '').toLowerCase())),
  if: ([condition, then, otherwise]) => (truthy(condition) ? then : otherwise ?? null),
  coalesce: args => args.find(a => a !== null && a !== undefined && a !== '') ?? null,
  now: () => Date.now(),
  date: ([x]) => {
    const t = typeof x === 'number' ? (x < 1e12 ? x * 1000 : x) : Date.parse(String(x));
    return Number.isNaN(t) ? null : t;
  },
  /** Seconds since a date (an ISO text or a Unix time), for "how long ago". */
  ago: ([x]) => {
    const t = FUNCTIONS['date']([x]);
    return typeof t === 'number' ? Math.round((Date.now() - t) / 1000) : null;
  }
};

/** The names of the functions, for the studio's hint. */
export const EXPRESSION_FUNCTIONS = Object.keys(FUNCTIONS);

class Parser {
  private at = 0;

  constructor(private readonly tokens: Token[], private readonly scope: unknown) {
  }

  run(): unknown {
    const value = this.ternary();
    if (this.at < this.tokens.length) throw new ExpressionError('Unexpected text at the end');
    return value;
  }

  private peek(value?: string): boolean {
    const token = this.tokens[this.at];
    return !!token && token.kind === 'op' && (value === undefined || token.value === value);
  }

  private take(value: string): boolean {
    if (this.peek(value)) {
      this.at++;
      return true;
    }
    return false;
  }

  private expect(value: string) {
    if (!this.take(value)) throw new ExpressionError(`Expected "${value}"`);
  }

  private ternary(): unknown {
    const condition = this.or();
    if (!this.take('?')) return condition;
    const then = this.ternary();
    this.expect(':');
    const otherwise = this.ternary();
    return truthy(condition) ? then : otherwise;
  }

  private or(): unknown {
    let left = this.and();
    while (this.take('||')) {
      const right = this.and();
      left = truthy(left) ? left : right;
    }
    return left;
  }

  private and(): unknown {
    let left = this.compare();
    while (this.take('&&')) {
      const right = this.compare();
      left = truthy(left) ? right : left;
    }
    return left;
  }

  private compare(): unknown {
    const left = this.add();
    for (const op of ['==', '!=', '>=', '<=', '>', '<']) {
      if (!this.take(op)) continue;
      const right = this.add();
      const a = num(left);
      const b = num(right);
      const numeric = !Number.isNaN(a) && !Number.isNaN(b);
      switch (op) {
        case '==':
          return numeric ? a === b : String(left ?? '') === String(right ?? '');
        case '!=':
          return numeric ? a !== b : String(left ?? '') !== String(right ?? '');
        case '>=':
          return numeric ? a >= b : String(left) >= String(right);
        case '<=':
          return numeric ? a <= b : String(left) <= String(right);
        case '>':
          return numeric ? a > b : String(left) > String(right);
        default:
          return numeric ? a < b : String(left) < String(right);
      }
    }
    return left;
  }

  private add(): unknown {
    let left = this.multiply();
    while (this.peek('+') || this.peek('-')) {
      const op = (this.tokens[this.at++] as {value: string}).value;
      const right = this.multiply();
      if (op === '+' && (typeof left === 'string' || typeof right === 'string') && (Number.isNaN(num(left)) || Number.isNaN(num(right)))) {
        left = `${left ?? ''}${right ?? ''}`;
      } else {
        left = op === '+' ? num(left) + num(right) : num(left) - num(right);
      }
    }
    return left;
  }

  private multiply(): unknown {
    let left = this.unary();
    while (this.peek('*') || this.peek('/') || this.peek('%')) {
      const op = (this.tokens[this.at++] as {value: string}).value;
      const right = this.unary();
      const a = num(left);
      const b = num(right);
      left = op === '*' ? a * b : op === '/' ? (b === 0 ? NaN : a / b) : (b === 0 ? NaN : a % b);
    }
    return left;
  }

  private unary(): unknown {
    if (this.take('-')) return -num(this.unary());
    if (this.take('!')) return !truthy(this.unary());
    return this.primary();
  }

  private primary(): unknown {
    const token = this.tokens[this.at];
    if (!token) throw new ExpressionError('The expression ends too early');
    if (token.kind === 'num' || token.kind === 'str') {
      this.at++;
      return token.value;
    }
    if (this.take('(')) {
      const value = this.ternary();
      this.expect(')');
      return value;
    }
    if (token.kind === 'id') {
      this.at++;
      if (token.value === 'true') return true;
      if (token.value === 'false') return false;
      if (token.value === 'null') return null;
      if (this.peek('(')) {
        const fn = FUNCTIONS[token.value.toLowerCase()];
        if (!fn) throw new ExpressionError(`Unknown function "${token.value}"`);
        this.expect('(');
        const args: unknown[] = [];
        if (!this.peek(')')) {
          do {
            args.push(this.ternary());
          } while (this.take(','));
        }
        this.expect(')');
        return fn(args);
      }
      return this.path(token.value);
    }
    throw new ExpressionError(`Unexpected "${token.value}"`);
  }

  /** A path into the scope: `a.b`, `a[0]`, `a["key with space"]`, `items.length`. */
  private path(first: string): unknown {
    let path = first;
    for (;;) {
      if (this.take('.')) {
        const next = this.tokens[this.at++];
        if (!next || (next.kind !== 'id' && next.kind !== 'num')) throw new ExpressionError('Expected a field name after "."');
        path += `.${next.value}`;
      } else if (this.take('[')) {
        const next = this.tokens[this.at++];
        if (!next || (next.kind !== 'num' && next.kind !== 'str')) throw new ExpressionError('Expected a number or text in [ ]');
        path += next.kind === 'num' ? `[${next.value}]` : `["${next.value}"]`;
        this.expect(']');
      } else {
        break;
      }
    }
    const value = resolvePath(this.scope, path);
    return value === undefined ? null : value;
  }
}

/** Evaluates an expression against the scope (an object whose fields are the names). Throws ExpressionError. */
export function evaluateExpression(expression: string, scope: unknown): unknown {
  if (!expression?.trim()) throw new ExpressionError('Empty expression');
  if (expression.length > MAX_LENGTH) throw new ExpressionError('The expression is too long');
  const value = new Parser(tokenize(expression), scope).run();
  return typeof value === 'number' && !Number.isFinite(value) ? null : value;
}

/** The error of an expression, or null when it can be read. For the studio's hint under the field. */
export function expressionError(expression: string, scope: unknown): string | null {
  try {
    evaluateExpression(expression, scope);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
