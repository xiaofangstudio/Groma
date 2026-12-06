import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { RULER } from '../render/draw';
import { screenToWorld, type Viewport } from '../core/viewport';
import { editor, useEditor } from '../state/editor';
import type { CommentThread } from '../core/types';
import { IconClose, IconComment, IconPlus, IconTrash } from './icons';

interface CommentLayerProps {
  viewport: Viewport;
  width: number;
  height: number;
}

function prettyTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function screenOf(viewport: Viewport, x: number, y: number): { x: number; y: number } {
  return { x: RULER + x * viewport.scale + viewport.x, y: RULER + y * viewport.scale + viewport.y };
}

/** 本地评论：画布标注 + 右侧讨论抽屉，全部数据随工程保存。 */
export function CommentLayer({ viewport, width, height }: CommentLayerProps) {
  const s = useEditor();
  const page = s.doc.pages.find((item) => item.id === s.pageId) ?? s.doc.pages[0];
  const comments = (s.doc.comments ?? []).filter((comment) => comment.pageId === page?.id);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [pending, setPending] = useState<{ x: number; y: number; nodeId?: string } | null>(null);
  const [draft, setDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const composeRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!s.commentsOpen) {
      setPlacing(false);
      setPending(null);
      setDraft('');
    }
  }, [s.commentsOpen]);

  useEffect(() => {
    if (!activeId) return;
    if (!comments.some((comment) => comment.id === activeId)) {
      setActiveId(null);
      setReplyDraft('');
    }
  }, [activeId, comments]);

  useEffect(() => {
    if (pending) composeRef.current?.focus();
  }, [pending]);

  useEffect(() => {
    if (!placing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPlacing(false);
        setPending(null);
        setDraft('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [placing]);

  if (!s.commentsOpen || !page) return null;

  const ordered = [...comments].sort((a, b) => {
    if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
    return b.createdAt.localeCompare(a.createdAt);
  });
  const active = comments.find((comment) => comment.id === activeId) ?? null;
  const pinIndex = (comment: CommentThread) => ordered.findIndex((item) => item.id === comment.id) + 1;

  const submit = () => {
    if (!pending || !draft.trim()) return;
    const id = editor.addComment(page.id, pending.x, pending.y, draft, pending.nodeId);
    if (id) {
      setActiveId(id);
      setPending(null);
      setDraft('');
      setPlacing(false);
    }
  };

  const cancelCompose = () => {
    setPending(null);
    setDraft('');
    setPlacing(false);
  };

  const onPlace = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!placing) return;
    const host = event.currentTarget.parentElement;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const localY = event.clientY - rect.top;
    if (localX < RULER || localY < RULER) return;
    const world = screenToWorld(viewport, localX - RULER, localY - RULER);
    const selected = s.selectedIds.length === 1 ? s.doc.nodes[s.selectedIds[0]] : undefined;
    setPending({ x: world.x, y: world.y, nodeId: selected && selected.type !== 'page' ? selected.id : undefined });
  };

  const submitReply = () => {
    if (!active || !replyDraft.trim()) return;
    if (editor.replyComment(active.id, replyDraft)) setReplyDraft('');
  };

  return (
    <div className="comment-layer" aria-label="评论">
      {placing ? (
        <div
          className={`comment-place${pending ? ' has-pending' : ''}`}
          onPointerDown={(event) => {
            event.stopPropagation();
            onPlace(event);
          }}
        >
          {!pending ? <div className="comment-place-hint">点击画布位置放置评论 · Esc 取消</div> : null}
        </div>
      ) : null}

      {ordered.map((comment) => {
        const at = screenOf(viewport, comment.x, comment.y);
        if (at.x < -40 || at.y < -40 || at.x > width + 40 || at.y > height + 40) return null;
        return (
          <button
            key={comment.id}
            type="button"
            className={`comment-pin${comment.resolved ? ' is-resolved' : ''}${comment.id === activeId ? ' is-active' : ''}`}
            style={{ left: at.x, top: at.y }}
            title={`${comment.author}：${comment.body.slice(0, 60)}`}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => {
              setActiveId(comment.id);
              setPlacing(false);
              setPending(null);
              setReplyDraft('');
            }}
          >
            {pinIndex(comment)}
          </button>
        );
      })}

      {pending ? (() => {
        const at = screenOf(viewport, pending.x, pending.y);
        const left = Math.min(Math.max(at.x + 16, 12), Math.max(12, width - 640));
        const top = Math.min(Math.max(at.y - 8, 12), Math.max(12, height - 210));
        const node = pending.nodeId ? s.doc.nodes[pending.nodeId] : undefined;
        return (
          <div
            className="comment-compose"
            style={{ left, top }}
            onPointerDown={(event) => event.stopPropagation()}
          >
            <div className="comment-compose-head">
              <strong>新评论</strong>
              <span>{node ? `关联 ${node.name}` : '画布位置'}</span>
            </div>
            <textarea
              ref={composeRef}
              value={draft}
              maxLength={4000}
              placeholder="写下你的想法，@ 协作伙伴…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submit();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelCompose();
                }
              }}
            />
            <div className="comment-compose-foot">
              <button type="button" className="comment-ghost" onClick={cancelCompose}>取消</button>
              <button type="button" className="comment-primary" disabled={!draft.trim()} onClick={submit}>
                发布评论
              </button>
            </div>
          </div>
        );
      })() : null}

      <aside className="comment-drawer" onPointerDown={(event) => event.stopPropagation()}>
        <header className="comment-drawer-head">
          <div>
            <strong>评论</strong>
            <span>{comments.filter((comment) => !comment.resolved).length} 条未解决 · {page.name}</span>
          </div>
          <button type="button" className="comment-icon-btn" aria-label="关闭评论" onClick={() => editor.toggleComments(false)}>
            <IconClose size={14} />
          </button>
        </header>

        {active ? (
          <div className="comment-thread">
            <button type="button" className="comment-back" onClick={() => { setActiveId(null); setReplyDraft(''); }}>
              ← 全部评论
            </button>
            <div className="comment-message">
              <div className="comment-message-head">
                <span className="comment-avatar">{active.author.slice(0, 1)}</span>
                <strong>{active.author}</strong>
                <time>{prettyTime(active.createdAt)}</time>
              </div>
              <p>{active.body}</p>
              {active.nodeId && s.doc.nodes[active.nodeId] ? (
                <button
                  type="button"
                  className="comment-node-link"
                  onClick={() => editor.select(active.nodeId as string)}
                >
                  关联图层 · {s.doc.nodes[active.nodeId].name}
                </button>
              ) : null}
            </div>
            {active.replies.map((reply) => (
              <div key={reply.id} className="comment-message is-reply">
                <div className="comment-message-head">
                  <span className="comment-avatar is-small">{reply.author.slice(0, 1)}</span>
                  <strong>{reply.author}</strong>
                  <time>{prettyTime(reply.createdAt)}</time>
                </div>
                <p>{reply.body}</p>
              </div>
            ))}
            <textarea
              className="comment-reply-box"
              value={replyDraft}
              maxLength={4000}
              placeholder="回复这条评论…"
              onChange={(event) => setReplyDraft(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                  event.preventDefault();
                  submitReply();
                }
              }}
            />
            <div className="comment-thread-actions">
              <button type="button" className="comment-ghost" onClick={() => editor.setCommentResolved(active.id, !active.resolved)}>
                {active.resolved ? '重新打开' : '标为已解决'}
              </button>
              <button type="button" className="comment-ghost is-danger" onClick={() => editor.deleteComment(active.id)}>
                <IconTrash size={12} /> 删除
              </button>
              <button type="button" className="comment-primary" disabled={!replyDraft.trim()} onClick={submitReply}>
                回复
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              type="button"
              className={`comment-add${placing ? ' is-active' : ''}`}
              onClick={() => {
                setPlacing((value) => !value);
                setPending(null);
                setDraft('');
              }}
            >
              {placing ? <IconComment size={14} /> : <IconPlus size={14} />}
              {placing ? '点击画布放置评论…' : '在画布上添加评论'}
            </button>
            <div className="comment-list">
              {ordered.length === 0 ? (
                <div className="comment-empty">
                  <span className="comment-empty-mark"><IconComment size={18} /></span>
                  <strong>还没有评论</strong>
                  <p>选中图层后点「在画布上添加评论」，可把讨论钉在具体位置。</p>
                </div>
              ) : ordered.map((comment) => (
                <button
                  key={comment.id}
                  type="button"
                  className={`comment-item${comment.resolved ? ' is-resolved' : ''}`}
                  onClick={() => { setActiveId(comment.id); setReplyDraft(''); }}
                >
                  <span className="comment-item-index">{pinIndex(comment)}</span>
                  <span className="comment-item-main">
                    <span className="comment-item-body">{comment.body}</span>
                    <span className="comment-item-meta">
                      {comment.author} · {prettyTime(comment.createdAt)}
                      {comment.replies.length > 0 ? ` · ${comment.replies.length} 条回复` : ''}
                      {comment.resolved ? ' · 已解决' : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
