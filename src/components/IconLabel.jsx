export function IconLabel({ icon: Icon, children }) {
  return (
    <span className="inline-flex items-center gap-2 align-middle">
      <Icon aria-hidden="true" className="size-[1em] shrink-0 text-primary/75" />
      {children}
    </span>
  );
}
