"use client";


import { useRecovery, RECOVERY_ENTITIES } from "@repo/recovery";
import { useLayoutEffect, useMemo, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { ProductUiProvider } from "@repo/domain-ui/products/runtime";
import type { ProductUiRuntimeConfig } from "@repo/domain-ui/products/runtime";
import PERMISSIONS_CONSTANTS from "@repo/access";
import { canDo } from "@repo/access";
import { configureStoreAuth } from "@repo/store";
import MetadataFieldsClient from "@/components/metadata/MetadataFieldsClient";
import { ClusterManagerModal } from "@/app/(home)/audiences/components";

export function ProductUiBridge({ children }: { children: ReactNode }) {
    const auth = useAuth();
    const recovery = useRecovery();

    useLayoutEffect(() => {
        configureStoreAuth({
            getToken: () => auth.token,
            getCompanyId: () => auth.currentCompany?.id,
        });
    }, [auth.token, auth.currentCompany?.id]);

    const value = useMemo<ProductUiRuntimeConfig>(
        () => ({
            auth,
            recovery,
            canDo,
            permissions: PERMISSIONS_CONSTANTS,
            recoveryEntities: RECOVERY_ENTITIES as unknown as ProductUiRuntimeConfig["recoveryEntities"],
            slots: {
                MetadataFieldsClient,
                ClusterManagerModal,
            },
        }),
        [auth, recovery]
    );

    return <ProductUiProvider value={value}>{children}</ProductUiProvider>;
}
