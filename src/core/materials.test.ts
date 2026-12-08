import { describe, expect, it } from 'vitest';
import {
  MATERIAL_PRESET_DEFINITIONS,
  MAX_MATERIAL_LAYERS,
  activeMaterials,
  cloneMaterialLayers,
  createMaterialLayer,
  createMaterialPreset,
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
