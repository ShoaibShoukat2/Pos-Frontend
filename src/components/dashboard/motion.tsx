export function ScreenLoader({
  label = "Loading",
  fill = true,
}: {
  label?: string;
  fill?: boolean;
}) {
  return (
    <div className={fill ? "screen-loader" : "screen-loader is-embed"} role="status" aria-live="polite">
      <div className="screen-loader-mark" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </div>
      <p>{label}</p>
    </div>
  );
}

export function DashSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="dash-skeleton" aria-busy="true" aria-label="Loading dashboard">
      <div className="dash-skel dash-skel-hero" />
      <div className="dash-skel-grid">
        {Array.from({ length: cards }, (_, index) => (
          <div key={index} className="dash-skel dash-skel-card" />
        ))}
      </div>
      <div className="dash-skel-split">
        <div className="dash-skel dash-skel-panel" />
        <div className="dash-skel dash-skel-side" />
      </div>
    </div>
  );
}

export function DashRefresh({ active }: { active: boolean }) {
  if (!active) return null;
  return <div className="dash-refresh" role="status" aria-label="Refreshing" />;
}
