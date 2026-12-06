import { describe, expect, it } from 'vitest';
import { parseCodeConnectSource } from './codeConnectSource';
import type { ComponentProperty } from './types';

function props(): ComponentProperty[] {
  return [
    { id: 'p1', name: '标签', type: 'text', path: '0', defaultValue: '按钮' },
    { id: 'p2', name: '色调', type: 'text', path: '1', defaultValue: 'primary' },
    { id: 'p3', name: '禁用', type: 'boolean', path: '2', defaultValue: false },
    { id: 'p4', name: '数量', type: 'numeric', path: '3', defaultValue: 1 },
  ];
}

describe('Code Connect 源文件解析', () => {
  it('React：识别导出组件、Props 类型并生成属性占位符', () => {
    const source = `
      import type { ReactNode } from 'react';
      interface PrimaryButtonProps {
        label: string;
        tone?: 'primary' | 'secondary';
        disabled?: boolean;
        count?: number;
      }
      export function PrimaryButton({ label, tone, disabled, count }: PrimaryButtonProps) {
        return <button disabled={disabled}>{label}</button>;
      }
    `;
    const parsed = parseCodeConnectSource('PrimaryButton.tsx', source, props());
    expect(parsed.framework).toBe('react');
    expect(parsed.componentName).toBe('PrimaryButton');
    expect(parsed.props.map((prop) => prop.name)).toEqual(['label', 'tone', 'disabled', 'count']);
    expect(parsed.template).toBe(
      '<PrimaryButton label="{{标签}}" tone="{{色调}}" disabled={{{禁用}}} count={{{数量}}} />',
    );
    expect(parsed.unmatched).toEqual([]);
  });

  it('Vue：识别 defineProps 与 defineOptions 名称', () => {
    const source = `
      <script setup lang="ts">
      defineOptions({ name: 'PrimaryButton' });
      defineProps<{ label: string; disabled?: boolean; count?: number }>();
      </script>
    `;
    const parsed = parseCodeConnectSource('PrimaryButton.vue', source, props());
    expect(parsed.framework).toBe('vue');
    expect(parsed.componentName).toBe('PrimaryButton');
    expect(parsed.template).toBe(
      '<PrimaryButton label="{{标签}}" :disabled="{{禁用}}" :count="{{数量}}" />',
    );
  });

  it('SwiftUI：识别 View 结构体和 Swift 类型', () => {
    const source = `
      struct PrimaryButton: View {
        let label: String
        var disabled: Bool = false
        var count: Int = 1
        var body: some View { Text(label) }
      }
    `;
    const parsed = parseCodeConnectSource('PrimaryButton.swift', source, props());
    expect(parsed.framework).toBe('swiftui');
    expect(parsed.componentName).toBe('PrimaryButton');
    expect(parsed.template).toBe(
      '<PrimaryButton label: "{{标签}}" disabled: {{禁用}} count: {{数量}} />',
    );
    expect(parsed.props.map((prop) => prop.name)).not.toContain('body');
  });

  it('同名与未知属性：保留可匹配项并给出未匹配提示', () => {
    const source = `
      interface Props { label: string; icon: React.ReactNode }
      export default function FancyButton({ label, icon }: Props) { return null; }
    `;
    const parsed = parseCodeConnectSource('FancyButton.tsx', source, [
      ...props(),
      { id: 'p5', name: '图标', type: 'swap', path: '4', defaultValue: '' },
      { id: 'p6', name: '额外', type: 'text', path: '5', defaultValue: '' },
    ]);
    expect(parsed.componentName).toBe('FancyButton');
    expect(parsed.matched.map((item) => [item.property, item.source])).toContainEqual(['图标', 'icon']);
    expect(parsed.unmatched).toContain('额外');
    expect(parsed.warning).toContain('额外');
  });

  it('未知扩展名按内容推断，空文件给出兜底模板', () => {
    expect(parseCodeConnectSource('component.txt', 'struct Card: View { let title: String }', []).framework).toBe('swiftui');
    const empty = parseCodeConnectSource('Card.tsx', '', []);
    expect(empty.componentName).toBe('Card');
    expect(empty.template).toBe('<Card />');
    expect(empty.warning).toBe('源文件是空的');
  });
});
