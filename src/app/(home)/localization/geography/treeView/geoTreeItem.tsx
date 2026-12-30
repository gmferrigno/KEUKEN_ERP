"use client";

import { GeoKind, GeoNode } from "../types";

interface GeoTreeItemProps {
    node: GeoNode;
    children: GeoNode[];
    collapsedIds: Record<string, boolean>;
    setCollapsedIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    selectedId: string | null;
    onSelect: (node: GeoNode) => void;
    onExpand: (node: GeoNode) => void;
    getChildren: (node: GeoNode) => GeoNode[];
    loadingIds: Record<string, boolean>;
}

const kindIcon = (kind: GeoKind, hasChildren: boolean) => {
    if (kind === "country") return "dx-icon-globe text-primary-300";
    if (kind === "state") return "dx-icon-map text-primary-300";
    return hasChildren ? "dx-icon-folder text-primary-300" : "dx-icon-home text-focus-300";
};

/** Nodo del árbol geográfico; al expandir dispara lazy-load del nivel hijo. */
const GeoTreeItem = ({
    node,
    children,
    collapsedIds,
    setCollapsedIds,
    selectedId,
    onSelect,
    onExpand,
    getChildren,
    loadingIds,
}: GeoTreeItemProps) => {
    const isSelected = selectedId === node.id;
    const canHaveChildren = node.kind !== "city";
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedIds[node.id] ?? true;
    const isLoading = Boolean(loadingIds[node.id]);
    const showExpand = canHaveChildren;

    const toggle = (e: React.MouseEvent) => {
        e.stopPropagation();
        const nextCollapsed = !isCollapsed;
        setCollapsedIds((prev) => ({ ...prev, [node.id]: nextCollapsed }));
        if (!nextCollapsed) onExpand(node);
    };

    return (
        <div className="flex flex-col gap-1">
            <div
                onClick={() => {
                    onSelect(node);
                    if (isSelected || !canHaveChildren) return;
                    setCollapsedIds((prev) => ({ ...prev, [node.id]: false }));
                    onExpand(node);
                }}
                className={`flex justify-between items-center p-2 rounded-dx border-1 transition-all cursor-pointer
                    ${showExpand ? "bg-primary-900" : "bg-primary-500/80"}
                    ${isSelected ? "border-focus-100 !bg-primary-500 shadow-sm shadow-black/10" : "border-none hover:bg-primary-500"}`}
            >
                <div className="flex items-center gap-2 overflow-hidden min-w-0">
                    {showExpand ? (
                        <button
                            type="button"
                            onClick={toggle}
                            className="text-sm text-main/40 hover:text-main transition-colors shrink-0"
                        >
                            <i
                                className={
                                    isLoading
                                        ? "dx-icon-refresh dx-icon-spin"
                                        : isCollapsed
                                          ? "dx-icon-chevronright"
                                          : "dx-icon-chevrondown"
                                }
                            />
                        </button>
                    ) : (
                        <div className="rounded-full size-[6px] mx-[4px] border-1 border-main/40 shrink-0" />
                    )}
                    <i
                        className={`${kindIcon(node.kind, hasChildren)} text-[14px] shrink-0`}
                    />
                    <div className="flex flex-col min-w-0">
                        <span className="text-xs text-main/50 leading-none font-mono truncate">
                            {node.code}
                        </span>
                        <span
                            className={`text-sm truncate ${isSelected ? "text-focus-100 font-bold" : "text-focus-200"}`}
                        >
                            {node.name}
                        </span>
                    </div>
                </div>
                {hasChildren && (
                    <span className="text-[10px] text-main/40 font-medium shrink-0 ml-2">
                        {children.length}
                    </span>
                )}
            </div>

            {!isCollapsed && showExpand && (
                <div className="flex flex-col gap-1 ml-3 border-l border-main/10 pl-2">
                    {isLoading && children.length === 0 ? (
                        <p className="text-[11px] text-main/30 italic px-2 py-1">Cargando…</p>
                    ) : children.length === 0 ? (
                        <p className="text-[11px] text-main/25 italic px-2 py-1">Sin hijos</p>
                    ) : (
                        children.map((child) => (
                            <GeoTreeItem
                                key={child.id}
                                node={child}
                                children={getChildren(child)}
                                collapsedIds={collapsedIds}
                                setCollapsedIds={setCollapsedIds}
                                selectedId={selectedId}
                                onSelect={onSelect}
                                onExpand={onExpand}
                                getChildren={getChildren}
                                loadingIds={loadingIds}
                            />
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

export default GeoTreeItem;
