import type { User } from "@/lib/types";
import { planThatUnlocks } from "@/lib/plan";

export function PlanLock({
  title,
  feature,
  user,
}: {
  title: string;
  feature: string;
  user: User;
}) {
  const current = user.package;
  return (
    <div className="mx-auto max-w-lg py-10">
      <div className="card p-6 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-600">Package</p>
        <h1 className="mt-2 font-display text-3xl text-surface-900">{title} is locked</h1>
        <p className="mt-3 text-sm leading-relaxed text-surface-500">
          {current
            ? `Your shop is on ${current.name} (Rs ${current.price.toLocaleString("en-PK")}/month). ${title} is included from ${planThatUnlocks(feature)}.`
            : `${title} is not included in the current package.`}
          {" "}
          Ask the administrator to switch the package.
        </p>
      </div>
    </div>
  );
}
