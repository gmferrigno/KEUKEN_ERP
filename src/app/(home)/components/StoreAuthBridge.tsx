'use client';

import { useLayoutEffect } from 'react';
import { configureStoreAuth } from '@repo/store';
import { useAuth } from '@/contexts/AuthContext';

/** Cablea token/company de la app al session bridge de @repo/store en todo (home). */
export function StoreAuthBridge() {
    const auth = useAuth();

    useLayoutEffect(() => {
        configureStoreAuth({
            getToken: () => auth.token,
            getCompanyId: () => auth.currentCompany?.id,
        });
    }, [auth.token, auth.currentCompany?.id]);

    return null;
}
