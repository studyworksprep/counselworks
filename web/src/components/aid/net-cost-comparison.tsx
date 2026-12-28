import Link from "next/link";
import { SectionCard } from "@/components/cards/section-card";
import { computeNetCost, formatUsd } from "@/lib/constants/aid";
import { ROUND_SHORT_LABELS } from "@/lib/constants/applications";
import type { AidComparisonRow } from "@/lib/db/queries";

/**
 * Net-cost comparison across acceptances (fix plan 10.6). Server component;
 * shared by the staff colleges page and the family portal. `linkBase` adds
 * staff-only deep links to the application detail page.
 */
export function NetCostComparison({
  rows,
  linkBase,
  title = "Net cost comparison",
}: {
  rows: AidComparisonRow[];
  linkBase?: string;
  title?: string;
}) {
  if (rows.length === 0) return null;

  const computed = rows
    .map((row) => ({
      row,
      net: computeNetCost({
        costOfAttendance: row.cost_of_attendance,
        tuitionEstimate: row.tuition_estimate,
        awards: row.awards,
      }),
    }))
    .sort((a, b) => (a.net.netCost ?? Infinity) - (b.net.netCost ?? Infinity));

  return (
    <SectionCard title={title} icon="billing" headingId="net-cost">
        <p className="mb-4 text-sm text-gray-600">
          Annual figures across acceptances. Gift aid (scholarships and
          grants) reduces net cost; loans and work-study do not.
        </p>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>College</th>
                <th className="text-right">Cost</th>
                <th className="text-right">Gift aid</th>
                <th className="text-right">Loans and work-study</th>
                <th className="text-right">Net cost</th>
              </tr>
            </thead>
            <tbody>
              {computed.map(({ row, net }) => (
                <tr key={row.application_id}>
                  <td className="py-2.5">
                    {linkBase ? (
                      <Link
                        href={`${linkBase}/${row.application_id}`}
                        className="link"
                      >
                        {row.college_name}
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-900">
                        {row.college_name}
                      </span>
                    )}
                    <p className="meta">
                      {row.round
                        ? ROUND_SHORT_LABELS[row.round] ?? row.round
                        : ""}
                      {row.deposit_status === "committed" && " · Committed"}
                    </p>
                  </td>
                  <td className="py-2.5 text-right text-gray-700">
                    {formatUsd(net.cost)}
                    {net.costSource === "tuition_estimate" && (
                      <span className="ml-1 meta">est.</span>
                    )}
                  </td>
                  <td className="py-2.5 text-right text-success-700">
                    {net.giftAid > 0 ? `−${formatUsd(net.giftAid)}` : "—"}
                  </td>
                  <td className="py-2.5 text-right text-gray-700">
                    {net.otherAid > 0 ? formatUsd(net.otherAid) : "—"}
                  </td>
                  <td className="py-2.5 text-right font-semibold text-gray-900">
                    {formatUsd(net.netCost)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
    </SectionCard>
  );
}
