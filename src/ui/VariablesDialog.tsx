import { useEffect, useRef, useState } from 'react';
import { editor, useEditor } from '../state/editor';
import { activeModeId, canAliasVariable, variableById, variableCollections, variableTypeLabel, variableValue } from '../core/variables';
import { buildVariableExportCsv, buildVariableExportJson, parseVariableFile } from '../core/variablePort';
import { exportTextFile } from '../io/project';
import type { VariableType } from '../core/types';
import { ColorPopover } from './ColorPicker';
import { FloatingWindow } from './FloatingWindow';

const VARIABLE_TYPES: VariableType[] = ['color', 'number', 'string', 'boolean'];

export function VariablesDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor();
  const collections = variableCollections(s.doc);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newVarName, setNewVarName] = useState('');
  const [newVarType, setNewVarType] = useState<VariableType>('color');
  const [newModeName, setNewModeName] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [editingVar, setEditingVar] = useState<{ id: string; value: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [picker, setPicker] = useState<{ rect: DOMRect; collectionId: string; variableId: string } | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const collection = (selectedId ? s.doc.variables?.[selectedId] : null) ?? collections[0] ?? null;
  const activeMode = collection ? activeModeId(s.doc, collection) : '';
  const allVariables = collections.flatMap((item) => Object.values(item.variables));

  useEffect(() => {
    if (!collection && selectedId) setSelectedId(null);
  }, [collection, selectedId]);

  useEffect(() => {
    setCollectionName(collection?.name ?? '');
    setConfirmDelete(false);
    setEditingVar(null);
  }, [collection?.id, collection?.name]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    // 捕获阶段：先于画布的全局快捷键处理，避免被选区清理逻辑吞掉
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  function createCollection() {
    const id = editor.createVariableCollection(`主题 ${collections.length + 1}`);
    setSelectedId(id);
  }

  function addMode() {
    if (!collection) return;
    const id = editor.addVariableMode(collection.id, newModeName);
    if (id) setNewModeName('');
  }

  function addVariable() {
    if (!collection) return;
    const id = editor.addVariable(collection.id, newVarName, newVarType);
    if (id) {
      setNewVarName('');
      setNewVarType('color');
    }
  }

  function commitCollectionName() {
    if (!collection) return;
    if (!editor.renameVariableCollection(collection.id, collectionName)) setCollectionName(collection.name);
  }

  function deleteCollection() {
    if (!collection) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    const id = collection.id;
    if (editor.deleteVariableCollection(id)) setSelectedId(null);
  }

  function commitVariableName() {
    if (!collection || !editingVar) return;
    editor.renameVariable(collection.id, editingVar.id, editingVar.value);
    setEditingVar(null);
  }

  async function exportVariables(format: 'json' | 'csv') {
    if (!s.projectId) {
      setNotice({ kind: 'warn', text: '先保存工程，变量才能导出到工程 exports' });
      return;
    }
    try {
      const payload = format === 'json' ? buildVariableExportJson(s.doc) : buildVariableExportCsv(s.doc);
      const path = await exportTextFile(s.projectId, `变量-${collections.length}个集合`, format, payload);
      setNotice({ kind: 'ok', text: `已导出 ${format.toUpperCase()} · ${path}` });
    } catch (error) {
      setNotice({ kind: 'warn', text: `导出失败：${error instanceof Error ? error.message : String(error)}` });
    }
  }

  async function importFile(file: File) {
    try {
      const text = await file.text();
      const data = parseVariableFile(text, file.name);
      if (data.collections.length === 0) {
        setNotice({ kind: 'warn', text: '文件里没有可导入的集合' });
        return;
      }
      const result = editor.importVariables(data);
      const head = `已导入 ${result.collectionsCreated} 新集合 / 合并 ${result.collectionsMerged} 集合 / 写入 ${result.variablesWritten} 变量`;
      const warn = result.warnings.length ? ` · ${result.warnings.length} 条跳过或降级，见下方提示` : '';
      setNotice({
        kind: result.warnings.length ? 'warn' : 'ok',
        text: `${head}${warn}${result.warnings[0] ? `（${result.warnings[0]}）` : ''}`,
      });
    } catch (error) {
      setNotice({ kind: 'warn', text: `导入失败：${error instanceof Error ? error.message : String(error)}` });
    }
  }

  return (
    <FloatingWindow
      storageKey="groma.window.variables"
      title="变量"
      subtitle="集合、Mode 与图层绑定；切换 Mode 会刷新已绑定属性。"
      onClose={onClose}
      defaultSize={{ w: 760, h: 520 }}
      minSize={{ w: 720, h: 340 }}
      cascade={1}
      actions={
        <>
          <button type="button" className="variables-mini-btn" onClick={() => void exportVariables('json')}>
            导出 JSON
          </button>
          <button type="button" className="variables-mini-btn" onClick={() => void exportVariables('csv')}>
            导出 CSV
          </button>
          <button type="button" className="variables-mini-btn variables-import-btn" onClick={() => fileRef.current?.click()}>
            导入
          </button>
          <input
            ref={fileRef}
            className="variables-file-input"
            type="file"
            accept=".json,.csv,application/json,text/csv"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file) void importFile(file);
            }}
          />
        </>
      }
    >
      <div className="modal-card variables-card" aria-label="变量与 Mode">
        {notice ? (
          <div className={`variables-notice${notice.kind === 'warn' ? ' is-warn' : ''}`} role="status">
            {notice.text}
          </div>
        ) : null}

        <div className="variables-body">
          <aside className="variables-side">
            <div className="variables-side-head">
              <span>集合</span>
              <button type="button" className="variables-mini-btn" onClick={createCollection}>
                + 新建
              </button>
            </div>
            {collections.length === 0 ? (
              <div className="variables-empty">还没有变量集合。先建一个“主题”，再把颜色或数值变量放进去。</div>
            ) : (
              collections.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`variables-collection${item.id === collection?.id ? ' is-active' : ''}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <strong>{item.name}</strong>
                  <span>{item.variables ? `${Object.keys(item.variables).length} 变量 · ${item.modes.length} Mode` : ''}</span>
                </button>
              ))
            )}
          </aside>

          <main className="variables-main">
            {!collection ? (
              <div className="variables-hero">
                <strong>变量是本地工程的，不依赖云端</strong>
                <span>建立集合后才能把填充和圆角绑到变量。</span>
                <button type="button" className="primary-action" onClick={createCollection}>
                  新建变量集合
                </button>
              </div>
            ) : (
              <>
                <div className="variables-main-head">
                  <label className="variables-name-field">
                    <span>集合名称</span>
                    <input
                      className="field-input"
                      value={collectionName}
                      onChange={(e) => setCollectionName(e.currentTarget.value)}
                      onBlur={commitCollectionName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                        if (e.key === 'Escape') {
                          setCollectionName(collection.name);
                          e.currentTarget.blur();
                        }
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    className={`variables-danger-btn${confirmDelete ? ' is-armed' : ''}`}
                    onClick={deleteCollection}
                    onBlur={() => setConfirmDelete(false)}
                  >
                    {confirmDelete ? '再点一次确认' : '删除集合'}
                  </button>
                </div>
                <div className="variables-mode-row">
                  <span className="variables-section-label">Mode</span>
                  <div className="variables-modes" role="group" aria-label="变量 Mode">
                    {collection.modes.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        className={`variables-mode${mode.id === activeMode ? ' is-on' : ''}`}
                        aria-pressed={mode.id === activeMode}
                        onClick={() => editor.setVariableMode(collection.id, mode.id)}
                      >
                        {mode.name}
                      </button>
                    ))}
                  </div>
                  <div className="variables-mode-add">
                    <input
                      className="field-input"
                      value={newModeName}
                      placeholder="新 Mode"
                      onChange={(e) => setNewModeName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') addMode();
                      }}
                    />
                    <button type="button" className="variables-mini-btn" onClick={addMode}>
                      添加
                    </button>
                  </div>
                </div>

                <div className="variables-table">
                  <div className="variables-table-head">
                    <span>变量</span>
                    <span>类型</span>
                    <span>当前值</span>
                    <span>引用</span>
                    <span>绑定</span>
                    <span />
                  </div>
                  {Object.values(collection.variables).length === 0 ? (
                    <div className="variables-empty">这个集合还没有变量。下面新增一个颜色或数值变量。</div>
                  ) : (
                    Object.values(collection.variables).map((variable) => {
                      const value = variable.values[activeMode];
                      const aliasTarget = variable.alias ? variableById(s.doc, variable.alias) : null;
                      const resolved = variable.alias ? variableValue(s.doc, variable.id) : value;
                      const aliasOptions = allVariables.filter(
                        (item) =>
                          item.type === variable.type &&
                          item.id !== variable.id &&
                          canAliasVariable(s.doc, variable.id, item.id),
                      );
                      return (
                        <div className="variables-row" key={variable.id}>
                          {editingVar?.id === variable.id ? (
                            <input
                              className="field-input variables-name-input"
                              autoFocus
                              value={editingVar.value}
                              onChange={(e) => setEditingVar({ id: variable.id, value: e.currentTarget.value })}
                              onBlur={commitVariableName}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') e.currentTarget.blur();
                                if (e.key === 'Escape') setEditingVar(null);
                              }}
                            />
                          ) : (
                            <span
                              className="variables-name"
                              title={`${variable.name}（双击重命名）`}
                              onDoubleClick={() => setEditingVar({ id: variable.id, value: variable.name })}
                            >
                              {variable.name}
                            </span>
                          )}
                          <span className="variables-type">{variableTypeLabel(variable.type)}</span>
                          <span className="variables-value">
                            {variable.alias ? (
                              <span className="variables-alias-value" title={aliasTarget?.name ?? '引用变量不存在'}>
                                → {aliasTarget?.name ?? '缺失'}
                                <code>{String(resolved ?? '')}</code>
                              </span>
                            ) : variable.type === 'color' ? (
                              <span className="variables-color">
                                <button
                                  type="button"
                                  className="color-swatch variables-swatch"
                                  aria-label={`${variable.name} 颜色`}
                                  title="打开取色器"
                                  onClick={(event) =>
                                    setPicker({
                                      rect: event.currentTarget.getBoundingClientRect(),
                                      collectionId: collection.id,
                                      variableId: variable.id,
                                    })
                                  }
                                >
                                  <span
                                    className="color-swatch-fill"
                                    style={{ background: typeof value === 'string' ? value : '#2563EB' }}
                                  />
                                </button>
                                <code>{typeof value === 'string' ? value : ''}</code>
                              </span>
                            ) : variable.type === 'number' ? (
                              <input
                                className="field-input variables-number"
                                type="number"
                                value={typeof value === 'number' ? value : 0}
                                onChange={(e) => editor.setVariableValue(collection.id, variable.id, activeMode, Number(e.currentTarget.value))}
                              />
                            ) : variable.type === 'boolean' ? (
                              <input
                                type="checkbox"
                                checked={Boolean(value)}
                                onChange={(e) => editor.setVariableValue(collection.id, variable.id, activeMode, e.currentTarget.checked)}
                              />
                            ) : (
                              <input
                                className="field-input"
                                value={typeof value === 'string' ? value : ''}
                                onChange={(e) => editor.setVariableValue(collection.id, variable.id, activeMode, e.currentTarget.value)}
                              />
                            )}
                          </span>
                          <span className="variables-alias">
                            <select
                              className="field-select variables-alias-select"
                              value={variable.alias ?? ''}
                              aria-label={`${variable.name} 引用`}
                              onChange={(e) => editor.setVariableAlias(collection.id, variable.id, e.currentTarget.value || null)}
                            >
                              <option value="">独立值</option>
                              {aliasOptions.map((item) => {
                                const owner = collections.find((entry) => entry.id === item.collectionId);
                                return (
                                  <option key={item.id} value={item.id}>
                                    {owner?.name ?? '集合'} / {item.name}
                                  </option>
                                );
                              })}
                            </select>
                          </span>
                          <span className="variables-bind-note">
                            {variable.type === 'color'
                              ? '填充/描边'
                              : variable.type === 'number'
                                ? '数值'
                                : variable.type === 'string'
                                  ? '文本内容'
                                  : '可见性'}
                          </span>
                          <button
                            type="button"
                            className="variables-row-delete"
                            title="删除变量"
                            aria-label={`删除变量 ${variable.name}`}
                            onClick={() => editor.deleteVariable(collection.id, variable.id)}
                          >
                            ×
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="variables-add-row">
                  <input
                    className="field-input"
                    value={newVarName}
                    placeholder="变量名，例如 主色 / 卡片圆角"
                    onChange={(e) => setNewVarName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') addVariable();
                    }}
                  />
                  <select
                    className="field-select"
                    value={newVarType}
                    aria-label="变量类型"
                    onChange={(e) => setNewVarType(e.currentTarget.value as VariableType)}
                  >
                    {VARIABLE_TYPES.map((type) => (
                      <option key={type} value={type}>{variableTypeLabel(type)}</option>
                    ))}
                  </select>
                  <button type="button" className="primary-action" onClick={addVariable} disabled={!newVarName.trim()}>
                    新增变量
                  </button>
                </div>
              </>
            )}
          </main>
        </div>

        <div className="variables-foot">
          <span>颜色绑填充/描边，数值绑圆角/间距/字号/透明度，文本绑文本内容，布尔绑图层可见性；双击变量名可重命名。</span>
          <span className="variables-foot-count">{collections.length} 集合</span>
        </div>
      </div>
      {picker ? (
        <ColorPopover
          anchor={picker.rect}
          color={(() => {
            const col = s.doc.variables?.[picker.collectionId];
            const raw = col ? variableValue(s.doc, picker.variableId, activeModeId(s.doc, col)) : null;
            return typeof raw === 'string' ? raw : '#2563EB';
          })()}
          onCommit={(hex) => {
            const col = s.doc.variables?.[picker.collectionId];
            if (!col) return;
            editor.setVariableValue(picker.collectionId, picker.variableId, activeModeId(s.doc, col), hex);
          }}
          onClose={() => setPicker(null)}
        />
      ) : null}
    </FloatingWindow>
  );
}
