import type { ImageFill } from './imageFill';
import type { ImageAdjust } from './imageAdjust';
import type { CornerRadii } from './corners';
import type { MaterialLayer, MaterialPreset } from './materials';

export type NodeType = 'page' | 'frame' | 'section' | 'rect' | 'ellipse' | 'text' | 'path' | 'image' | 'group' | 'boolean' | 'slice';

export type GuideAxis = 'x' | 'y';

/** 手动参考线：x 是竖线（对齐横坐标），y 是横线。 */
export interface Guide {
  axis: GuideAxis;
  position: number;
  /** 单条参考线颜色；缺省跟随文档 guideColor。 */
  color?: string;
}

export interface PaintStop {
  offset: number;
  color: string;
  opacity: number;
  /** 渐变变量绑定的稳定锚点；普通色标不需要。 */
  id?: string;
}

/** 纯色或线性 / 径向渐变；color 始终保留一个可回退的主色。数组顺序为顶层到最底层。 */
export type Paint =
  | { type: 'solid'; color: string; opacity: number; visible?: boolean }
  | {
      type: 'linear';
      color: string;
      opacity: number;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stops: PaintStop[];
      visible?: boolean;
    }
  | {
      type: 'radial';
      color: string;
      opacity: number;
      cx: number;
      cy: number;
      r: number;
      stops: PaintStop[];
      visible?: boolean;
    }
  | {
      /** 图案平铺：颜色取 foreground，背景色单独铺底。 */
      type: 'pattern';
      color: string;
      opacity: number;
      patternKind: PatternKind;
      patternSize: number;
      patternGap: number;
      patternAngle: number;
      background: string;
      visible?: boolean;
    };

export type PatternKind = 'stripes' | 'dots' | 'grid' | 'checks' | 'diagonal';

export type StrokeCap = 'butt' | 'round' | 'square';
export type StrokeJoin = 'miter' | 'round' | 'bevel';

/** 导入的矢量描边；右侧检查器可编辑颜色、透明度、宽度、虚线、端点与转角。 */
export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'pass-through';

export type StrokeAlign = 'inside' | 'center' | 'outside';

export interface Stroke {
  color: string;
  opacity: number;
  width: number;
  dash: number[];
  cap: StrokeCap;
  join: StrokeJoin;
  /** 多描边栈里的显隐；缺省可见，旧工程不用迁移。 */
  visible?: boolean;
  /** 描边相对轮廓的位置；缺省居中，旧工程保持原样。 */
  align?: StrokeAlign;
  /** 矩形/画板/图片的按边描边；缺省四边全开。 */
  sides?: StrokeSides;
  /** 逐边线宽；缺省每边用 width，0 表示该边不画。 */
  sideWidths?: StrokeSideWidths;
  /** 虚线相位偏移（像素），正数让虚线起点提前。 */
  dashOffset?: number;
  /** 开放路径起点的三角箭头。 */
  startArrow?: boolean;
  /** 开放路径终点的三角箭头。 */
  endArrow?: boolean;
  /** 可变宽描边：沿轮廓弧长的宽度倍率；至少两个 stop，0–1 归一化。 */
  widthProfile?: StrokeWidthStop[];
}

/** 可变宽描边的控制点：ratio 相对基础 width 的倍数。 */
export interface StrokeWidthStop {
  at: number;
  ratio: number;
}

