import type { ArticleHeading } from "./reading-content";
import styles from "./reading.module.css";

export function ToC({ items }: { items: ArticleHeading[] }) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="文章目录">
      <p className={styles.tocTitle}>本文目录</p>
      <div className={styles.tocList}>
        {items.map(item => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className={`${styles.tocLink} ${item.level === 3 ? styles.tocLevel3 : ""}`}
          >
            {item.text}
          </a>
        ))}
      </div>
    </nav>
  );
}
