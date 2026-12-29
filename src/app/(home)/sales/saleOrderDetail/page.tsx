'use client';

import { Suspense } from "react";
import SaleOrderDetailClient from ".";

export default function SaleOrderDetailPage() {
    return (
        <Suspense fallback={
            <div className="flex-1 flex items-center justify-center h-full min-h-[400px]">
                <p className="text-main/60 text-sm animate-pulse">Cargando...</p>
            </div>
        }>
            <SaleOrderDetailClient />
        </Suspense>
    );
}