/** 逐边描边线宽，顺序与 StrokeSides 一致。 */
export interface StrokeSideWidths {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** 逐边描边开关：只对矩形类节点生效，椭圆/矢量仍走整圈。 */
export interface StrokeSides {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

export type LayoutGridType = 'columns' | 'rows' | 'grid';

/** 画板布局网格：仅在设计器里作为对齐叠加，不进入导出。 */
export interface LayoutGrid {
  id: string;
  type: LayoutGridType;
  visible: boolean;
  color: string;
  opacity: number;
  /** 列/行数量；grid 类型忽略。 */
  count: number;
  /** 列/行间距。 */
  gutter: number;
  /** 外圈留白。 */
  margin: number;
  /** grid 类型的格子边长。 */
  sectionSize: number;
}

/** 钢笔锚点：x/y 是锚点，in/out 是左右手柄，全部在节点局部坐标。 */
export interface PathAnchor {
  x: number;
  y: number;
  inX: number;
  inY: number;
  outX: number;
  outY: number;
  /** 同一节点内相同 id 的锚点共享位置与手柄；旧数据可没有。 */
  vertexId?: string;
  /** 手绘采样压感 0–1；只用于笔锋宽度，不参与几何。 */
  pressure?: number;
}

/** 一条连续轮廓；同一钢笔节点可有多个轮廓，组成复合矢量路径。 */
export interface PathContour {
  anchors: PathAnchor[];
  closed: boolean;
}

/** 位图资产只存引用；文件本体在工程 assets 目录，scene.json 保持轻量可读。 */
export interface ImageAsset {
  id: string;
  name: string;
  mime: string;
  /** 相对工程根目录的路径，例如 assets/photo-1.png。 */
  file: string;
  w: number;
  h: number;
  bytes: number;
}

/** 图片裁剪使用的归一化源图区域。 */
export interface ImageCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 噪点效果参数；颗粒按 size 像素铺，density 控制覆盖比例。 */
export interface NoiseEffect {
  size: number;
  density: number;
  opacity: number;
  color: string;
  visible: boolean;
}

/** 图层效果：投影、内阴影、整层模糊、背景模糊与噪点。 */
export type Effect =
  | {
      type: 'drop-shadow';
      x: number;
      y: number;
      blur: number;
      /** 阴影外扩（Figma Spread），像素；缺省 0。 */
      spread?: number;
      color: string;
      opacity: number;
      visible: boolean;
    }
  | {
      type: 'inner-shadow';
      x: number;
      y: number;
      blur: number;
      /** 阴影向内扩散，像素；缺省 0。 */
      spread?: number;
      color: string;
      opacity: number;
      visible: boolean;
    }
  | { type: 'layer-blur'; blur: number; visible: boolean }
  | { type: 'background-blur'; blur: number; visible: boolean }
  /** 噪点（Figma Noise）：size 颗粒像素、density 0–1 覆盖率、opacity 0–1、单色颗粒。 */
  | ({ type: 'noise' } & NoiseEffect);

/** 约束：子图层在父画板缩放时如何跟随。 */
export type HorizontalConstraint = 'left' | 'right' | 'center' | 'leftRight' | 'scale';
export type VerticalConstraint = 'top' | 'bottom' | 'center' | 'topBottom' | 'scale';

export interface Constraints {
  horizontal: HorizontalConstraint;
  vertical: VerticalConstraint;
}

/** 画板状态徽标，用于设计交接时标记进度；不影响导出画面。 */
export type FrameStatus = 'ready' | 'progress' | 'review' | 'blocked';

export type LayoutMode = 'horizontal' | 'vertical' | 'grid';export type LayoutAlign = 'start' | 'center' | 'end' | 'stretch';
export type LayoutJustify = 'start' | 'center' | 'end' | 'space-between';

/** 容器自动布局：子层按方向、间距、内边距排列；hug 时主轴包住内容。 */
export interface AutoLayout {
  mode: LayoutMode;
  gap: number;
  padding: { top: number; right: number; bottom: number; left: number };
  align: LayoutAlign;
  justify: LayoutJustify;
  /** 横向布局在固定宽度下自动换行；缺省关闭。 */
  wrap?: boolean;
  /** 换行/网格模式的行间距；缺省沿用 gap。 */
  rowGap?: number;
  /** grid 模式的列数。 */
  gridColumns?: number;
  /** grid 模式的逐列宽；缺省列均分剩余宽度，0 或未填表示弹性列。 */
  gridColumnWidths?: number[];
  /** 旧字段：适应主轴内容；新工程改用 hugWidth / hugHeight。 */
  hug: boolean;
  /** 宽度适应内容；缺省沿用 hug（横向布局时）。 */
  hugWidth?: boolean;
  /** 高度适应内容；缺省沿用 hug（纵向布局时）。 */
  hugHeight?: boolean;
  /** 自动布局尺寸下限，对应 Figma 的 Min width / Min height。 */
  minWidth?: number;
  minHeight?: number;
  /** 自动布局尺寸上限，对应 Figma 的 Max width / Max height。 */
  maxWidth?: number;
  maxHeight?: number;
  /** 画布堆叠顺序：first = 第一个子层压在最上面（只改绘制顺序，不改图层顺序）。 */
  stackOrder?: 'last' | 'first';
}

export type ComponentPropertyType = 'boolean' | 'text' | 'swap' | 'numeric';

/** 数值属性可驱动的字段，对应 Figma 数值变量落在图层上的常见手动手柄。 */
export type ComponentNumericField = 'opacity' | 'cornerRadius' | 'fontSize' | 'rotation';

/** 组件到真实代码的本地映射；模板里用 {{属性名}} 插入实例当前属性。 */
export interface CodeConnect {
  framework: 'react' | 'vue' | 'swiftui' | 'html';
  componentName: string;
  filePath: string;
  template: string;
}

/** Figma 式组件属性：挂在主组件上，按图层路径驱动实例中的显隐、文本、嵌套实例或数值。 */
export interface ComponentProperty {  id: string;
  name: string;
  type: ComponentPropertyType;
  /** 相对主组件根的子索引路径，和 instanceOverrides 使用同一套路径。 */
  path: string;
  defaultValue: boolean | string | number;
  /** 仅 numeric 使用；决定数值落到哪个图层字段。 */
  numericField?: ComponentNumericField;
}

export type StyleKind = 'fill' | 'stroke' | 'effect' | 'text' | 'grid';

export interface TextStyle {
  fontSize: number;
  fontWeight: number;
  fontFamily: string;
  italic: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  letterSpacing: number;
  paragraphSpacing: number;
  listStyle: 'none' | 'bullet' | 'number';
  textDecoration?: 'none' | 'underline' | 'strikethrough';
  letterCase?: 'none' | 'upper' | 'lower' | 'capitalize' | 'smallCaps';
  /** 上标 / 下标：整段文字缩小到 70% 并上下偏移，画布与导出保持一致。 */
  textScript?: 'normal' | 'super' | 'sub';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  hangingPunctuation?: boolean;
  hangingLists?: boolean;
  paragraphIndent?: number;
  listSpacing?: number;
}

type StyleBase = {
  id: string;
  name: string;
};

export type Style =
  | (StyleBase & { kind: 'fill'; fills: Paint[] })
  | (StyleBase & { kind: 'stroke'; strokes: Stroke[] })
  | (StyleBase & { kind: 'effect'; effects: Effect[] })
  | (StyleBase & { kind: 'text'; textStyle: TextStyle })
  | (StyleBase & { kind: 'grid'; layoutGrids: LayoutGrid[] });

export type StyleRefs = Partial<Record<StyleKind, string>>;

export type PrototypeAction = 'navigate' | 'back' | 'open-overlay' | 'swap-overlay' | 'close-overlay' | 'change-variant' | 'scroll-to' | 'set-variable' | 'set-variable-mode';

export type OverlayPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'manual';

/** 浮层设置跟随浮层画板本身（与 Figma 一致：设置落在 overlay 上，不在连接上）。 */
export interface OverlaySettings {
  position: OverlayPosition;
  /** 手动定位偏移，相对当前画板左上角；position 为 manual 时生效。 */
  offsetX?: number;
  offsetY?: number;
  /** 点击浮层外部关闭；缺省关闭。 */
  closeOnClickOutside?: boolean;
  /** 浮层背后的遮罩；缺省无。 */
  background?: 'none' | 'dim' | 'blur';
  /** 遮罩不透明度，0–1，缺省 0.4。 */
  backgroundOpacity?: number;
}

export type PrototypeConditionOperator = 'equals' | 'not-equals' | 'greater' | 'less' | 'is-set' | 'is-not-set';

/** 多分支条件：从上到下取首个满足项；targetId 为空表示继续执行连接上的原动作。 */
export interface PrototypeConditionBranch {
  variableId: string;
  operator?: PrototypeConditionOperator;
  value?: string | number | boolean;
  targetId?: string;
}

export interface PrototypeLink {
  /** 目标画板 id；同文档内生效；back / close-overlay 可留空字符串。 */
  targetId: string;
  /** 动作；缺省导航到目标画板。 */
  action?: PrototypeAction;
  /** 触发方式；缺省点击。after-delay 用 delayMs，mouse-* 对应指针事件。 */
  trigger?: 'click' | 'hover' | 'press' | 'mouse-enter' | 'mouse-leave' | 'mouse-down' | 'mouse-up' | 'after-delay' | 'page-load' | 'drag-left' | 'drag-right' | 'drag-up' | 'drag-down' | 'key';
  /** after-delay 的等待毫秒数；缺省 1000。 */
  delayMs?: number;
  /** key 触发的按键；单个字符、空格或 Enter/ArrowUp 等键名。 */
  keyName?: string;
  /** 转场；缺省瞬时。 */
  transition?: 'instant' | 'dissolve' | 'slide' | 'smart';
  /** 转场时长，毫秒。 */
  duration?: number;
  /** 自定义 cubic-bezier 缓动，四点为 x1,y1,x2,y2；缺省用内置 ease。 */
  easing?: [number, number, number, number];
  /** 滑动方向。 */
  direction?: 'left' | 'right' | 'up' | 'down';
  /** 跳转时沿用目标画板上次的滚动位置；缺省回到顶部。 */
  preserveScroll?: boolean;
  /** 延迟触发的导航到达后自动返回来源画板，形成循环演示。 */
  loop?: boolean;
  /** set-variable：要改写的变量 id；指向别名变量时拒绝执行。 */
  variableId?: string;
  /** set-variable：目标值；按变量类型解析，颜色用 #RRGGBB。 */
  variableValue?: string | number | boolean;
  /** set-variable-mode：要切换的变量集合与 Mode。 */
  variableCollectionId?: string;
  variableModeId?: string;
  /** 条件动作：只有变量满足条件才执行，空 id 表示总是执行。 */
  conditionVariableId?: string;
  conditionOperator?: PrototypeConditionOperator;
  conditionValue?: string | number | boolean;
  /** 多分支条件：优先于单条件；按顺序命中首个满足项。 */
  conditionBranches?: PrototypeConditionBranch[];
  /** 条件不满足时改跳的画板；缺省不执行。 */
  elseTargetId?: string;
}

export type VariableType = 'color' | 'number' | 'string' | 'boolean';

export interface VariableMode {
  id: string;
  name: string;
}

/** 变量值按 Mode id 存；颜色为 #RRGGBB，数值为数字。 */
export interface Variable {
  id: string;
  name: string;
  type: VariableType;
  collectionId: string;
  values: Record<string, string | number | boolean>;
  /** 引用同类型变量：取值沿 alias 链解析到目标变量的当前 Mode。 */
  alias?: string;
}

export interface VariableCollection {
  id: string;
  name: string;
  modes: VariableMode[];
  defaultModeId: string;
  variables: Record<string, Variable>;
}

/** 一期只绑定整层填充首色与四角统一圆角。 */
export interface VariableBindings {
  fill?: string;
  stroke?: string;
  cornerRadius?: string;
  strokeWidth?: string;
  gap?: string;
  padding?: string;
  fontSize?: string;
  lineHeight?: string;
  letterSpacing?: string;
  paragraphSpacing?: string;
  opacity?: string;
  text?: string;
  visible?: string;
  x?: string;
  y?: string;
  w?: string;
  h?: string;
  rotation?: string;
}

/** 实例内部覆盖：键为从实例根到子层的子索引路径，如 "0.1"。 */
export interface InstanceOverride {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  rotation?: number;
  opacity?: number;
  visible?: boolean;
  text?: string;
  fontSize?: number;
  fontWeight?: number;
  fills?: Paint[];
  cornerRadius?: number;
  /** Instance swap 属性：该路径上的嵌套实例改用这个主组件。 */
  swapTo?: string;
}

/** 从本机另一个工程导入的主组件来源；只用于本地更新，不建立在线订阅。 */
export interface LibrarySource {
  projectId: string;
  projectName: string;
  nodeId: string;
  nodeName: string;
  /** 导入时来源组件已发布的版本；0 表示来源尚未发布。 */
  version?: number;
  publishedAt?: string;
  /** 来源样式 id → 本工程样式 id；刷新组件时复用，避免重复副本。 */
  styleMap?: Record<string, string>;
}

/** 主组件发布到本机库时记录的版本；每次发布递增。 */
export interface LibraryPublication {
  version: number;
  publishedAt: string;
  /** 本次发布填写的说明；空说明不落盘。 */
  note?: string;
}

/**
 * 本机库发布历史的一条：版本号、时间、相对上一版的变更摘要，
 * 以及发布当时的节点子树快照（回滚靠它还原，不回滚到工程外）。
 */
export interface LibraryVersion {
  version: number;
  publishedAt: string;
  summary: string;
  /** 发布者手写的说明，与自动摘要并存。 */
  note?: string;
  fingerprint: string;
  snapshot: Record<string, SceneNode>;
}

export interface SceneNode {
  id: string;
  type: NodeType;
  name: string;
  /** 本地标注：只给设计/开发看，不进画布导出与演示。 */
  annotation?: string;
  /** 主组件描述：说明用途、用法与限制；实例只读展示主组件描述。 */
  componentDescription?: string;
  parentId: string | null;
  children: string[];
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  /** 水平翻转：绕自身包围盒中心镜像，可与旋转叠加；缺省不翻转。 */
  flipX?: boolean;
  /** 垂直翻转：绕自身包围盒中心镜像，可与旋转叠加；缺省不翻转。 */
  flipY?: boolean;
  /** 旋转原点：相对自身包围盒的比例（0–1），缺省 0.5/0.5 即中心。 */
  rotationOrigin?: { x: number; y: number };
  opacity: number;
  /** 图层混合模式；缺省正常。 */
  blendMode?: BlendMode;
  visible: boolean;
  locked: boolean;
  clipContent: boolean;
  /** 画板状态徽标；缺省不显示。 */
  frameStatus?: FrameStatus;
  /** 区块标签底色；缺省灰。仅 section 节点使用，不参与导出。 */
  sectionLabelColor?: string;
  /** 区块标题文字；缺省用图层名。 */
  sectionTitle?: string;
  /** 区块标题文字色；缺省按底色自动取黑或白。 */
  sectionLabelTextColor?: string;
  /** 区块标题是否加粗；缺省加粗。 */
  sectionLabelBold?: boolean;
  /** 隐藏区块标题与色板，只保留区块本体。 */
  sectionLabelHidden?: boolean;
  /** 区块标题字号；缺省 12。 */
  sectionLabelSize?: number;
  /** 区块标题前的封面缩略图，引用 GromaDoc.assets 的图片资产。 */
  sectionCoverAssetId?: string;
  /** 父画板缩放时子图层的跟随规则；缺省为左上固定。 */
  constraints?: Constraints;
  /** 容器自动布局；缺省无，手动坐标生效。 */
  layout?: AutoLayout;
  /** 画板布局网格叠加；只影响设计画布，不参与导出。 */
  layoutGrids?: LayoutGrid[];
  /** 在父自动布局中，主轴填满剩余空间（Fill）。 */
  layoutGrow?: boolean;
  /** 开启主轴 Fill 前的固定宽度；关闭 Fill 或父级改为适应主轴时用于回退。 */
  layoutBaseW?: number;
  /** 开启交叉轴 Fill 前的固定高度；关闭 Fill 或父级改为适应交叉轴时用于回退。 */
  layoutBaseH?: number;
  /** 在父自动布局中，交叉轴对齐覆盖；stretch 即交叉轴 Fill。 */
  layoutAlignSelf?: LayoutAlign;
  /** 在父 grid 自动布局中横跨的列数，缺省 1。 */
  layoutColumnSpan?: number;
  /** 自动布局子层定位：缺省随流；absolute 即 Ignore auto layout，保留 x/y 不参与流。 */
  layoutPositioning?: 'auto' | 'absolute';
  /** 画板滚动方向；缺省不滚动。 */
  scrollOverflow?: 'none' | 'vertical' | 'horizontal' | 'both';
  /** 在可滚动父画板中的滚动位置；缺省 Scroll with parent。 */
  scrollPosition?: 'scroll' | 'fixed' | 'sticky';
  /** 该画板是主组件；实例通过 componentOf 指回它。 */
  isComponent?: boolean;
  /** 组件来自本机另一个工程时的来源；导入后仍是本地主组件。 */
  librarySource?: LibrarySource;
  /** 主组件已发布到本机库时的版本记录；只有普通主组件可发布。 */
  libraryPublication?: LibraryPublication;
  /** 发布历史，最新的在前；超出上限由发布逻辑裁剪。 */
  libraryVersions?: LibraryVersion[];
  /** 变体集画板：只装变体主组件，不参与实例。 */
  isVariantSet?: boolean;
  /** 变体主组件所属的变体集 id；实例从主组件推导。 */
  variantSetId?: string;
  /** 变体属性，如 { 状态: '悬停' }；同一变体集内属性名一致。 */
  variantProps?: Record<string, string>;
  /** 实例所属主组件 id；缺省不是实例。 */
  /** 实例在主组件里的来源；子层改动只写 instanceOverrides，不脱离。 */
  componentOf?: string;
  instanceOverrides?: Record<string, InstanceOverride>;
  /** 主组件暴露给实例的属性；仅主组件/变体主组件使用。 */
  componentProperties?: ComponentProperty[];
  /** 主组件的本地 Code Connect 映射；实例只读继承。 */
  codeConnect?: CodeConnect;
  /** 点击热区：触发后跳到同一文档里的目标画板。 */
  prototype?: PrototypeLink;
  /** 图层颜色标签，仅用于图层树辨识。 */
  labelColor?: string;
  /** 顶层画板的流程起点（Figma 的 Flow starting point），可带流程描述。 */
  flowStart?: boolean;
  flowDescription?: string;
  /** 该画板作为浮层出现时的位置与遮罩设置。 */
  overlay?: OverlaySettings;
  /** 已绑定的命名样式；直接改对应属性会解除绑定。 */
  styleRefs?: StyleRefs;
  /** 变量绑定；切换 Mode 时刷新已绑定的字面值。 */
  variableBindings?: VariableBindings;
  /** 画板级变量 Mode 覆盖：键为集合 id，值为 Mode id；子层继承最近的覆盖。 */
  variableModes?: Record<string, string>;
  /** 渐变停止点颜色绑定：键是 PaintStop.id，值是颜色变量 id。 */
  gradientStopBindings?: Record<string, string>;
  /** 形状蒙版：该节点定义同父级中位于其上方的兄弟图层裁切区域。 */
  isMask?: boolean;
  /** 蒙版取像素的方式；缺省 geometry 走快速轮廓裁切。 */
  maskType?: 'geometry' | 'alpha' | 'luminance';
  /** 蒙版边缘羽化半径（像素）：0 为硬边。 */
  maskFeather?: number;
  /** 蒙版扩展：正数向外扩、负数向内收，单位像素。 */
  maskExpand?: number;
  fills: Paint[];
  cornerRadius: number;
  /** 四角独立圆角，顺序左上/右上/右下/左下；缺省时所有角使用 cornerRadius。 */
  cornerRadii?: CornerRadii;
  /** 圆角平滑 0–100：0 为标准圆弧，越高越接近超椭圆/方圆形。 */
  cornerSmoothing?: number;
  /** 椭圆弧起始角（度），0 在三点钟，顺时针为正。 */
  arcStart?: number;
  /** 椭圆弧扫过角（度），0–360；缺省 360。 */
  arcSweep?: number;
  /** 椭圆弧内径比例 0–1；>0 为圆环/扇环。 */
  arcRatio?: number;
  /** 矢量路径：节点局部坐标，左上角为 0,0；pathW / pathH 记录导入时的原始尺寸。 */
  pathData?: string;
  pathW?: number;
  pathH?: number;
  /** 钢笔路径的锚点与手柄，坐标同节点局部坐标；pathAnchors/pathClosed 镜像第一条轮廓。 */
  pathAnchors?: PathAnchor[];
  pathClosed?: boolean;
  /** 复合矢量路径的全部轮廓；缺省时按 pathAnchors/pathClosed 视为单轮廓。 */
  pathContours?: PathContour[];
  /** 路径文字：沿最长轮廓铺排的文本；空字符串表示关闭。 */
  pathText?: string;
  /** 路径文字字号，单位与路径局部坐标一致；缺省 32。 */
  pathTextFontSize?: number;
  /** 路径文字起点偏移，单位路径局部坐标；缺省 0。 */
  pathTextOffset?: number;
  /** 路径文字对齐：起点 / 居中 / 终点；缺省起点。 */
  pathTextAlign?: 'start' | 'center' | 'end';
  /** 路径文字在路径的哪一侧；缺省左侧（上方）。 */
  pathTextSide?: 'left' | 'right';
  /** 路径文字字距，单位路径局部坐标；缺省 0。 */
  pathTextSpacing?: number;
  fillRule?: 'nonzero' | 'evenodd';
  /** 参数化形状：多边形/星形/箭头；pathData 仍为最终可渲染线身路径。 */
  shapeKind?: 'polygon' | 'star' | 'arrow';
  shapeSides?: number;
  shapeInnerRatio?: number;
  /** 布尔组运算；type 为 boolean 时必填，子图层按 children 顺序从底到顶参与。 */
  booleanOp?: 'union' | 'subtract' | 'intersect' | 'exclude';
  /** 箭头的填充三角头路径，和 pathData 共用局部坐标系。 */
  arrowHeadData?: string;
  strokes?: Stroke[];
  /** 图片节点引用的资产 id；资产表在 GromaDoc.assets。 */
  assetId?: string;
  /** 图片裁剪：归一化 0–1 源图区域；缺省整张图。 */
  imageCrop?: ImageCrop;
  /** 形状上的图片填充；存在时优先于 fills 绘制。 */
  imageFill?: ImageFill;
  /** 图片节点或图片填充的曝光/对比/饱和等调整。 */
  imageAdjust?: ImageAdjust;
  text?: string;
  /** 文本链接：http(s) / mailto，导出 HTML/SVG 时可点击，画布显示下划线。 */
  link?: string;
  /** 固定框 / 适应宽度 / 适应高度；缺省固定。 */
  textAutoResize?: 'fixed' | 'width' | 'height';
  /** 截断超出高度的文本，并在最后一行补省略号。 */
  truncateText?: boolean;
  /** 截断时最多显示的行数；缺省 1。 */
  maxLines?: number;
  /** 换行策略：普通 / 均衡 / 末行避孤。 */
  wrapStyle?: 'auto' | 'balance' | 'pretty';
  fontSize?: number;
  fontWeight?: number;
  fontFamily?: string;
  /** 字距，单位 px；正负均可，缺省 0。 */
  letterSpacing?: number;
  italic?: boolean;
  align?: 'left' | 'center' | 'right' | 'justify';
  /** 文本在框内的纵向位置；缺省居上。 */
  verticalAlign?: 'top' | 'middle' | 'bottom';
  /** 装饰：无 / 下划线 / 删除线。 */
  textDecoration?: 'none' | 'underline' | 'strikethrough';
  /** 字母大小写转换；smallCaps 用小号大写近似。 */
  letterCase?: 'none' | 'upper' | 'lower' | 'capitalize' | 'smallCaps';
  /** 上标 / 下标：整段文字缩小到 70% 并上下偏移。 */
  textScript?: 'normal' | 'super' | 'sub';
  /** 悬挂标点：行首标点移到文本框外。 */
  hangingPunctuation?: boolean;
  /** 悬挂列表：项目符号/序号移到文本框外。 */
  hangingLists?: boolean;
  /** 每段首行缩进，单位 px。 */
  paragraphIndent?: number;
  /** 列表条目之间的额外间距，单位 px。 */
  listSpacing?: number;
  /** 垂直裁剪：去掉字体上下留白，让文本块贴住字形。 */
  verticalTrim?: boolean;
  lineHeight?: number;
  /** 段落之间的额外间距，单位 px。 */
  paragraphSpacing?: number;
  /** 简单列表：项目符号 / 阿拉伯数字；缺省无。 */
  listStyle?: 'none' | 'bullet' | 'number';
  /** 图层效果列表；缺省无效果。 */
  effects?: Effect[];
  /** 空间材质栈：按顺序叠在图层上的外观层，最多 12 层；不复制子层、文本或布局。 */
  appearanceStack?: MaterialLayer[];
}

export interface Page {
  id: string;
  name: string;
  rootId: string;
  background: string;
  /** 手动指定的封面画板；页面缩略图只取这棵子树。 */
  coverNodeId?: string;
  /** 页级手动参考线；旧工程没有这个字段时视为空。 */
  guides?: Guide[];
}

/** 一条评论回复。 */
export interface CommentMessage {
  id: string;
  author: string;
  body: string;
  /** ISO 时间串。 */
  createdAt: string;
}

/** 画布上的评论串：锚定页面坐标，可选关联某个图层。 */
export interface CommentThread extends CommentMessage {
  pageId: string;
  x: number;
  y: number;
  nodeId?: string;
  resolved: boolean;
  replies: CommentMessage[];
}

/** 用户保存的图片调整预设；只存调整值，不绑定具体图片。 */
export interface ImageAdjustPreset {
  id: string;
  name: string;
  adjust: ImageAdjust;
}

export interface GromaDoc {
  version: number;
  name: string;
  pages: Page[];
  nodes: Record<string, SceneNode>;
  /** 本地评论串；旧工程没有这个字段时视为空。 */
  comments?: CommentThread[];
  /** 旧工程没有这个字段；按缺省空表处理。 */
  assets?: Record<string, ImageAsset>;
  /** 文档级命名样式；旧工程没有这个字段时视为空。 */
  styles?: Record<string, Style>;
  /** 样式展示顺序；缺省按名称，旧工程没有这个字段时自动归一。 */
  styleOrder?: string[];
  /** 文档级变量集合；旧工程没有这个字段时视为空。 */
  variables?: Record<string, VariableCollection>;
  /** 每个集合当前生效 Mode；缺省用集合 defaultModeId。 */
  variableModes?: Record<string, string>;
  /** 用户保存的图片调整预设；旧工程没有这个字段时视为空。 */
  imagePresets?: ImageAdjustPreset[];
  /** 文档级材质栈预设；旧工程没有这个字段时视为空。 */
  materialPresets?: MaterialPreset[];
  /** 参考线显示色；缺省琥珀黄，仅影响画布查看。 */
  guideColor?: string;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
