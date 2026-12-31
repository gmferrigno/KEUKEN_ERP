"use client";

import WithholdingPreviewPanel from "./withholdingPreviewPanel";
import CollectionWithholdingPreviewPanel from "./collectionWithholdingPreviewPanel";

/** Tab unificada de cálculos previos (pago y cobro). */
export default function WithholdingCalculationsPanel() {
    return (
        <div className="flex flex-col xl:flex-row w-full h-full min-h-0 gap-2 p-1 overflow-y-auto items-start">
            <div className="w-full xl:w-1/2 min-w-0 shrink-0">
                <WithholdingPreviewPanel />
            </div>
            <div className="w-full xl:w-1/2 min-w-0 shrink-0">
                <CollectionWithholdingPreviewPanel />
            </div>
        </div>
    );
}
