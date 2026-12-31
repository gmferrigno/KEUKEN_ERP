'use client';

import { GenericStatusDot } from '@repo/custom-components';
import { LICENSE_PLANS } from '@repo/access';
import type { IFCompanyLicenseRow } from '@repo/erp-services/userContext/licenseCompany.service';
import { LICENSE_STATUS_LABELS, LICENSE_WARNING_LABELS } from '../../lib/constants';

function planLabel(plan: string | null | undefined): string {
    if (!plan) return '—';
    return LICENSE_PLANS.find((p) => p.id === plan)?.name || plan;
}

function statusDot(status: string | undefined): string {
    if (status === 'active') return 'bg-success';
    if (status === 'expired' || status === 'revoked') return 'bg-error';
    return 'bg-main/30';
}

function warningDot(warning: string | undefined): string | null {
    if (warning === 'in_grace' || warning === 'expiring_soon') return 'bg-warning';
    if (warning === 'grace_ended' || warning === 'not_yet_valid') return 'bg-error';
    return null;
}

export interface CompanyLicensesTableProps {
    rows: IFCompanyLicenseRow[];
    onSelectCompany: (companyId: string) => void;
}

export default function CompanyLicensesTable({
    rows,
    onSelectCompany,
}: CompanyLicensesTableProps) {
    return (
        <div className="overflow-x-auto rounded-dx border border-main/10">
            <table className="w-full text-left text-xs border-collapse">
                <thead>
                    <tr className="bg-primary-500/30 text-[10px] uppercase tracking-wide text-main/45">
                        <th className="px-2.5 py-1.5 font-medium">Compañía</th>
                        <th className="px-2.5 py-1.5 font-medium">Plan</th>
                        <th className="px-2.5 py-1.5 font-medium">Estado</th>
                        <th className="px-2.5 py-1.5 font-medium">Alerta</th>
                        <th className="px-2.5 py-1.5 font-medium">Catálogo</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => {
                        const lic = row.license;
                        const warnTone = warningDot(lic?.warning);

                        return (
                            <tr
                                key={row.companyId}
                                className="border-t border-main/8 hover:bg-primary-500/15 cursor-pointer transition-colors"
                                onClick={() => onSelectCompany(row.companyId)}
                            >
                                <td className="px-2.5 py-1.5 text-main font-medium truncate max-w-[14rem]">
                                    {row.companyName}
                                </td>
                                <td className="px-2.5 py-1.5 text-main/75 whitespace-nowrap">
                                    {planLabel(lic?.plan)}
                                </td>
                                <td className="px-2.5 py-1.5 whitespace-nowrap">
                                    {lic ? (
                                        <GenericStatusDot
                                            label={
                                                LICENSE_STATUS_LABELS[lic.status] || lic.status
                                            }
                                            dotColor={statusDot(lic.status)}
                                        />
                                    ) : (
                                        <GenericStatusDot
                                            label="Sin licencia"
                                            dotColor="bg-error"
                                        />
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 whitespace-nowrap">
                                    {lic?.warning && warnTone ? (
                                        <GenericStatusDot
                                            label={
                                                LICENSE_WARNING_LABELS[lic.warning] ||
                                                lic.warning
                                            }
                                            dotColor={warnTone}
                                        />
                                    ) : (
                                        <span className="text-main/35">—</span>
                                    )}
                                </td>
                                <td className="px-2.5 py-1.5 text-main/60 font-mono text-[11px] whitespace-nowrap">
                                    {lic?.catalogVersion ?? '—'}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}
