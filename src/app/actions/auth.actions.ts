'use server';

import {
    applySessionTokensServer,
    loginServer,
    logoutServer,
    refreshSessionServer,
    setMustChangePasswordCookieServer,
    syncAccessCookiesServer,
} from '@repo/auth/server';
import type { ApplySessionTokensInput } from '@repo/auth';

export async function syncAccessCookiesAction(
    companyId?: string | number | null,
    maxAgeSeconds?: number,
) {
    return syncAccessCookiesServer(companyId, maxAgeSeconds);
}

export async function applySessionTokensAction(input: ApplySessionTokensInput) {
    return applySessionTokensServer(input);
}

export async function refreshSessionAction() {
    return refreshSessionServer();
}

export async function loginAction(email: string, password: string) {
    return loginServer(email, password);
}

export async function setMustChangePasswordCookieAction(
    required: boolean,
    maxAgeSeconds?: number,
) {
    return setMustChangePasswordCookieServer(required, maxAgeSeconds);
}

export async function logoutAction() {
    return logoutServer();
}
