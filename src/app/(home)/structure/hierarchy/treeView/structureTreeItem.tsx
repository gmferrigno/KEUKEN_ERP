"use client";

import {
    canHaveChildren,
    STRUCTURE_ICONS,
    StructureKind,
    StructureNode,
} from "../types";

interface StructureTreeItemProps {
    node: StructureNode;
    children: StructureNode[];
    collapsedIds: Record<string, boolean>;
    setCollapsedIds: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
    selectedId: string | null;
    onSelect: (node: StructureNode) => void;
    getChildren: (node: StructureNode) => StructureNode[];
}

const kindIcon = (kind: StructureKind) => {
    if (kind === "company") return `dx-icon-${STRUCTURE_ICONS.company} text-primary-300`;
    if (kind === "branch") return `dx-icon-${STRUCTURE_ICONS.branch} text-primary-300`;
    return `dx-icon-${STRUCTURE_ICONS.post} text-focus-300`;
};

/** Nodo del árbol Empresa > Sucursal > Puesto; iconos alineados al AppHeader. */
const StructureTreeItem = ({
    node,
    children,
    collapsedIds,
    setCollapsedIds,
    selectedId,
    onSelect,
    getChildren,
}: StructureTreeItemProps) => {
    const isSelected = selectedId === node.id;
    const expandable = canHaveChildren(node.kind);
    const hasChildren = children.length > 0;
    const isCollapsed = collapsedIds[node.id] ?? true;
    const showExpand = expandable;

    const toggle = (e: React.MouseEvent) => {
        e.stopPropagation();
        setCollapsedIds((prev) => ({ ...prev, [node.id]: !isCollapsed }));
    };

    return (
        <div className="flex flex-col gap-1">
            <div
                onClick={() => {
                    onSelect(node);
                    if (isSelected || !expandable) return;
                    setCollapsedIds((prev) => ({ ...prev, [node.id]: false }));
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
                                    isCollapsed
                                        ? "dx-icon-chevronright"
                                        : "dx-icon-chevrondown"
                                }
                            />
                        </button>
                    ) : (
                        <div className="rounded-full size-[6px] mx-[4px] border-1 border-main/40 shrink-0" />
                    )}
                    <i className={`${kindIcon(node.kind)} text-[14px] shrink-0`} />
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
                    {children.length === 0 ? (
                        <p className="text-[11px] text-main/25 italic px-2 py-1">Sin hijos</p>
                    ) : (
                        children.map((child) => (
                            <StructureTreeItem
                                key={`${node.id}:${child.kind}:${child.id}`}
                                node={child}
                                children={getChildren(child)}
                                collapsedIds={collapsedIds}
                                setCollapsedIds={setCollapsedIds}
                                selectedId={selectedId}
                                onSelect={onSelect}
                                getChildren={getChildren}
                            />
                        ))
                    )}
                </div>
            )}
        </div>
    );
};

export default StructureTreeItem;
