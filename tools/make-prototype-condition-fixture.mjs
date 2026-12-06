import fs from 'node:fs';

const root = 'C:/Users/ASUS/Documents/Groma/原型条件验收.groma';
fs.mkdirSync(`${root}/assets`, { recursive: true });
fs.mkdirSync(`${root}/exports`, { recursive: true });
fs.mkdirSync(`${root}/snapshots`, { recursive: true });
const now = Date.now();
fs.writeFileSync(
  `${root}/project.json`,
  JSON.stringify({ format: 'groma', formatVersion: 1, name: '原型条件验收', createdAt: now, updatedAt: now }, null, 2),
);

const font = '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif';
const base = (id, type, name, parentId, x, y, w, h) => ({
  id,
  type,
  name,
  parentId,
  children: [],
  x,
  y,
  w,
  h,
  rotation: 0,
  opacity: 1,
  visible: true,
  locked: false,
  clipContent: false,
  fills: [],
  strokes: [],
  cornerRadius: 0,
});
const text = (id, name, parentId, x, y, w, h, value, size, weight, color) => ({
  ...base(id, 'text', name, parentId, x, y, w, h),
  fills: [{ type: 'solid', color, opacity: 1 }],
  fontSize: size,
  fontWeight: weight,
  fontFamily: font,
  lineHeight: 1.5,
  align: 'left',
  letterSpacing: 0,
  text: value,
  textAutoResize: 'fixed',
});
const frameA = {
  ...base('frame-a', 'frame', '访客首页', 'root', 0, 0, 420, 380),
  children: ['title-a', 'body-a', 'track', 'bar', 'btn-open', 'open-label', 'btn-upgrade', 'upgrade-label', 'hint'],
  clipContent: true,
  fills: [{ type: 'solid', color: '#F8FAFC', opacity: 1 }],
  cornerRadius: 24,
};
const frameB = {
  ...base('frame-b', 'frame', '会员内容', 'root', 500, 0, 420, 380),
  children: ['title-b', 'body-b', 'badge', 'badge-label'],
  clipContent: true,
  fills: [{ type: 'solid', color: '#ECFDF5', opacity: 1 }],
  cornerRadius: 24,
};
const frameC = {
  ...base('frame-c', 'frame', '条件未通过', 'root', 1000, 0, 420, 380),
  children: ['title-c', 'body-c', 'btn-retry', 'retry-label'],
  clipContent: true,
  fills: [{ type: 'solid', color: '#FFF7ED', opacity: 1 }],
  cornerRadius: 24,
};
const track = {
  ...base('track', 'rect', '进度轨道', 'frame-a', 32, 190, 180, 10),
  fills: [{ type: 'solid', color: '#E2E8F0', opacity: 1 }],
  cornerRadius: 5,
};
const bar = {
  ...base('bar', 'rect', '成长条', 'frame-a', 32, 190, 180, 10),
  fills: [{ type: 'solid', color: '#22C55E', opacity: 1 }],
  cornerRadius: 5,
  opacity: 0,
  variableBindings: { opacity: 'step' },
};
const btnOpen = {
  ...base('btn-open', 'rect', '打开会员内容', 'frame-a', 32, 222, 200, 48),
  fills: [{ type: 'solid', color: '#2563EB', opacity: 1 }],
  cornerRadius: 12,
  prototype: {
    targetId: 'frame-b',
    action: 'navigate',
    trigger: 'click',
    transition: 'smart',
    conditionVariableId: 'step',
    conditionOperator: 'greater',
    conditionValue: 100,
    elseTargetId: 'frame-c',
  },
};
const openLabel = text('open-label', '打开会员内容文字', 'frame-a', 56, 234, 152, 24, '打开会员内容', 15, 600, '#FFFFFF');
openLabel.prototype = { ...btnOpen.prototype };
const btnUpgrade = {
  ...base('btn-upgrade', 'rect', '模拟开通会员', 'frame-a', 32, 286, 200, 44),
  fills: [{ type: 'solid', color: '#FFFFFF', opacity: 1 }],
  strokes: [{ color: '#CBD5E1', width: 1, opacity: 1, align: 'inside', dash: [], cap: 'butt', join: 'miter' }],
  cornerRadius: 12,
  prototype: {
    targetId: '',
    action: 'set-variable',
    trigger: 'click',
    variableId: 'step',
    variableValue: 140,
  },
};
const upgradeLabel = text('upgrade-label', '模拟开通文字', 'frame-a', 56, 298, 152, 20, '模拟开通会员 +140', 13, 500, '#475569');
upgradeLabel.prototype = { ...btnUpgrade.prototype };
const btnRetry = {
  ...base('btn-retry', 'rect', '返回重试', 'frame-c', 32, 200, 160, 44),
  fills: [{ type: 'solid', color: '#EA580C', opacity: 1 }],
  cornerRadius: 12,
  prototype: { targetId: 'frame-a', action: 'navigate', trigger: 'click', transition: 'dissolve' },
};
const retryLabel = text('retry-label', '返回重试文字', 'frame-c', 60, 212, 104, 20, '返回重试', 14, 600, '#FFFFFF');
retryLabel.prototype = { ...btnRetry.prototype };
const badge = {
  ...base('badge', 'rect', '会员徽章', 'frame-b', 32, 120, 128, 40),
  fills: [{ type: 'solid', color: '#10B981', opacity: 1 }],
  cornerRadius: 20,
};
const badgeLabel = text('badge-label', '会员徽章文字', 'frame-b', 52, 130, 88, 20, 'MEMBER', 12, 700, '#FFFFFF');

