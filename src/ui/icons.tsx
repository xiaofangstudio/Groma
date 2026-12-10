import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 16, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 16 16',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    ...rest,
  };
}

export function IconCursor(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.2 2.4 12.9 8.1l-4.2.6-2.1 4.3z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconHand(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5.2 7.3V4.1a1 1 0 0 1 2 0v3M7.2 6.6V3.1a1 1 0 0 1 2 0v3.6M9.2 6.9V4.2a1 1 0 0 1 2 0v4.2M5.2 7V6a1 1 0 0 0-2 0v3.2c0 2.6 1.7 4.3 4.2 4.3h1.2c2.3 0 3.8-1.6 3.8-3.9V6.3" />
    </svg>
  );
}

export function IconScale(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.2 13.2 12.8 3.6" />
      <path d="M8.6 3.4h4.6v4.6" />
      <path d="M3.4 8.8v4.6h4.6" />
    </svg>
  );
}

export function IconEyedropper(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.2 12.8h2.6l6.1-6.1" />
      <path d="m9.9 4.3 1.8 1.8" />
      <path d="M10.7 3.5a2.1 2.1 0 0 1 3 3l-1.1 1.1-3-3 1.1-1.1z" />
      <path d="M8.6 6.6 12 10" />
    </svg>
  );
}

export function IconPlay(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5.2 3.3v9.4L12.8 8 5.2 3.3z" />
    </svg>
  );
}

export function IconSidebar(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.2" y="3" width="11.6" height="10" rx="1.6" />
      <path d="M6.4 3v10" />
    </svg>
  );
}

export function IconSliders(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 3v4.2M4 10.4V13M8 3v1.6M8 8v5M12 3v6.4M12 12.2V13" />
      <circle cx="4" cy="8.6" r="1.3" />
      <circle cx="8" cy="6.4" r="1.3" />
      <circle cx="12" cy="10.8" r="1.3" />
    </svg>
  );
}

export function IconExpand(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M9.6 2.8h3.6v3.6M13.2 2.8 9.2 6.8M6.4 13.2H2.8V9.6M2.8 13.2l4-4" />
    </svg>
  );
}

export function IconShare(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.6v7.6M5.2 5.2 8 2.4l2.8 2.8" />
      <path d="M3.2 9.4v3.2a.9.9 0 0 0 .9.9h7.8a.9.9 0 0 0 .9-.9V9.4" />
    </svg>
  );
}

export function IconComment(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13.2 8.9c0 2.2-2.3 3.9-5.2 3.9-.6 0-1.2-.1-1.7-.2L3.2 13.6l1-2.6C3.2 10.2 2.8 9.6 2.8 8.9 2.8 6.7 5.1 5 8 5s5.2 1.7 5.2 3.9z" />
    </svg>
  );
}

export function IconDeviceFrame(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4.6" y="2.2" width="6.8" height="11.6" rx="1.4" />
      <path d="M7.3 11.9h1.4" />
    </svg>
  );
}

export function IconComponent(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.2 13.2 5.2v5.6L8 13.8 2.8 10.8V5.2z" />
      <path d="M8 6.1 10.6 8 8 9.9 5.4 8z" />
    </svg>
  );
}

export function IconFlowHorizontal(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2" y="4.5" width="4.5" height="7" rx="1" />
      <rect x="8.2" y="4.5" width="4.5" height="7" rx="1" />
      <path d="M13.8 8h1.8M14.6 6.6 16 8l-1.4 1.4" />
    </svg>
  );
}

export function IconFlowVertical(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4.5" y="2" width="7" height="4.5" rx="1" />
      <rect x="4.5" y="8.2" width="7" height="4.5" rx="1" />
      <path d="M8 13.8v1.8M6.6 14.6 8 16l1.4-1.4" />
    </svg>
  );
}

export function IconGridLayout(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.5" y="2.5" width="4.4" height="4.4" rx="1" />
      <rect x="9.1" y="2.5" width="4.4" height="4.4" rx="1" />
      <rect x="2.5" y="9.1" width="4.4" height="4.4" rx="1" />
      <rect x="9.1" y="9.1" width="4.4" height="4.4" rx="1" />
    </svg>
  );
}

