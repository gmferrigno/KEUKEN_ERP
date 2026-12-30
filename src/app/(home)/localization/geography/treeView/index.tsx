"use client";

import { ScrollView } from "devextreme-react";
import { useEffect, useMemo } from "react";
import { GeoNode } from "../types";
import GeoTreeItem from "./geoTreeItem";

interface GeoTreeViewProps {
    countries: GeoNode[];
    getChildren: (node: GeoNode) => GeoNode[];
    selectedId: string | null;
    onSelect: (node: GeoNode | null) => void;
    onExpand: (node: GeoNode) => void;
    collapsedIds: Record<string, boolean>;
    setCollapsedIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    loadingIds: Record<string, boolean>;
    ancestorIds: string[];
}

const GeoTreeView = ({
    countries,
    getChildren,
    selectedId,
    onSelect,
    onExpand,
    collapsedIds,
    setCollapsedIds,
    loadingIds,
    ancestorIds,
}: GeoTreeViewProps) => {
    const sortedCountries = useMemo(
        () =>
            [...countries].sort((a, b) =>
                (a.code || a.name).localeCompare(b.code || b.name, "es", {
                    sensitivity: "base",
                })
            ),
        [countries]
    );

    useEffect(() => {
        if (!selectedId || ancestorIds.length === 0) return;
        setCollapsedIds((prev) => {
            const next = { ...prev };
            let changed = false;
            for (const id of ancestorIds) {
                if (next[id] !== false) {
                    next[id] = false;
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [selectedId, ancestorIds, setCollapsedIds]);

    const handleSelect = (node: GeoNode) => {
        if (selectedId === node.id) {
            onSelect(null);
            return;
        }
        onSelect(node);
    };

    return (
        <div className="h-full w-full flex flex-1 flex-col min-h-0 border border-primary-900 rounded-dx bg-primary-900">
            <div className="p-3 flex items-center justify-between gap-2 shrink-0">
                <p className="font-bold text-md">Árbol geográfico</p>
                {selectedId && (
                    <button
                        type="button"
                        onClick={() => onSelect(null)}
                        className="text-[11px] text-main/50 hover:text-main transition-colors"
                    >
                        Limpiar
                    </button>
                )}
            </div>
            <ScrollView
                direction="vertical"
                showScrollbar="onHover"
                useNative={false}
                scrollByContent={true}
                bounceEnabled={false}
                width="auto"
                height="100%"
                className="pb-5 bg-primary-950 rounded-b-dx"
            >
                <div className="flex flex-col gap-2 p-2">
                    {sortedCountries.length === 0 ? (
                        <p className="text-sm text-main/20 italic px-2 py-4 text-center bg-main/2 rounded-dx border border-dashed border-main/5">
                            No hay países cargados
                        </p>
                    ) : (
                        sortedCountries.map((country) => (
                            <GeoTreeItem
                                key={country.id}
                                node={country}
                                children={getChildren(country)}
                                collapsedIds={collapsedIds}
                                setCollapsedIds={setCollapsedIds}
                                selectedId={selectedId}
                                onSelect={handleSelect}
                                onExpand={onExpand}
                                getChildren={getChildren}
                                loadingIds={loadingIds}
                            />
                        ))
                    )}
                </div>
            </ScrollView>
        </div>
    );
};

export default GeoTreeView;
