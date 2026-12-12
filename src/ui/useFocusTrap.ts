import { useEffect } from 'react';
import type { RefObject } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** 收集容器里当前可聚焦、且没被 hidden/折叠掉的元素，保持 DOM 顺序。 */
export function focusableIn(root: HTMLElement | null): HTMLElement[] {
  if (!root) return [];
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => {
    if (el.hasAttribute('aria-hidden') && el.getAttribute('aria-hidden') === 'true') return false;
    return el.getClientRects().length > 0;
  });
}

/**
 * Tab / Shift+Tab 在首尾之间环绕时，下一个应聚焦的下标。
 * 传 -1 表示焦点还不在容器内：Tab 取第一个，Shift+Tab 取最后一个。
 */
export function nextFocusIndex(count: number, current: number, shift: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return shift ? count - 1 : 0;
  return shift ? (current - 1 + count) % count : (current + 1) % count;
}

/**
 * 弹层焦点陷阱：Tab 只在容器内环绕，卸载时把焦点还给打开它的元素。
 * 不主动抢首焦点，避免覆盖输入框自己的 autoFocus。
 */
export function useFocusTrap(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    if (!active) return;
    const host = ref.current;
    if (!host) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const list = focusableIn(host);
      if (list.length === 0) {
        event.preventDefault();
        return;
      }
      const current = list.indexOf(document.activeElement as HTMLElement);
      const index = nextFocusIndex(list.length, current, event.shiftKey);
      const target = list[index];
      if (!target) return;
      event.preventDefault();
      target.focus();
    };

    host.addEventListener('keydown', onKeyDown);
    return () => {
      host.removeEventListener('keydown', onKeyDown);
      if (previous && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [ref, active]);
}
