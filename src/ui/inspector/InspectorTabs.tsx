import { createContext, useContext, type ComponentType, type ReactNode } from 'react';
import {
  IconBraces,
  IconCode,
  IconComponent,
  IconMaterial,
  IconPlay,
  IconSliders,
} from '../icons';

export type InspectorTab = 'design' | 'component' | 'prototype' | 'styles' | 'variables' | 'deliver';

export interface InspectorTabMeta {
  id: InspectorTab;
  label: string;
  hint: string;
  icon: ComponentType<{ size?: number }>;
}

export const INSPECTOR_TABS: readonly InspectorTabMeta[] = [
  { id: 'design', label: '设计', hint: '设计 · 布局、外观与内容', icon: IconSliders },
  { id: 'component', label: '组件', hint: '组件 · 主组件、变体与实例', icon: IconComponent },
  { id: 'prototype', label: '原型', hint: '原型 · 交互、滚动与转场', icon: IconPlay },
  { id: 'styles', label: '样式', hint: '样式 · 命名样式、材质与效果', icon: IconMaterial },
  { id: 'variables', label: '变量', hint: '变量 · 集合、Mode 与绑定', icon: IconBraces },
  { id: 'deliver', label: '交付', hint: '交付 · CSS、标注与导出检查', icon: IconCode },
];

const TAB_EMPTY: Record<InspectorTab, string> = {
  design: '当前选择没有可编辑属性。',
  component: '这个图层还不是主组件或实例。选中主组件、实例或变体集后，这里可以编辑组件属性、变体和实例覆盖。',
  prototype: '还没有原型交互。选中画板或图层后，添加第一个跳转、浮层、滚动或转场。',
  styles: '还没有可用的样式。先在图层上设置填充、描边或效果，再存为命名样式。',
  variables: '工程里还没有变量集合。先在变量管理中新建集合，再回到这里绑定颜色、数值或文本。',
  deliver: '当前没有可交付的检查项。选中图层后，这里会显示 CSS、标注、响应式和约束。',
};

const InspectorTabContext = createContext<InspectorTab>('design');

export function InspectorTabProvider({ tab, children }: { tab: InspectorTab; children: ReactNode }) {
  return <InspectorTabContext.Provider value={tab}>{children}</InspectorTabContext.Provider>;
}

/** 只在当前 Tab 渲染子树；隐藏 Tab 的控件不占键盘焦点，也不参与布局。 */
export function TabPane({ tab, children }: { tab: InspectorTab; children: ReactNode }) {
  const active = useContext(InspectorTabContext);
  return active === tab ? <>{children}</> : null;
}

export function InspectorTabs({ active, onChange }: { active: InspectorTab; onChange: (tab: InspectorTab) => void }) {
  return (
    <div className="inspector-tabs" role="tablist" aria-label="右栏分类">
      {INSPECTOR_TABS.map((item, index) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          className={`inspector-tab${active === item.id ? ' is-active' : ''}`}
          aria-selected={active === item.id}
          tabIndex={active === item.id ? 0 : -1}
          title={`${item.hint}（Alt+${index + 1}）`}
          aria-label={`${item.label}（Alt+${index + 1}）`}
          aria-keyshortcuts={`Alt+${index + 1}`}
          onClick={() => onChange(item.id)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            const delta = event.key === 'ArrowRight' ? 1 : -1;
            const next = INSPECTOR_TABS[(index + delta + INSPECTOR_TABS.length) % INSPECTOR_TABS.length];
            onChange(next.id);
            const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.inspector-tab');
            buttons?.[INSPECTOR_TABS.findIndex((entry) => entry.id === next.id)]?.focus();
          }}
        >
          <item.icon size={15} />
        </button>
      ))}
    </div>
  );
}

export function InspectorEmpty({ tab }: { tab: InspectorTab }) {
  const meta = inspectorTabMeta(tab);
  return (
    <section className="ins-section inspector-empty">
      <div className="ins-title-row">
        <h3 className="ins-title">{meta.label}</h3>
        <span className="style-count">空</span>
      </div>
      <div className="inspector-empty-icon"><meta.icon size={20} /></div>
      <p className="ins-note">{TAB_EMPTY[tab]}</p>
    </section>
  );
}

export function inspectorTabMeta(tab: InspectorTab): InspectorTabMeta {
  return INSPECTOR_TABS.find((item) => item.id === tab) ?? INSPECTOR_TABS[0];
}
