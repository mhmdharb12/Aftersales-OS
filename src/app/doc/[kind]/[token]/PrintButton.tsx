"use client";
export function PrintButton() {
  return <button className="btn btn-secondary mt-8 print:hidden" onClick={() => window.print()}>Save as PDF</button>;
}
