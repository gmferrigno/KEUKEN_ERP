'use client';

import { GenericStatusDot } from '@repo/custom-components';
import { IFLicenseContract } from '@repo/api-contracts/erp';
import { LICENSE_STATUS_LABELS, LICENSE_WARNING_LABELS } from '../../lib/constants';

interface LicenseBadgesProps {
    license: IFLicenseContract | null;
}

export default function LicenseBadges({ license }: LicenseBadgesProps) {
    if (!license) {
        return <GenericStatusDot label="Sin licencia" dotColor="bg-error" />;
    }

    const statusDot =
        license.status === 'active'
            ? 'bg-success'
            : license.status === 'expired' || license.status === 'revoked'
              ? 'bg-error'
              : 'bg-main/30';

    const warningDot =
        license.warning === 'in_grace' || license.warning === 'expiring_soon'
            ? 'bg-warning'
            : license.warning === 'grace_ended' || license.warning === 'not_yet_valid'
              ? 'bg-error'
              : null;

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <GenericStatusDot
                label={LICENSE_STATUS_LABELS[license.status] || license.status}
                dotColor={statusDot}
            />
            {license.warning && warningDot ? (
                <GenericStatusDot
                    label={LICENSE_WARNING_LABELS[license.warning] || license.warning}
                    dotColor={warningDot}
                />
            ) : null}
            {license.lockout ? (
                <GenericStatusDot label="Candado activo" dotColor="bg-error" />
            ) : null}
            <GenericStatusDot label={`Plan: ${license.plan}`} dotColor="bg-info" />
        </div>
    );
}