const scene = {
  version: 1,
  name: '原型条件验收',
  pages: [{ id: 'page-1', name: '页面 1', rootId: 'root', background: '#E9E8E4', guides: [] }],
  nodes: {
    root: {
      ...base('root', 'page', '页面 1', null, 0, 0, 0, 0),
      children: ['frame-a', 'frame-b', 'frame-c'],
      clipContent: false,
    },
    'frame-a': frameA,
    'frame-b': frameB,
    'frame-c': frameC,
    'title-a': text('title-a', '访客标题', 'frame-a', 32, 32, 340, 40, '会员中心', 28, 700, '#0F172A'),
    'body-a': text('body-a', '访客说明', 'frame-a', 32, 84, 340, 72, '当前是访客状态。成长值到 100 后，才能打开会员内容。', 15, 400, '#475569'),
    track,
    bar,
    'btn-open': btnOpen,
    'open-label': openLabel,
    'btn-upgrade': btnUpgrade,
    'upgrade-label': upgradeLabel,
    hint: text('hint', '提示', 'frame-a', 32, 344, 340, 16, '条件阈值：成长值 > 100', 12, 500, '#94A3B8'),
    'title-b': text('title-b', '会员标题', 'frame-b', 32, 32, 340, 40, '欢迎回来', 28, 700, '#064E3B'),
    'body-b': text('body-b', '会员说明', 'frame-b', 32, 84, 340, 28, '条件通过，已进入会员内容。', 15, 400, '#047857'),
    badge,
    'badge-label': badgeLabel,
    'title-c': text('title-c', '未通过标题', 'frame-c', 32, 32, 340, 40, '条件未通过', 28, 700, '#9A3412'),
    'body-c': text('body-c', '未通过说明', 'frame-c', 32, 84, 340, 72, '成长值还没到 100。先回去模拟开通会员，再点打开会员内容。', 15, 400, '#9A3412'),
    'btn-retry': btnRetry,
    'retry-label': retryLabel,
  },
  variables: {
    membership: {
      id: 'membership',
      name: '会员',
      modes: [{ id: 'mode-1', name: '默认' }],
      defaultModeId: 'mode-1',
      variables: {
        step: {
          id: 'step',
          name: '成长值',
          type: 'number',
          collectionId: 'membership',
          values: { 'mode-1': 0 },
        },
      },
    },
  },
  variableModes: { membership: 'mode-1' },
  assets: {},
};
fs.writeFileSync(`${root}/scene.json`, JSON.stringify(scene));
console.log('fixture written', root);
