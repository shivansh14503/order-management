export function FormError({ children }: { children?: string | null }) {
  return children ? (
    <p role="alert" className="rounded-field bg-strawberry/60 px-6 py-3 text-sm text-ink">
      {children}
    </p>
  ) : null;
}
