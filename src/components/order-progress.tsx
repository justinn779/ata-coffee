import { orderProgress, progressText, type OrderProgressInput } from "@/lib/order-progress";
import { Badge } from "./ui";

/** 訂單只顯示一個進度：主標籤，加上用間隔號串起來的小字。 */
export function OrderProgressView({ order, now }: { order: OrderProgressInput; now: number }) {
  const progress = orderProgress(order, now);
  const plain = progress.notes.filter((note) => !note.badge);
  const badges = progress.notes.filter((note) => note.badge);
  return (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-1.5 gap-y-1" aria-label={progressText(progress)}>
      <Badge tone={progress.tone}>{progress.label}</Badge>
      {badges.map((note) => (
        <Badge key={note.text} tone="danger">
          {note.text}
        </Badge>
      ))}
      {plain.length > 0 && (
        <span className="text-sm text-muted">
          {plain.map((note, index) => (
            <span key={note.text} className={note.tone === "danger" ? "text-danger" : undefined}>
              {index > 0 ? "・" : ""}
              {note.text}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
