"use client";

import { GenericCardSkeleton } from "@repo/custom-components";
import React from "react";

const SKELETON_CLASS = "!border-variant/20";

const TaxFormSkeletons = () => (
    <>
        <GenericCardSkeleton
            title="Información general"
            rows={3}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
        <GenericCardSkeleton
            title="Parámetros de cálculo"
            rows={2}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
        <GenericCardSkeleton
            title="Cuentas y autoridad"
            rows={2}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
        <GenericCardSkeleton
            title="Opciones"
            rows={1}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
    </>
);

export default React.memo(TaxFormSkeletons);
