/** Tables in articles scroll inside their own box on a narrow screen instead of pushing the whole page sideways. */
export function ProseTable({ children }: { children?: React.ReactNode }) {
  return (
    // Focusable so a keyboard can scroll it.
    <div role="region" aria-label="Table" tabIndex={0} className="focus-visible:ring-ring/50 overflow-x-auto outline-none focus-visible:ring-[3px]">
      <table>{children}</table>
    </div>
  );
}
