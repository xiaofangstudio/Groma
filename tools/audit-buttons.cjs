const ts = require('typescript');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'src');
const files = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.tsx$/.test(entry.name)) files.push(full);
  }
})(root);

function tagName(node) {
  const tag = node.tagName;
  return tag && ts.isIdentifier(tag) ? tag.text : '';
}

function expressionIsText(expr) {
  if (ts.isJsxElement(expr) || ts.isJsxSelfClosingElement(expr)) return false;
  if (ts.isConditionalExpression(expr)) {
    return expressionIsText(expr.whenTrue) || expressionIsText(expr.whenFalse);
  }
  return true;
}

const out = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  function visit(node) {
    if (ts.isJsxElement(node) && tagName(node.openingElement) === 'button') {
      const attrs = new Set(
        node.openingElement.attributes.properties
          .filter(ts.isJsxAttribute)
          .map((a) => (a.name && ts.isIdentifier(a.name) ? a.name.text : '')),
      );
      if (!attrs.has('aria-label') && !attrs.has('title') && !attrs.has('aria-labelledby')) {
        let hasContentText = false;
        let onlyIcons = true;
        for (const child of node.children) {
          if (ts.isJsxText(child)) {
            if (child.text.trim()) {
              hasContentText = true;
              onlyIcons = false;
            }
          } else if (ts.isJsxExpression(child)) {
            if (child.expression && expressionIsText(child.expression)) {
              hasContentText = true;
              onlyIcons = false;
            }
          } else if (ts.isJsxElement(child) || ts.isJsxSelfClosingElement(child)) {
            const tag = ts.isJsxElement(child) ? tagName(child.openingElement) : tagName(child);
            if (!/^(Icon|Svg|SVG)/.test(tag)) {
              onlyIcons = false;
              hasContentText = true;
            }
          }
        }
        if (onlyIcons && !hasContentText) {
          const pos = sf.getLineAndCharacterOfPosition(node.getStart());
          out.push(`${path.relative(path.join(__dirname, '..'), file)}:${pos.line + 1}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sf);
}
console.log(out.join('\n'));
console.log(`TOTAL=${out.length}`);