export function IconRefresh(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.2 8a4.8 4.8 0 0 1 8.2-2.5M12.8 8a4.8 4.8 0 0 1-8.2 2.5" />
      <path d="M11.4 2.9v2.8h-2.8M4.6 13.1v-2.8h2.8" />
    </svg>
  );
}

export function IconClose(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m4 4 8 8M12 4 4 12" />
    </svg>
  );
}

export function IconUndo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 6.5h7a3.2 3.2 0 0 1 0 6.4H6.5M6 3.5 3 6.5l3 3" />
    </svg>
  );
}

export function IconRedo(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13 6.5H6a3.2 3.2 0 0 0 0 6.4h3.5M10 3.5l3 3-3 3" />
    </svg>
  );
}

export function IconHistory(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.2 8a4.8 4.8 0 1 0 1.4-3.4" />
      <path d="M3 2.9v2.4h2.4M8 5.2v3l2.1 1.3" />
    </svg>
  );
}

export function IconMinus(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 8h10" />
    </svg>
  );
}

export function IconPlus(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 3v10M3 8h10" />
    </svg>
  );
}

export function IconMore(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="3" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="13" cy="8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function IconFit(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 6V3h3M13 6V3h-3M3 10v3h3M13 10v3h-3" />
    </svg>
  );
}

export function IconTrash(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 4.8h9M6.2 4.8V3.4h3.6v1.4M4.8 4.8l.6 8.2h5.2l.6-8.2M6.6 7.2v3.4M9.4 7.2v3.4" />
    </svg>
  );
}

export function IconEye(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M1.8 8s2.2-4 6.2-4 6.2 4 6.2 4-2.2 4-6.2 4-6.2-4-6.2-4Z" />
      <circle cx="8" cy="8" r="1.8" />
    </svg>
  );
}

export function IconEyeOff(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 4.4C2 5.2 1.8 8 1.8 8s2.2 4 6.2 4c1.3 0 2.4-.4 3.3-.9M6.6 4.3c.4-.2.9-.3 1.4-.3 4 0 6.2 4 6.2 4s-.8 1.5-2.1 2.5M2.5 2.5l11 11" />
    </svg>
  );
}

export function IconLock(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
      <path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7" />
    </svg>
  );
}

export function IconUnlock(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="7" width="9" height="6.5" rx="1.2" />
      <path d="M5.5 7V5.2a2.5 2.5 0 0 1 4.7-1.1" />
    </svg>
  );
}

export function IconFrame(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.5 2v12M11.5 2v12M2 4.5h12M2 11.5h12" />
    </svg>
  );
}

export function IconSection(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.4" y="4.2" width="11.2" height="9.4" rx="1" strokeDasharray="3 2" />
      <path d="M3.4 2.4h4.2" />
    </svg>
  );
}

export function IconRect(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.5" y="3.5" width="11" height="9" rx="1" />
    </svg>
  );
}

export function IconEllipse(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="8" cy="8" r="5.6" />
    </svg>
  );
}

export function IconLine(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 13L13 3" />
    </svg>
  );
}

export function IconArrow(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 13L13 3M13 3H8.6M13 3V7.4" />
    </svg>
  );
}

export function IconPolygon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.2L13.6 5.4L12.2 11.9L3.8 11.9L2.4 5.4Z" />
    </svg>
  );
}

export function IconStar(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.1L9.7 6.1L14 6.5L10.8 9.4L11.8 13.7L8 11.5L4.2 13.7L5.2 9.4L2 6.5L6.3 6.1Z" />
    </svg>
  );
}

export function IconSlice(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.4" y="3.4" width="11.2" height="9.2" rx="1" strokeDasharray="3 2" />
      <path d="M5.2 10.8 10.8 5.2" />
    </svg>
  );
}

export function IconImage(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.5" y="3.5" width="11" height="9" rx="1.2" />
      <circle cx="5.6" cy="6.4" r="1.1" />
      <path d="M3.2 11.2l3.1-3 2.3 2.2 1.8-1.7 2.4 2.5" />
    </svg>
  );
}

