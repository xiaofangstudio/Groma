import type { GromaDoc, SceneNode } from '../core/types';
import { nodeCssDeclarations, cssSelectorFor } from './html';

/** CSS 属性名转 JSX 驼峰：-webkit-text-stroke → WebkitTextStroke，--var 保持原样。 */
function camelProp(prop: string): string {
  if (prop.startsWith('--')) return prop;
  const trimmed = prop.startsWith('-') ? prop.slice(1) : prop;
  return trimmed.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}

/** JSX 文本转义，避免 { } < > & 破坏表达式。 */
function escapeJsx(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\{/g, '&#123;').replace(/\}/g, '&#125;');
}

function styleObject(declarations: [string, string][]): string {
  if (declarations.length === 0) return '{}';
  const parts = declarations.map(([prop, value]) => `${camelProp(prop)}: ${JSON.stringify(value)}`);
  return `{ ${parts.join(', ')} }`;
}

/** 组件名：图层名转 PascalCase，中文名保底给 Layer。 */
function componentName(name: string): string {
  const ascii = name.replace(/[^A-Za-z0-9]+/g, ' ').trim();
  const camel = ascii.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  if (camel && /^[A-Za-z]/.test(camel)) return camel;
  return 'Layer';
}

function tagFor(node: SceneNode): string {
  if (node.type === 'text') return 'span';
  return 'div';
}

function indent(text: string, depth: number): string {
  const pad = '  '.repeat(depth);
  return text.split('\n').map((line) => (line ? pad + line : line)).join('\n');
}

/**
 * 复制为 React：输出一个函数组件，容器层级保留，每层用内联 style 对象，
 * 便于直接粘进项目里继续改。
 */
export function nodeReactText(doc: GromaDoc, id: string): { text: string; count: number } | null {
  const root = doc.nodes[id];
  if (!root || root.type === 'page' || root.type === 'slice') return null;
  let count = 0;
  const walk = (node: SceneNode, depth: number): string => {
    const declarations = nodeCssDeclarations(doc, node.id);
    const children = node.children
      .map((childId) => doc.nodes[childId])
      .filter((child): child is SceneNode => Boolean(child) && child.type !== 'slice' && child.visible !== false);
    const open = `<${tagFor(node)} style={${styleObject(declarations)}}>`;
    const close = `</${tagFor(node)}>`;
    if (node.type === 'text' && children.length === 0) {
      count += 1;
      return `${open}${escapeJsx(node.text ?? '')}${close}`;
    }
    count += 1;
    if (children.length === 0) return `${open}${close}`;
    const inner = children.map((child) => indent(walk(child, depth + 1), depth + 1)).join('\n');
    return `${open}\n${inner}\n${indent(close, depth)}`;
  };
  const body = indent(walk(root, 1), 1);
  const name = componentName(root.name);
  const comment = `/* ${root.name} · ${cssSelectorFor(root.name)} · Groma 复制为 React */`;
  const text = `${comment}\nexport function ${name}() {\n  return (\n${body}\n  );\n}\n`;
  return count > 0 ? { text, count } : null;
}
