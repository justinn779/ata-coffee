"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** 只有內容真的超出時，才提示可以左右滑。 */
export function OverflowHint({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setOverflow(el.scrollWidth > el.clientWidth + 1);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="max-w-full min-w-0">
      <div ref={ref} className="max-w-full min-w-0 overflow-x-auto">
        {children}
      </div>
      {overflow && <p className="px-4 py-2 text-[13px] text-muted">欄位較多時可左右滑動</p>}
    </div>
  );
}
