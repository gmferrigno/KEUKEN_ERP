"use client";

import type { IFCustomerAddressZone } from "@repo/api-contracts/erp";
import React from "react";

export type AddressZonesSectionProps = {
    zones: IFCustomerAddressZone[];
};

/** Fuera de dxForm: listado read-only de zonas asociadas (solo edit/view). */
const AddressZonesSection = ({ zones }: AddressZonesSectionProps) => (
    <div className="p-3 rounded-dx bg-secondary-0 border border-main/35 shadow-md shadow-black/25 flex flex-col gap-3">
        <div className="flex justify-between items-center gap-3">
            <span className="text-sm font-semibold text-variant">Zonas</span>
            <span className="text-xs text-variant/75">
                {zones.length > 0 ? `${zones.length} asociada(s)` : "Sin zonas"}
            </span>
        </div>
        <div className="p-2.5 rounded-dx bg-primary-0 border border-main/10">
            {zones.length === 0 ? (
                <p className="text-xs text-main/60 m-0">
                    No hay zonas asociadas a esta dirección.
                </p>
            ) : (
                <div className="flex flex-col gap-0 overflow-hidden rounded-dx border border-variant/20">
                    <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1fr)] text-[11px] font-medium text-main/70 border-b border-variant/20">
                        <span className="px-2.5 py-1.5 border-r border-variant/20">
                            Nombre
                        </span>
                        <span className="px-2.5 py-1.5 border-r border-variant/20">
                            Código
                        </span>
                        <span className="px-2.5 py-1.5">Tipo</span>
                    </div>
                    <div className="max-h-40 overflow-y-auto custom-scrollbar">
                        {zones.map((zone, idx) => (
                            <div
                                key={zone.id || idx}
                                className={`grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1fr)] text-xs border-b border-variant/10 last:border-0 ${
                                    idx % 2 === 0
                                        ? "bg-primary-0/10"
                                        : "bg-primary-0/25"
                                }`}
                            >
                                <span className="px-2.5 py-1.5 font-medium text-main truncate border-r border-variant/10">
                                    {zone.name}
                                </span>
                                <span className="px-2.5 py-1.5 font-mono text-main/80 truncate border-r border-variant/10">
                                    {zone.code || "Sin dato"}
                                </span>
                                <span className="px-2.5 py-1.5 text-main/80 truncate">
                                    {Array.isArray(zone.zoneType) &&
                                    zone.zoneType.length > 0
                                        ? zone.zoneType.join(", ")
                                        : "Sin dato"}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    </div>
);

export default React.memo(AddressZonesSection);
