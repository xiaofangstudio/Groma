import { describe, expect, it } from 'vitest';
import {
  GLASS_FEATHER_PRESETS,
  MATERIAL_PRESET_DEFINITIONS,
  MAX_MATERIAL_LAYERS,
  activeMaterials,
  cloneMaterialLayers,
  createMaterialLayer,
  createMaterialPreset,
  glassFeather,
  materialDefinition,
} from './materials';

describe('画布材质层', () => {
  it('八种内置材质都能创建出合法层', () => {
    for (const definition of MATERIAL_PRESET_DEFINITIONS) {
      const layer = createMaterialLayer(definition.kind);
      expect(layer.kind).toBe(definition.kind);
      expect(layer.name).toBe(definition.label);
      expect(layer.opacity).toBeGreaterThan(0);
      expect(layer.opacity).toBeLessThanOrEqual(1);
      expect(layer.depth).toBeGreaterThanOrEqual(0);
      expect(layer.depth).toBeLessThanOrEqual(80);
      expect(layer.scale).toBeGreaterThan(0);
    }
  });

  it('预设只保存外观栈，克隆时 id 全部换新', () => {
    const layers = [createMaterialLayer('liquid-glass'), createMaterialLayer('holographic-foil')];
    const preset = createMaterialPreset('玻璃叠箔', layers);
    expect(preset.name).toBe('玻璃叠箔');
    expect(preset.layers).toHaveLength(2);
    expect(preset.layers[0].id).not.toBe(layers[0].id);
    expect(preset.layers.map((layer) => layer.kind)).toEqual(['liquid-glass', 'holographic-foil']);
  });

  it('克隆不会串到原层，且最多 12 层', () => {
    const base = createMaterialLayer('liquid-glass');
    const cloned = cloneMaterialLayers([base, base, base]);
    expect(new Set(cloned.map((layer) => layer.id)).size).toBe(3);
    cloned[0].opacity = 0.2;
    expect(base.opacity).toBe(1);
    expect(MAX_MATERIAL_LAYERS).toBe(12);
  });

  it('隐藏层不参与渲染', () => {
    const visible = createMaterialLayer('frosted-acrylic');
    const hidden = createMaterialLayer('neon-tube');
    hidden.visible = false;
    expect(activeMaterials({ appearanceStack: [visible, hidden] })).toHaveLength(1);
    expect(materialDefinition('neon-tube').label).toBe('霓虹灯管');
  });
});

describe('液态玻璃的深色羽化', () => {
  it('新层默认走偏透档，三档预设都在合法区间', () => {
    const layer = createMaterialLayer('liquid-glass');
    expect(glassFeather(layer)).toEqual({ start: 1, floor: 0.18, anchor: 0.06, spread: 0.62, gamma: 2 });
    for (const preset of GLASS_FEATHER_PRESETS) {
      expect(preset.start).toBeGreaterThanOrEqual(0);
      expect(preset.start).toBeLessThanOrEqual(1);
      expect(preset.floor).toBeGreaterThanOrEqual(0);
      expect(preset.floor).toBeLessThanOrEqual(0.55);
      expect(preset.anchor + preset.spread).toBeLessThanOrEqual(1.0001);
      expect(preset.gamma).toBeGreaterThanOrEqual(0.6);
      expect(preset.gamma).toBeLessThanOrEqual(3);
    }
  });

  it('缺字段的老层回落到默认值，不崩也不出 NaN', () => {
    expect(glassFeather({})).toEqual({ start: 1, floor: 0.18, anchor: 0.06, spread: 0.62, gamma: 2 });
  });

  it('越界值被收进区间，锚定加羽化永不超 100%', () => {
    const clamped = glassFeather({ featherStart: 3, featherFloor: -1, featherAnchor: 0.8, featherSpread: 0.9, featherGamma: 9 });
    expect(clamped.start).toBe(1);
    expect(clamped.floor).toBe(0);
    expect(clamped.anchor).toBe(0.8);
    expect(clamped.spread).toBeCloseTo(0.2, 5);
    expect(clamped.gamma).toBe(3);
  });

  it('各档预设的锚定与羽化确实拉开差别', () => {
    const byId = new Map(GLASS_FEATHER_PRESETS.map((preset) => [preset.id, preset]));
    const clear = byId.get('clear')!;
    const dark = byId.get('dark')!;
    const none = byId.get('none')!;
    expect(dark.anchor).toBeGreaterThan(clear.anchor);
    expect(dark.spread).toBeLessThan(clear.spread);
    expect(none.start).toBe(0);
    expect(glassFeather({ featherAnchor: dark.anchor, featherSpread: dark.spread }).anchor).toBeCloseTo(0.7, 5);
  });
});
