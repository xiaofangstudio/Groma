import type { GromaDoc, Paint, Style, VariableCollection } from '../core/types';
import { patternCssBackground } from '../core/pattern';
import { effectSpread } from '../core/effects';

export interface StyleToken {
  id: string;
  name: string;
  kind: Style['kind'];
  variable: string;
  value: string;
}

function alpha(color: string, opacity: number): string {
  const full = /^#([0-9a-f]{6})$/i.exec(color.trim());
  const short = /^#([0-9a-f]{3})$/i.exec(color.trim());
  const hex = full ? full[1] : short ? short[1].split('').map((part) => part + part).join('') : null;
  if (!hex) return color;
  const a = Math.max(0, Math.min(1, opacity));
  return `rgba(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)}, ${Math.round(a * 1000) / 1000})`;
}

function paintCss(paint: Paint, stacked = false): string {
  if (paint.type === 'solid') {
    const color = alpha(paint.color, paint.opacity);
    return stacked ? `linear-gradient(${color}, ${color})` : color;
  }
  if (paint.type === 'pattern') {
    return patternCssBackground(paint).backgroundImage;
  }
  const stops = paint.stops
    .map((stop) => `${alpha(stop.color, stop.opacity * paint.opacity)} ${Math.round(stop.offset * 1000) / 10}%`)
    .join(', ');
  if (paint.type === 'linear') {
    const angle = ((Math.atan2(paint.y2 - paint.y1, paint.x2 - paint.x1) * 180) / Math.PI + 90 + 360) % 360;
    return `linear-gradient(${Math.round(angle * 10) / 10}deg, ${stops})`;
  }
  return `radial-gradient(circle ${Math.round(paint.r * 100) / 100}px at ${Math.round(paint.cx * 100) / 100}px ${Math.round(paint.cy * 100) / 100}px, ${stops})`;
}

function styleValue(style: Style): string {
  if (style.kind === 'fill') {
    const layers = style.fills.map((paint) => paintCss(paint, style.fills.length > 1));
    return layers.join(', ');
  }
  if (style.kind === 'stroke') {
    const stroke = style.strokes[0];
    if (!stroke) return 'none';
    return `${Math.round(stroke.width * 100) / 100}px ${stroke.dash.length > 0 ? 'dashed' : 'solid'} ${alpha(stroke.color, stroke.opacity)}`;
  }
  if (style.kind === 'effect') {
    const effects = style.effects.filter((effect) => effect.visible);
    const parts: string[] = [];
    for (const effect of effects) {
      if (effect.type === 'layer-blur' || effect.type === 'background-blur') {
        parts.push(`blur(${Math.round(effect.blur * 100) / 100}px)`);
      } else if (effect.type === 'noise') {
        parts.push(`noise ${Math.round(effect.size * 100) / 100}px ${Math.round(effect.density * 100)}% ${alpha(effect.color, effect.opacity)}`);
      } else {
        const spread = effectSpread(effect);
        const spreadPart = spread === 0 ? '' : ` ${Math.round(spread * 100) / 100}px`;
        parts.push(`${Math.round(effect.x * 100) / 100}px ${Math.round(effect.y * 100) / 100}px ${Math.round(effect.blur * 100) / 100}px${spreadPart} ${alpha(effect.color, effect.opacity)}`);
      }
    }
    return parts.length > 0 ? parts.join(', ') : 'none';
  }
  if (style.kind === 'grid') {
    return style.layoutGrids
      .filter((grid) => grid.visible)
      .map((grid) =>
        grid.type === 'grid'
          ? `grid ${Math.round(grid.sectionSize * 100) / 100}px`
          : `${grid.type === 'columns' ? 'columns' : 'rows'} ${grid.count} · gap ${Math.round(grid.gutter * 100) / 100}px · margin ${Math.round(grid.margin * 100) / 100}px`,
      )
      .join('; ') || 'none';
  }
  const text = style.textStyle;
  return `${text.fontWeight} ${text.fontSize}px/${text.lineHeight} ${text.fontFamily}`;
}

function slug(value: string): string {
  const clean = value
    .trim()
    .replace(/[^\w\u4e00-\u9fa5-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return clean || 'style';
}

/** 把文档里的命名样式整理成可复用的设计令牌；无样式时返回空数组。 */
export function styleTokens(doc: GromaDoc): StyleToken[] {
  return Object.values(doc.styles ?? {}).map((style, index) => ({
    id: style.id,
    name: style.name,
    kind: style.kind,
    variable: `--groma-${style.kind}-${index + 1}-${slug(style.name)}`,
    value: styleValue(style),
  }));
}

export interface VariableToken {
  id: string;
  name: string;
  collection: string;
  mode: string;
  type: string;
  variable: string;
  value: string;
}

function variableTokenValue(collection: VariableCollection, variableId: string, modeId: string, doc: GromaDoc): string {
  const variable = collection.variables[variableId];
  if (!variable) return '';
  if (variable.alias) {
    const target = Object.values(doc.variables ?? {}).find((item) => item.variables[variable.alias as string]);
    if (target) return `var(--groma-var-${slug(target.name)}-${slug(target.variables[variable.alias].name)})`;
  }
  const value = variable.values[modeId];
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string' && variable.type === 'string') return JSON.stringify(value);
  return String(value ?? '');
}

/** 变量令牌按集合当前 Mode 导出；别名变量输出指向目标变量的 var()。 */
export function variableTokens(doc: GromaDoc): VariableToken[] {
  const result: VariableToken[] = [];
  for (const collection of Object.values(doc.variables ?? {})) {
    const modeId = doc.variableModes?.[collection.id] ?? collection.defaultModeId;
    const mode = collection.modes.find((item) => item.id === modeId) ?? collection.modes[0];
    for (const variable of Object.values(collection.variables)) {
      result.push({
        id: variable.id,
        name: variable.name,
        collection: collection.name,
        mode: mode?.name ?? '默认',
        type: variable.type,
        variable: `--groma-var-${slug(collection.name)}-${slug(variable.name)}`,
        value: variableTokenValue(collection, variable.id, mode?.id ?? '', doc),
      });
    }
  }
  return result;
}

export function styleTokensCss(doc: GromaDoc): string {
  const tokens = styleTokens(doc);
  const variables = variableTokens(doc);
  const lines = tokens.map((token) => `  /* ${token.kind} · ${token.name} */\n  ${token.variable}: ${token.value};`);
  const variableLines = variables.map(
    (token) => `  /* ${token.collection} · ${token.name}（${token.type} / ${token.mode}） */\n  ${token.variable}: ${token.value};`,
  );
  if (tokens.length === 0 && variables.length === 0) {
    return '/* Groma: 当前文档还没有命名样式或变量 */\n:root {\n}\n';
  }
  const sections: string[] = [];
  if (lines.length) sections.push(lines.join('\n'));
  if (variableLines.length) sections.push(variableLines.join('\n'));
  return `/* Groma 设计令牌 · 由命名样式与变量生成 */\n:root {\n${sections.join('\n\n')}\n}\n`;
}

export function styleTokensJson(doc: GromaDoc): string {
  return `${JSON.stringify(
    {
      generator: 'Groma',
      version: 2,
      tokens: styleTokens(doc).map(({ id, name, kind, variable, value }) => ({ id, name, kind, variable, value })),
      variables: variableTokens(doc),
    },
    null,
    2,
  )}\n`;
}
