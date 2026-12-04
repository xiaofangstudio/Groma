import type { GromaDoc, Variable, VariableCollection, VariableType } from './types';
import { activeModeId, defaultValueForType, variableTypeLabel } from './variables';

const TYPES: VariableType[] = ['color', 'number', 'string', 'boolean'];

const CSV_HEADER = ['集合', 'Mode', '变量', '类型', '值', '引用'];

export interface ImportedVariable {
  name: string;
  type: VariableType;
  values: Record<string, string | number | boolean>;
  /** “集合/变量”形式的引用，导入最后一步才解析成 id。 */
  alias?: string;
}

export interface ImportedCollection {
  name: string;
  modes: string[];
  defaultMode?: string;
  variables: ImportedVariable[];
}

export interface VariableImport {
  collections: ImportedCollection[];
  warnings: string[];
}

export interface VariableImportResult {
  doc: GromaDoc;
  collectionsCreated: number;
  collectionsMerged: number;
  variablesWritten: number;
  variablesSkipped: number;
  warnings: string[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function parseType(value: unknown): VariableType | null {
  if (typeof value !== 'string') return null;
  const lowered = value.trim().toLowerCase();
  if (TYPES.includes(lowered as VariableType)) return lowered as VariableType;
  const byLabel = TYPES.find((type) => variableTypeLabel(type) === value.trim());
  return byLabel ?? null;
}

/** 颜色值统一成 #RRGGBB；3 位十六进制展开，非法返回 null。 */
export function coerceColor(value: string): string | null {
  const text = value.trim();
  const short = /^#([0-9a-fA-F]{3})$/.exec(text);
  if (short) {
    const chars = short[1].split('');
    return `#${chars.map((char) => char + char).join('')}`.toUpperCase();
  }
  const long = /^#([0-9a-fA-F]{6})$/.exec(text);
  return long ? `#${long[1].toUpperCase()}` : null;
}

/** 按类型把文本值转成变量值；非法时返回 null 由调用方记 warning。 */
export function coerceValue(type: VariableType, raw: unknown): string | number | boolean | null {
  if (type === 'color') return typeof raw === 'string' ? coerceColor(raw) : null;
  if (type === 'number') {
    const num = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
    return Number.isFinite(num) ? num : null;
  }
  if (type === 'boolean') {
    if (typeof raw === 'boolean') return raw;
    const text = String(raw ?? '').trim().toLowerCase();
    if (['true', '1', '是', '有'].includes(text)) return true;
    if (['false', '0', '否', '无'].includes(text)) return false;
    return null;
  }
  return typeof raw === 'string' || typeof raw === 'number' ? String(raw) : null;
}

/** 导出成可读 JSON：集合、Mode、变量、值与引用都按名字写，换工程也能认。 */
export function buildVariableExportJson(doc: GromaDoc): string {
  const collections = Object.values(doc.variables ?? {}).map((collection) => {
    const aliasName = (variable: Variable) => {
      if (!variable.alias) return undefined;
      for (const owner of Object.values(doc.variables ?? {})) {
        const target = owner.variables[variable.alias];
        if (target) return `${owner.name}/${target.name}`;
      }
      return undefined;
    };
    const modeName = (modeId: string) => collection.modes.find((mode) => mode.id === modeId)?.name ?? modeId;
    return {
      name: collection.name,
      modes: collection.modes.map((mode) => mode.name),
      default: modeName(collection.defaultModeId),
      variables: Object.values(collection.variables).map((variable) => ({
        name: variable.name,
        type: variable.type,
        values: Object.fromEntries(
          Object.entries(variable.values).map(([modeId, value]) => [modeName(modeId), value]),
        ),
        ...(aliasName(variable) ? { alias: aliasName(variable) } : {}),
      })),
    };
  });
  return JSON.stringify({ format: 'groma-variables', version: 1, collections }, null, 2);
}

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** 导出 CSV：一行一个“集合·Mode·变量”，引用列写 集合/变量。 */
export function buildVariableExportCsv(doc: GromaDoc): string {
  const rows: string[][] = [[...CSV_HEADER]];
  for (const collection of Object.values(doc.variables ?? {})) {
    for (const variable of Object.values(collection.variables)) {
      const aliasName = variable.alias
        ? Object.values(doc.variables ?? {})
            .map((owner) => {
              const target = owner.variables[variable.alias as string];
              return target ? `${owner.name}/${target.name}` : '';
            })
            .find(Boolean)
        : '';
      for (const mode of collection.modes) {
        rows.push([
          collection.name,
          mode.name,
          variable.name,
          variable.type,
          String(variable.values[mode.id] ?? ''),
          aliasName ?? '',
        ]);
      }
    }
  }
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** 解析 CSV（支持引号内逗号与双写引号）。 */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const pushCell = () => {
    row.push(cell);
    cell = '';
  };
  const pushRow = () => {
    pushCell();
    if (row.some((item) => item.trim() !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      pushCell();
    } else if (char === '\n') {
      pushRow();
    } else if (char === '\r') {
      // 交给 \n 处理；单独 \r 也当换行
      if (text[i + 1] !== '\n') pushRow();
    } else {
      cell += char;
    }
  }
  if (cell || row.length) pushRow();
  return rows;
}

function parseCsv(text: string): VariableImport {
  const warnings: string[] = [];
  const rows = parseCsvRows(text.replace(/^\uFEFF/, ''));
  if (rows.length === 0) throw new Error('CSV 是空的');
  const header = rows[0].map((cell) => cell.trim());
  const headerIndex = new Map(header.map((cell, index) => [cell, index]));
  if (!headerIndex.has('集合') || !headerIndex.has('变量') || !headerIndex.has('Mode') || !headerIndex.has('类型')) {
    throw new Error('CSV 表头至少要有 集合 / Mode / 变量 / 类型 / 值');
  }
  const collections = new Map<string, { names: string[]; defaultMode: string; variables: Map<string, { type: VariableType; values: Record<string, string>; alias?: string }> }>();
  const cellAt = (row: string[], key: string) => {
    const index = headerIndex.get(key);
    return index === undefined ? '' : (row[index] ?? '').trim();
  };
  for (let i = 1; i < rows.length; i += 1) {
    const row = rows[i];
    const collectionName = cellAt(row, '集合');
    const variableName = cellAt(row, '变量');
    const modeName = cellAt(row, 'Mode');
    const type = parseType(cellAt(row, '类型'));
    if (!collectionName || !variableName || !modeName) {
      warnings.push(`第 ${i + 1} 行缺少集合/变量/Mode，已跳过`);
      continue;
    }
    if (!type) {
      warnings.push(`第 ${i + 1} 行类型无法识别，已跳过`);
      continue;
    }
    const raw = cellAt(row, '值');
    const value = coerceValue(type, raw);
    if (value === null) {
      warnings.push(`第 ${i + 1} 行 ${variableName} 的值“${raw}”对不上${variableTypeLabel(type)}，已跳过`);
      continue;
    }
    let entry = collections.get(collectionName);
    if (!entry) {
      entry = { names: [], defaultMode: modeName, variables: new Map() };
      collections.set(collectionName, entry);
    }
    if (!entry.names.includes(modeName)) entry.names.push(modeName);
    let variable = entry.variables.get(variableName);
    if (!variable) {
      variable = { type, values: {} };
      entry.variables.set(variableName, variable);
    }
    if (variable.type !== type) {
      warnings.push(`第 ${i + 1} 行变量 ${variableName} 的类型与前面不一致，已跳过`);
      continue;
    }
    variable.values[modeName] = String(value);
    const alias = cellAt(row, '引用');
    if (alias) variable.alias = alias;
  }
  return {
    collections: [...collections.entries()].map(([name, entry]) => ({
      name,
      modes: entry.names,
      defaultMode: entry.defaultMode,
      variables: [...entry.variables.entries()].map(([variableName, variable]) => ({
        name: variableName,
        type: variable.type,
        alias: variable.alias,
        values: Object.fromEntries(
          Object.entries(variable.values).map(([mode, value]) => [mode, coerceValue(variable.type, value)]),
        ) as Record<string, string | number | boolean>,
      })),
    })),
    warnings,
  };
}

function parseJson(text: string): VariableImport {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`JSON 解析失败：${error instanceof Error ? error.message : String(error)}`);
  }
  const root = asRecord(value);
  if (!root || !Array.isArray(root.collections)) throw new Error('文件里没有 collections 数组');
  const warnings: string[] = [];
  const collections: ImportedCollection[] = [];
  for (const raw of root.collections) {
    const collection = asRecord(raw);
    if (!collection || typeof collection.name !== 'string' || !collection.name.trim()) {
      warnings.push('有一个集合缺少 name，已跳过');
      continue;
    }
    const modes = Array.isArray(collection.modes)
      ? collection.modes.filter((mode): mode is string => typeof mode === 'string' && mode.trim() !== '').map((mode) => mode.trim())
      : [];
    const modeNames = modes.length ? modes : ['默认'];
    const defaultMode = typeof collection.default === 'string' && modeNames.includes(collection.default) ? collection.default : modeNames[0];
    const variables: ImportedVariable[] = [];
    if (Array.isArray(collection.variables)) {
      for (const rawVariable of collection.variables) {
        const variable = asRecord(rawVariable);
        if (!variable || typeof variable.name !== 'string' || !variable.name.trim()) {
          warnings.push(`集合 ${collection.name} 里有变量缺少 name，已跳过`);
          continue;
        }
        const type = parseType(variable.type);
        if (!type) {
          warnings.push(`变量 ${variable.name} 的类型无法识别，已跳过`);
          continue;
        }
        const values = asRecord(variable.values) ?? {};
        const collected: Record<string, string | number | boolean> = {};
        for (const mode of modeNames) {
          const coerced = coerceValue(type, values[mode]);
          if (coerced === null) {
            warnings.push(`变量 ${variable.name} 的 ${mode} 值无效，用默认值填充`);
            collected[mode] = defaultValueForType(type);
          } else {
            collected[mode] = coerced;
          }
        }
        variables.push({
          name: variable.name.trim(),
          type,
          values: collected,
          alias: typeof variable.alias === 'string' && variable.alias.trim() ? variable.alias.trim() : undefined,
        });
      }
    }
    collections.push({ name: collection.name.trim(), modes: modeNames, defaultMode, variables });
  }
  return { collections, warnings };
}

/** 按扩展名挑解析器；.csv 走 CSV，其余按 JSON。 */
export function parseVariableFile(text: string, fileName: string): VariableImport {
  return /\.csv$/i.test(fileName) ? parseCsv(text) : parseJson(text);
}

/**
 * 把导入数据合并进文档：同名集合合并 Mode 与变量，同名变量按名字覆盖值。
 * id 由调用方注入，保证和编辑器其它新建节点同一套生成规则。
 */
export function applyVariableImport(
  doc: GromaDoc,
  data: VariableImport,
  makeId: (prefix: 'collection' | 'mode' | 'var') => string,
): VariableImportResult {
  const variables: Record<string, VariableCollection> = { ...(doc.variables ?? {}) };
  const variableModes = { ...(doc.variableModes ?? {}) };
  const warnings = [...data.warnings];
  let collectionsCreated = 0;
  let collectionsMerged = 0;
  let variablesWritten = 0;
  let variablesSkipped = 0;

  const byName = new Map(Object.values(variables).map((collection) => [collection.name, collection]));

  for (const imported of data.collections) {
    let collection = byName.get(imported.name) ?? null;
    if (collection) {
      collectionsMerged += 1;
    } else {
      const id = makeId('collection');
      const modeNames = imported.modes.length ? imported.modes : ['默认'];
      const modes = modeNames.map((name) => ({ id: makeId('mode'), name }));
      const defaultMode = modes.find((mode) => mode.name === (imported.defaultMode ?? modeNames[0])) ?? modes[0];
      collection = { id, name: imported.name, modes, defaultModeId: defaultMode.id, variables: {} };
      variables[id] = collection;
      variableModes[id] = defaultMode.id;
      byName.set(imported.name, collection);
      collectionsCreated += 1;
    }

    // 新 Mode：补到集合里，已存在的变量先拿当前 Mode 的值兜底。
    for (const modeName of imported.modes) {
      if (collection.modes.some((mode) => mode.name === modeName)) continue;
      if (collection.modes.length >= 16) {
        warnings.push(`集合 ${collection.name} 的 Mode 已达上限 16，忽略 ${modeName}`);
        continue;
      }
      const modeId = makeId('mode');
      const fallbackMode = activeModeId(doc, collection);
      const nextVariables: Record<string, Variable> = {};
      for (const variable of Object.values(collection.variables)) {
        nextVariables[variable.id] = {
          ...variable,
          values: { ...variable.values, [modeId]: variable.values[fallbackMode] ?? defaultValueForType(variable.type) },
        };
      }
      collection = {
        ...collection,
        modes: [...collection.modes, { id: modeId, name: modeName }],
        variables: { ...collection.variables, ...nextVariables },
      };
      variables[collection.id] = collection;
    }

    for (const importedVariable of imported.variables) {
      const existing: Variable | undefined = Object.values(collection.variables).find((variable) => variable.name === importedVariable.name);
      if (existing && existing.type !== importedVariable.type) {
        warnings.push(`集合 ${collection.name} 的 ${importedVariable.name} 类型是${variableTypeLabel(existing.type)}，与文件里的${variableTypeLabel(importedVariable.type)}不一致，已跳过`);
        variablesSkipped += 1;
        continue;
      }
      const values: Record<string, string | number | boolean> = existing ? { ...existing.values } : {};
      for (const mode of collection.modes) {
        const importedValue = importedVariable.values[mode.name];
        values[mode.id] = importedValue === undefined ? defaultValueForType(importedVariable.type) : importedValue;
      }
      const id: string = existing?.id ?? makeId('var');
      const nextVariable: Variable = {
        id,
        name: importedVariable.name,
        type: importedVariable.type,
        collectionId: collection.id,
        values,
      };
      collection = { ...collection, variables: { ...collection.variables, [id]: nextVariable } };
      variables[collection.id] = collection;
      byName.set(collection.name, collection);
      variablesWritten += 1;
    }
  }

  // 引用最后解析：“集合/变量”，目标必须同类型且存在。
  for (const imported of data.collections) {
    let collection = byName.get(imported.name);
    if (!collection) continue;
    for (const importedVariable of imported.variables) {
      if (!importedVariable.alias) continue;
      const [ownerName, targetName] = importedVariable.alias.split('/');
      const owner = byName.get(ownerName?.trim() ?? '');
      const target = owner ? Object.values(owner.variables).find((variable) => variable.name === targetName?.trim()) : undefined;
      const current: Variable | undefined = Object.values(collection.variables).find((variable) => variable.name === importedVariable.name);
      if (!target || !current) {
        warnings.push(`引用 ${importedVariable.alias} 找不到目标，${importedVariable.name} 保持独立值`);
        continue;
      }
      if (target.type !== current.type || target.id === current.id) {
        warnings.push(`引用 ${importedVariable.alias} 类型不一致或指向自己，${importedVariable.name} 保持独立值`);
        continue;
      }
      collection = {
        ...collection,
        variables: { ...collection.variables, [current.id]: { ...current, alias: target.id } },
      };
      variables[collection.id] = collection;
      byName.set(collection.name, collection);
    }
  }

  return {
    doc: { ...doc, variables, variableModes },
    collectionsCreated,
    collectionsMerged,
    variablesWritten,
    variablesSkipped,
    warnings,
  };
}


