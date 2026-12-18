'use client';

import {
    applySessionTokensAction,
    loginAction,
    logoutAction,
    refreshSessionAction,
    setMustChangePasswordCookieAction,
    syncAccessCookiesAction,
} from '@/app/actions/auth.actions';
import {
    AuthProvider as BaseAuthProvider,
    useAuth,
    useAuthPermissions,
    useAuthProfile,
    useAuthSession,
    type AuthServerActions,
} from '@repo/auth';
import type { ReactNode } from 'react';

const authActions: AuthServerActions = {
    loginAction,
    logoutAction,
    refreshSessionAction,
    applySessionTokensAction,
    syncAccessCookiesAction,
    setMustChangePasswordCookieAction,
};

export function AuthProvider({ children }: { children: ReactNode }) {
    return <BaseAuthProvider actions={authActions}>{children}</BaseAuthProvider>;
}

export { useAuth, useAuthSession, useAuthProfile, useAuthPermissions };
