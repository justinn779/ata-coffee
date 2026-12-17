import Link from "next/link";
import type { ReactNode } from "react";

/**
 * 訂單、顧客在手機上共用的卡片：第一行標題與右側數字，下面是補充，最後可放一顆主按鈕。
 */
export function MobileRecordCard({
  href,
  title,
  trailing,
  subtitle,
  meta,
  footer,
}: {
  href?: string;
  title: ReactNode;
  trailing?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-sm font-medium break-words text-fg">
          {href ? (
            <Link href={href} className="text-primary hover:underline">
              {title}
            </Link>
          ) : (
            title
          )}
        </div>
        {trailing != null && <div className="num shrink-0 text-sm text-fg">{trailing}</div>}
      </div>
      {subtitle != null && <p className="mt-1 text-sm break-words text-fg">{subtitle}</p>}
      {meta != null && <div className="mt-2 min-w-0 text-sm">{meta}</div>}
      {footer != null && <div className="mt-3">{footer}</div>}
    </div>
  );
}