export function IconPath(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 11.5c2.2-6.4 4.2 2.2 6.2-2.6 1.4-3.4 3.2 3.4 4.8 1.4" />
      <circle cx="2.7" cy="11.5" r="1.1" />
      <circle cx="13.5" cy="10.3" r="1.1" />
    </svg>
  );
}

export function IconPen(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.8 13.2 4.2 8.5 10.5 2.2 13.8 5.5 7.5 11.8Z" />
      <path d="M4.2 8.5 7.5 11.8" />
    </svg>
  );
}

export function IconPencil(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.6 13.4 3.6 9.9 10.9 2.6 13.4 5.1 6.1 12.4Z" />
      <path d="M3.6 9.9 6.1 12.4" />
      <path d="M9.2 4.3 11.7 6.8" />
    </svg>
  );
}

export function IconText(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 3.2h10M8 3.2v9.6M5.8 12.8h4.4" />
    </svg>
  );
}

export function IconPage(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="2.5" width="10" height="11" rx="1.4" />
      <path d="M5.5 5.5h5M5.5 8h5M5.5 10.5h3" />
    </svg>
  );
}

export function IconChevronLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M9.5 3.5 5 8l4.5 4.5" />
    </svg>
  );
}

export function IconChevronUp(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 9.5 8 5l4.5 4.5" />
    </svg>
  );
}

export function IconChevronDown(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3.5 6.5 8 11l4.5-4.5" />
    </svg>
  );
}

export function IconChevronRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6.5 3.5 11 8l-4.5 4.5" />
    </svg>
  );
}

export function IconSearch(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="7" cy="7" r="4.2" />
      <path d="m10.2 10.2 3 3" />
    </svg>
  );
}

export function IconExternal(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6.5 3H3v10h10v-3.5M9.5 3h3.5v3.5M13 3 7.5 8.5" />
    </svg>
  );
}

export function IconImport(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 3v7.5M5.4 7.7 8 10.3l2.6-2.6M3 12.2v1.3h10v-1.3" />
    </svg>
  );
}

export function IconExport(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.5v7.5M5.4 7.7 8 10.3l2.6-2.6M3 12.2v1.3h10v-1.3" />
    </svg>
  );
}

export function IconGroup(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.5" y="2.5" width="7" height="7" rx="1" />
      <rect x="6.5" y="6.5" width="7" height="7" rx="1" />
    </svg>
  );
}

export function IconBoolean({ op = 'union', ...props }: IconProps & { op?: 'union' | 'subtract' | 'intersect' | 'exclude' }) {
  return (
    <svg {...base(props)}>
      <rect x="2" y="5" width="7" height="7" rx="0.6" opacity={0.32} />
      <rect x="7" y="2" width="7" height="7" rx="0.6" opacity={0.32} />
      {op === 'union' && <path d="M2 5h5v-3h7v7h-5v3h-7z" fill="currentColor" fillOpacity={0.24} stroke="none" />}
      {op === 'subtract' && <path d="M2 5h5v4h2v3h-7z" fill="currentColor" fillOpacity={0.24} stroke="none" />}
      {op === 'intersect' && <path d="M7 5h2v4h-2z" fill="currentColor" fillOpacity={0.4} stroke="none" />}
      {op === 'exclude' && (
        <>
          <path d="M2 5h5v4h2v3h-7z" fill="currentColor" fillOpacity={0.24} stroke="none" />
          <path d="M7 2h7v7h-5v-4h-2z" fill="currentColor" fillOpacity={0.24} stroke="none" />
        </>
      )}
    </svg>
  );
}

export function IconUngroup(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2" y="2" width="5.5" height="5.5" rx="1" />
      <rect x="8.5" y="8.5" width="5.5" height="5.5" rx="1" />
    </svg>
  );
}

export function IconAlignLeft(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.8 2.5v11" />
      <rect x="4.6" y="4" width="7" height="2.6" rx="0.5" />
      <rect x="4.6" y="9.4" width="10" height="2.6" rx="0.5" />
    </svg>
  );
}

