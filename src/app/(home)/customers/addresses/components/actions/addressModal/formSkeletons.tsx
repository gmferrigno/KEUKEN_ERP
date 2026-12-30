"use client";

import { GenericCardSkeleton } from "@repo/custom-components";
import React from "react";

const SKELETON_CLASS = "!border-variant/20";

const AddressFormSkeletons = () => (
    <>
        <GenericCardSkeleton
            title="Información general"
            rows={3}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
        <GenericCardSkeleton
            title="Ubicación"
            rows={3}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
        <GenericCardSkeleton
            title="Overrides comerciales"
            rows={2}
            className={SKELETON_CLASS}
            bodyClassName={SKELETON_CLASS}
        />
    </>
);

export default React.memo(AddressFormSkeletons);
