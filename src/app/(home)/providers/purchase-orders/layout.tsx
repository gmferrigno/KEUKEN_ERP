import ModuleAccessLayout from "@/components/ModuleAccessLayout";
import type { ReactNode } from "react";

export default function PurchaseOrdersLayout({ children }: { children: ReactNode }) {
    return <ModuleAccessLayout module="procurement">{children}</ModuleAccessLayout>;
}
