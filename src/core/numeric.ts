/**
 * Figma 式字段算式：支持 `+10`、`-20`、`*2`、`/4`、`^2`、`(x/2)+6`、`Mixed+100`。
 * `x`（或 `Mixed`）代表字段当前值；整串不是算式时返回 null，交给普通数字解析。
 */
export function evalEquation(raw: string, base: number): number | null {
  const text = raw.trim().replace(/\s+/g, '').replace(/,/g, '.');
  if (!text) return null;
  if (!/[+\-*/^()xX]/.test(text) && !/mixed/i.test(text)) return null;
  // 以运算符开头表示「在当前值上算」：+10 → x+10，*2 → x*2，^2 → x^2。
  const expr = /^[+\-*/^]/.test(text) ? `x${text}` : text;
  const tokens: string[] = [];
  let index = 0;
  while (index < expr.length) {
    const rest = expr.slice(index);
    const mixed = /^mixed/i.exec(rest);
    if (mixed) {
      tokens.push('x');
      index += mixed[0].length;
      continue;
    }
    const number = /^\d*\.?\d+/.exec(rest);
    if (number) {
      tokens.push(number[0]);
      index += number[0].length;
      continue;
    }
    const ch = expr[index];
    if ('+-*/^()xX'.includes(ch)) {
      tokens.push(ch === 'X' ? 'x' : ch);
      index += 1;
      continue;
    }
    return null;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const eat = (token: string) => {
    if (tokens[pos] !== token) throw new Error('unexpected');
    pos += 1;
  };
  const parsePrimary = (): number => {
    const token = peek();
    if (token === undefined) throw new Error('eof');
    if (token === '(') {
      eat('(');
      const inner = parseSum();
      eat(')');
      return inner;
    }
    if (token === '-') {
      eat('-');
      return -parsePrimary();
    }
    if (token === '+') {
      eat('+');
      return parsePrimary();
    }
    if (token === 'x') {
      eat('x');
      return base;
    }
    eat(token);
    const n = Number(token);
    if (!Number.isFinite(n)) throw new Error('number');
    return n;
  };
  const parsePower = (): number => {
    const left = parsePrimary();
    if (peek() === '^') {
      eat('^');
      return left ** parsePower();
    }
    return left;
  };
  const parseProduct = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/') {
      const op = peek();
      pos += 1;
      const right = parsePower();
      left = op === '*' ? left * right : left / right;
    }
    return left;
  };
  const parseSum = (): number => {
    let left = parseProduct();
    while (peek() === '+' || peek() === '-') {
      const op = peek();
      pos += 1;
      const right = parseProduct();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  try {
    const result = parseSum();
    if (pos !== tokens.length) return null;
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}
