"use client";

import { ScrollView } from "devextreme-react";
import { useEffect } from "react";
import { StructureNode } from "../types";
import StructureTreeItem from "./structureTreeItem";

interface StructureTreeViewProps {
    companies: StructureNode[];
    getChildren: (node: StructureNode) => StructureNode[];
    selectedId: string | null;
    onSelect: (node: StructureNode | null) => void;
    collapsedIds: Record<string, boolean>;
    setCollapsedIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    ancestorIds: string[];
}

const StructureTreeView = ({
    companies,
    getChildren,
    selectedId,
    onSelect,
    collapsedIds,
    setCollapsedIds,
    ancestorIds,
}: StructureTreeViewProps) => {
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

    const handleSelect = (node: StructureNode) => {
        if (selectedId === node.id) {
            onSelect(null);
            return;
        }
        onSelect(node);
    };

    return (
        <div className="h-full w-full flex flex-1 flex-col min-h-0 border border-primary-900 rounded-dx bg-primary-900">
            <div className="p-3 flex items-center justify-between gap-2 shrink-0">
                <p className="font-bold text-md">Estructura de la empresa</p>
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
                    {companies.length === 0 ? (
                        <p className="text-sm text-main/20 italic px-2 py-4 text-center bg-main/2 rounded-dx border border-dashed border-main/5">
                            No hay empresas cargadas
                        </p>
                    ) : (
                        companies.map((company) => (
                            <StructureTreeItem
                                key={company.id}
                                node={company}
                                children={getChildren(company)}
                                collapsedIds={collapsedIds}
                                setCollapsedIds={setCollapsedIds}
                                selectedId={selectedId}
                                onSelect={handleSelect}
                                getChildren={getChildren}
                            />
                        ))
                    )}
                </div>
            </ScrollView>
        </div>
    );
};

export default StructureTreeView;
