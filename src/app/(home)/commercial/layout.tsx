import ModuleAccessLayout from '@/components/ModuleAccessLayout';
import type { ReactNode } from 'react';

export default function CommercialLayout({ children }: { children: ReactNode }) {
    return <ModuleAccessLayout module="commercial">{children}</ModuleAccessLayout>;
}
