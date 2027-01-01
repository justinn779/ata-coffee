import { Badge } from "./ui";

/** 黃色標籤。可見文字「編號未填」，輔助名稱用「交貨便編號未填」。 */
export function MissingTrackingBadge() {
  return (
    <Badge tone="warning" className="text-warning">
      <span title="交貨便編號未填" aria-label="交貨便編號未填">
        編號未填
      </span>
    </Badge>
  );
}
