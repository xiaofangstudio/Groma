import type { CodeConnect, ComponentProperty } from './types';

export type SourcePropType = 'text' | 'number' | 'boolean' | 'node' | 'unknown';

export interface ParsedSourceProp {
  name: string;
  type: SourcePropType;
}

export interface ParsedCodeConnectSource {
  framework: CodeConnect['framework'];
  componentName: string;
  props: ParsedSourceProp[];
  template: string;
  matched: Array<{ property: string; source: string }>;
  unmatched: string[];
  warning: string;
}

const SYNONYM_GROUPS = [
  ['label', 'text', 'title', 'content', 'children', 'caption', 'message', '文案', '文本', '标签', '标题', '内容'],
  ['tone', 'variant', 'type', 'kind', 'style', 'color', '颜色', '色调', '样式', '类型', '变体'],
  ['disabled', 'disable', 'isdisabled', '禁用'],
  ['icon', 'leadingicon', 'iconname', '图标'],
  ['size', '尺寸'],
  ['count', 'value', 'amount', '数量', '数值', '值'],
  ['src', 'image', 'imageurl', '图片'],
];

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fa5]/g, '');
}

function pascalCase(value: string): string {
  const clean = value.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, ' ').trim();
  if (!clean) return 'Component';
  return clean
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function sourceTypeFromText(text: string): SourcePropType {
  const value = text.trim();
  if (/\b(boolean|bool)\b/i.test(value)) return 'boolean';
  if (/\b(number|int|integer|float|double|cgfloat)\b/i.test(value)) return 'number';
  if (/\b(reactnode|jsx\.element|react\.reactnode|some\s+view|anyview|image)\b/i.test(value)) return 'node';
  if (/\b(string|text)\b/i.test(value) || /^['"`]/.test(value)) return 'text';
  return 'unknown';
}

function collectInterfaceProps(source: string): ParsedSourceProp[] {
  const props: ParsedSourceProp[] = [];
  const seen = new Set<string>();
  for (const match of source.matchAll(/(?:interface|type)\s+\w*Props\w*\s*(?:=\s*)?\{([\s\S]*?)\}/g)) {
    for (const line of match[1].split(/[;\n]/)) {
      const field = line.match(/^\s*([A-Za-z_$][\w$]*)\s*\??\s*:\s*([^;]+)/);
      if (!field) continue;
      if (seen.has(field[1])) continue;
      seen.add(field[1]);
      props.push({ name: field[1], type: sourceTypeFromText(field[2]) });
    }
  }
  return props;
}

function collectDestructuredProps(source: string): ParsedSourceProp[] {
  const props: ParsedSourceProp[] = [];
  const seen = new Set<string>();
  const match = source.match(/(?:function\s+[A-Z]\w*|const\s+[A-Z]\w*\s*=)\s*(?:<[^>]*>)?\s*\(\s*\{([^}]*)\}/);
  if (!match) return props;
  for (const raw of match[1].split(',')) {
    const name = raw.trim().split(/[:=]/)[0]?.trim();
    if (!name || !/^[A-Za-z_$][\w$]*$/.test(name) || seen.has(name)) continue;
    seen.add(name);
    props.push({ name, type: 'unknown' });
  }
  return props;
}

function parseReact(source: string): { name: string; props: ParsedSourceProp[] } {
  const named =
    source.match(/export\s+default\s+function\s+([A-Z]\w*)/) ??
    source.match(/export\s+function\s+([A-Z]\w*)/) ??
    source.match(/export\s+const\s+([A-Z]\w*)\s*=/) ??
    source.match(/function\s+([A-Z]\w*)\s*\(/);
  const props = collectInterfaceProps(source);
  const destructured = collectDestructuredProps(source);
  for (const item of destructured) {
    if (!props.some((prop) => prop.name === item.name)) props.push(item);
  }
  return { name: named?.[1] ?? '', props };
}

function parseVue(source: string): { name: string; props: ParsedSourceProp[] } {
  const props: ParsedSourceProp[] = [];
  const seen = new Set<string>();
  const typed = source.match(/defineProps\s*<\s*\{([\s\S]*?)\}\s*>\s*\(/);
  if (typed) {
    for (const line of typed[1].split(/[;\n]/)) {
      const field = line.match(/^\s*([A-Za-z_$][\w$]*)\s*\??\s*:\s*([^;]+)/);
      if (!field || seen.has(field[1])) continue;
      seen.add(field[1]);
      props.push({ name: field[1], type: sourceTypeFromText(field[2]) });
    }
  } else {
    const runtime = source.match(/defineProps\s*\(\s*\{([\s\S]*?)\}\s*\)/);
    if (runtime) {
      for (const field of runtime[1].matchAll(/([A-Za-z_$][\w$]*)\s*:\s*(\{[^}]*\}|String|Number|Boolean|Object|Array)/g)) {
        if (seen.has(field[1])) continue;
        seen.add(field[1]);
        const typeText = field[2];
        const type = /Boolean/.test(typeText)
          ? 'boolean'
          : /Number/.test(typeText)
            ? 'number'
            : /Object|Array/.test(typeText)
              ? 'node'
              : 'text';
        props.push({ name: field[1], type });
      }
    }
  }
  const options = source.match(/defineOptions\s*\(\s*\{[\s\S]*?name\s*:\s*['"]([^'"]+)['"]/);
  return { name: options?.[1] ?? '', props };
}

function parseSwift(source: string): { name: string; props: ParsedSourceProp[] } {
  const struct = source.match(/struct\s+([A-Z]\w*)\s*:\s*View/);
  const props: ParsedSourceProp[] = [];
  const seen = new Set<string>();
  for (const match of source.matchAll(/(?:let|var)\s+([A-Za-z_]\w*)\s*:\s*([^=\n{]+)/g)) {
    if (match[1] === 'body' || seen.has(match[1])) continue;
    seen.add(match[1]);
    props.push({ name: match[1], type: sourceTypeFromText(match[2]) });
  }
  return { name: struct?.[1] ?? '', props };
}

function parseHtml(source: string): { name: string; props: ParsedSourceProp[] } {
  const tag = source.match(/<([a-z][a-z0-9]*-[a-z0-9-]+)\b([^>]*)>/i);
  const props: ParsedSourceProp[] = [];
  const seen = new Set<string>();
  if (tag) {
    for (const attr of tag[2].matchAll(/([A-Za-z_:][\w:.-]*)\s*=/g)) {
      if (seen.has(attr[1])) continue;
      seen.add(attr[1]);
      props.push({ name: attr[1], type: 'text' });
    }
  }
  return { name: tag ? pascalCase(tag[1]) : '', props };
}

function frameworkFor(fileName: string, source: string): CodeConnect['framework'] {
  const ext = fileName.toLowerCase().split('.').pop() ?? '';
  if (ext === 'vue') return 'vue';
  if (ext === 'swift') return 'swiftui';
  if (ext === 'html' || ext === 'htm') return 'html';
  if (ext === 'tsx' || ext === 'jsx' || ext === 'ts' || ext === 'js') return 'react';
  if (/<template[\s>]/i.test(source)) return 'vue';
  if (/struct\s+\w+\s*:\s*View/.test(source)) return 'swiftui';
  if (/<html[\s>]/i.test(source)) return 'html';
  return 'react';
}

function compatible(property: ComponentProperty, prop: ParsedSourceProp): boolean {
  if (prop.type === 'unknown') return true;
  if (property.type === 'text') return prop.type === 'text';
  if (property.type === 'boolean') return prop.type === 'boolean';
  if (property.type === 'numeric') return prop.type === 'number';
  if (property.type === 'swap') return prop.type === 'node';
  return true;
}

function findSourceProp(property: ComponentProperty, props: ParsedSourceProp[], used: Set<string>): ParsedSourceProp | null {
  const normalized = normalizeName(property.name);
  const exact = props.find((prop) => !used.has(prop.name) && normalizeName(prop.name) === normalized && compatible(property, prop));
  if (exact) return exact;
  const group = SYNONYM_GROUPS.find((items) => items.some((item) => normalizeName(item) === normalized));
  if (group) {
    const synonym = props.find(
      (prop) =>
        !used.has(prop.name) &&
        compatible(property, prop) &&
        group.some((item) => normalizeName(item) === normalizeName(prop.name)),
    );
    if (synonym) return synonym;
  }
  return null;
}

function attribute(
  framework: CodeConnect['framework'],
  sourceName: string,
  property: ComponentProperty,
): string {
  const token = `{{${property.name}}}`;
  if (framework === 'react') {
    if (property.type === 'text') return `${sourceName}="${token}"`;
    if (property.type === 'swap') return `${sourceName}={${token}}`;
    return `${sourceName}={${token}}`;
  }
  if (framework === 'vue') {
    if (property.type === 'text') return `${sourceName}="${token}"`;
    return `:${sourceName}="${token}"`;
  }
  if (framework === 'swiftui') {
    if (property.type === 'text') return `${sourceName}: "${token}"`;
    return `${sourceName}: ${token}`;
  }
  return `${sourceName}="${token}"`;
}

/**
 * 读真实组件源文件，提取框架、组件名与属性，再按当前主组件的属性生成模板。
 * 只做静态文本解析，不执行代码，也不修改源文件。
 */
export function parseCodeConnectSource(
  fileName: string,
  source: string,
  properties: ComponentProperty[],
): ParsedCodeConnectSource {
  if (!source.trim()) {
    return {
      framework: frameworkFor(fileName, source),
      componentName: pascalCase(fileName),
      props: [],
      template: `<${pascalCase(fileName)} />`,
      matched: [],
      unmatched: properties.map((property) => property.name),
      warning: '源文件是空的',
    };
  }
  const framework = frameworkFor(fileName, source);
  const parsed =
    framework === 'vue'
      ? parseVue(source)
      : framework === 'swiftui'
        ? parseSwift(source)
        : framework === 'html'
          ? parseHtml(source)
          : parseReact(source);
  const componentName = parsed.name || pascalCase(fileName);
  const used = new Set<string>();
  const matched: Array<{ property: string; source: string }> = [];
  const unmatched: string[] = [];
  const attributes: string[] = [];
  for (const property of properties) {
    const prop = findSourceProp(property, parsed.props, used);
    if (!prop) {
      unmatched.push(property.name);
      continue;
    }
    used.add(prop.name);
    matched.push({ property: property.name, source: prop.name });
    attributes.push(attribute(framework, prop.name, property));
  }
  const tag = `<${componentName}${attributes.length ? ` ${attributes.join(' ')}` : ''} />`;
  return {
    framework,
    componentName,
    props: parsed.props,
    template: tag,
    matched,
    unmatched,
    warning:
      properties.length === 0
        ? parsed.props.length
          ? `源文件识别到 ${parsed.props.length} 个属性；主组件还没有属性，先添加属性才能插入占位符`
          : ''
        : unmatched.length
          ? `未匹配：${unmatched.join('、')}`
          : '',
  };
}
