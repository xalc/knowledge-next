import { TextSelection } from "@tiptap/pm/state";
import { cn } from "@/lib/utils";

export const ToC = ({ items = [], editor, compact = false }) => {
  const onItemClick = (event, id) => {
    const element = editor?.view.dom.querySelector(`[data-toc-id="${CSS.escape(id)}"]`);
    if (!element) return;
    event.preventDefault();

    if (editor.isEditable) {
      const pos = editor.view.posAtDOM(element, 0);
      const tr = editor.view.state.tr;
      tr.setSelection(new TextSelection(tr.doc.resolve(pos)));
      editor.view.dispatch(tr);
      editor.view.focus();
    }

    if (compact) {
      event.currentTarget.closest("details").open = false;
      element.tabIndex = -1;
      element.focus({ preventScroll: true });
    }
    history.pushState(null, "", `#${id}`);
    window.scrollTo({
      top: element.getBoundingClientRect().top + window.scrollY - (editor.isEditable ? 180 : 96),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  };

  return (
    <nav aria-label="文章目录" className="text-sm">
      {!compact && <p className="mb-3 font-semibold">文章目录</p>}
      {items.map(item => (
        <a
          key={item.id}
          href={`#${item.id}`}
          onClick={event => onItemClick(event, item.id)}
          aria-current={item.isActive ? "location" : undefined}
          style={{ paddingLeft: `${Math.max(0, item.level - 1) * 0.75}rem` }}
          className={cn(
            "block rounded-md py-1.5 leading-relaxed text-muted-foreground transition-colors [overflow-wrap:anywhere] hover:text-foreground focus-visible:-outline-offset-2",
            compact && "py-3",
            item.isActive && "font-medium text-brand",
          )}
        >
          {item.textContent}
        </a>
      ))}
    </nav>
  );
};
