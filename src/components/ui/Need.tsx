/** Says why the button above is greyed out (shown while something is still missing). */
export function Need({ children }: { children: React.ReactNode }) {
  return <p className="need-hint">{children}</p>;
}