export function IconAlignHCenter(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M8 2.5v11" />
      <rect x="5" y="4" width="6" height="2.6" rx="0.5" />
      <rect x="3" y="9.4" width="10" height="2.6" rx="0.5" />
    </svg>
  );
}

export function IconAlignRight(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13.2 2.5v11" />
      <rect x="4.4" y="4" width="7" height="2.6" rx="0.5" />
      <rect x="1.4" y="9.4" width="10" height="2.6" rx="0.5" />
    </svg>
  );
}

export function IconAlignJustify(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M1.8 2.5h12.4M1.8 13.2h12.4" />
      <rect x="3.2" y="4" width="9.6" height="2.6" rx="0.5" />
      <rect x="3.2" y="9.4" width="9.6" height="2.6" rx="0.5" />
    </svg>
  );
}

export function IconUnderline(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4.2 2.6v5.2a3.8 3.8 0 0 0 7.6 0V2.6" />
      <path d="M3.2 13.2h9.6" />
    </svg>
  );
}

export function IconStrikethrough(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.4 8h11.2" />
      <path d="M5 4.4c0-1.2 1.3-2 3-2s3 .8 3 2M5 12c0 1.1 1.3 1.8 3 1.8s3-.7 3-1.8" />
    </svg>
  );
}

export function IconCase(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2 12.4 5.3 3.6l3.3 8.8M3.2 9.4h4.2" />
      <path d="M14 7v5.4M14 8.6c0-1-1-1.6-2-1.6-1.4 0-2.3.9-2.3 2.7s.9 2.7 2.3 2.7c1 0 2-.6 2-1.6" />
    </svg>
  );
}

export function IconAlignTop(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 2.8h11" />
      <rect x="4" y="4.6" width="2.6" height="7" rx="0.5" />
      <rect x="9.4" y="4.6" width="2.6" height="10" rx="0.5" />
    </svg>
  );
}

export function IconAlignVCenter(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 8h11" />
      <rect x="4" y="5" width="2.6" height="6" rx="0.5" />
      <rect x="9.4" y="3" width="2.6" height="10" rx="0.5" />
    </svg>
  );
}

export function IconAlignBottom(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M2.5 13.2h11" />
      <rect x="4" y="4.4" width="2.6" height="7" rx="0.5" />
      <rect x="9.4" y="1.4" width="2.6" height="10" rx="0.5" />
    </svg>
  );
}

export function IconDistributeH(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2" y="4" width="2.6" height="8" rx="0.5" />
      <rect x="6.7" y="4" width="2.6" height="8" rx="0.5" />
      <rect x="11.4" y="4" width="2.6" height="8" rx="0.5" />
    </svg>
  );
}

export function IconDistributeV(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="2" width="8" height="2.6" rx="0.5" />
      <rect x="4" y="6.7" width="8" height="2.6" rx="0.5" />
      <rect x="4" y="11.4" width="8" height="2.6" rx="0.5" />
    </svg>
  );
}

export function IconMaterial(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="2.4" y="3.4" width="11.2" height="9.2" rx="2.1" />
      <path d="M4.3 9.7c1.7-3.1 4.4-4.6 8.4-4.6" />
      <path d="M5.2 11.3h5.2" opacity="0.65" />
    </svg>
  );
}

export function IconBraces(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5.8 2.4c-1.5 0-1.7 1.9-1.7 3.1 0 1.3-.7 2.5-2.1 2.5 1.4 0 2.1 1.2 2.1 2.5 0 1.2.2 3.1 1.7 3.1" />
      <path d="M10.2 2.4c1.5 0 1.7 1.9 1.7 3.1 0 1.3.7 2.5 2.1 2.5-1.4 0-2.1 1.2-2.1 2.5 0 1.2-.2 3.1-1.7 3.1" />
    </svg>
  );
}

export function IconCode(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m5.4 4.8-3 3.2 3 3.2M10.6 4.8l3 3.2-3 3.2" />
      <path d="M9.2 3.2 6.8 12.8" />
    </svg>
  );
}

