/** Hidden at 0, capped at "99+". The count is read as ", 3 to review" after the item's name. */
export function ReviewBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="nav-badge">
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">, {count} to review</span>
    </span>
  );
}
