"use client";

import { useMemo } from "react";
import { GenericTabs, type ITabItem } from "@repo/custom-components";
import { canDo, PERMISSIONS_CONSTANTS } from "@repo/access";
import { useAuth } from "@/contexts/AuthContext";
import PerceptionRegistriesPanel from "./components/perceptionRegistriesPanel";
import PerceptionPreviewPanel from "./components/perceptionPreviewPanel";

const PerceptionsClient = () => {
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
                id: "registries",
                label: "Padrones",
                content: <PerceptionRegistriesPanel canModify={canModify} />,
            },
            {
                id: "preview",
                label: "Cálculo previo",
                content: <PerceptionPreviewPanel />,
            },
        ],
        [canModify]
    );

    if (permissions && !canView) {
        return (
            <div className="flex items-center justify-center h-full text-sm text-main/60">
                No tenés permiso para ver percepciones.
            </div>
        );
    }

    return (
        <div className="flex flex-col w-full h-full min-h-0 overflow-hidden">
            <GenericTabs
                tabs={tabs}
                variant="folder"
                defaultTabId="registries"
                keepMounted
                containerClassName="flex flex-col w-full flex-1 min-h-0"
                contentClassName="flex-1 min-h-0 overflow-hidden flex flex-col relative bg-primary-500 border border-main/20 p-1"
            />
        </div>
    );
};

export default PerceptionsClient;
