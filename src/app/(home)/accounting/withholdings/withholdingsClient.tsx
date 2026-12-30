"use client";

import { useMemo } from "react";
import { GenericTabs, type ITabItem } from "@repo/custom-components";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { useAuth } from "@/contexts/AuthContext";
import WithholdingTaxesPanel from "./components/withholdingTaxesPanel";
import WithholdingPreviewPanel from "./components/withholdingPreviewPanel";
import WithholdingRegistriesPanel from "./components/withholdingRegistriesPanel";
import WithholdingExclusionsPanel from "./components/withholdingExclusionsPanel";
import WithholdingCertificatesPanel from "./components/withholdingCertificatesPanel";
import WithholdingFilingsPanel from "./components/withholdingFilingsPanel";
import WithholdingRemittancesPanel from "./components/withholdingRemittancesPanel";
import CollectionWithholdingFilingsPanel from "./components/collectionWithholdingFilingsPanel";
import CollectionWithholdingRemittancesPanel from "./components/collectionWithholdingRemittancesPanel";
import CollectionWithholdingPreviewPanel from "./components/collectionWithholdingPreviewPanel";

const WithholdingsClient = () => {
    const { permissions, isSuperAdmin } = useAuth();

    const canView = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("view", PERMISSIONS_CONSTANTS.viewAccounting, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const canModify = useMemo(() => {
        if (isSuperAdmin) return true;
        return permissions
            ? canDo("modify", PERMISSIONS_CONSTANTS.modifyAccounting, permissions)
            : false;
    }, [permissions, isSuperAdmin]);

    const tabs: ITabItem[] = useMemo(
        () => [
            {
                id: "rules",
                label: "Reglas",
                content: <WithholdingTaxesPanel canModify={canModify} />,
            },
            {
                id: "registries",
                label: "Padrones",
                content: <WithholdingRegistriesPanel canModify={canModify} />,
            },
            {
                id: "exclusions",
                label: "Exclusiones",
                content: <WithholdingExclusionsPanel canModify={canModify} />,
            },
            {
                id: "certificates",
                label: "Certificados",
                content: <WithholdingCertificatesPanel />,
            },
            {
                id: "filings",
                label: "Lotes",
                content: <WithholdingFilingsPanel canModify={canModify} />,
            },
            {
                id: "remittances",
                label: "Remisiones",
                content: <WithholdingRemittancesPanel canModify={canModify} />,
            },
            {
                id: "preview",
                label: "Cálculo previo",
                content: <WithholdingPreviewPanel />,
            },
            {
                id: "collection-filings",
                label: "Lotes cobro",
                content: <CollectionWithholdingFilingsPanel canModify={canModify} />,
            },
            {
                id: "collection-remittances",
                label: "Remisiones cobro",
                content: (
                    <CollectionWithholdingRemittancesPanel canModify={canModify} />
                ),
            },
            {
                id: "collection-preview",
                label: "Cálculo cobro",
                content: <CollectionWithholdingPreviewPanel />,
            },
        ],
        [canModify]
    );

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver retenciones.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
            <GenericTabs
                tabs={tabs}
                variant="folder"
                defaultTabId="rules"
                keepMounted
                containerClassName="flex flex-col w-full flex-1 min-h-0"
                contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 p-1"
            />
        </div>
    );
};

export default WithholdingsClient;
