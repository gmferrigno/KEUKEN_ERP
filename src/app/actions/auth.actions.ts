'use server';

import { authService } from '@repo/erp-services/userContext/auth.service';
import { TFMeLicenseField } from '@repo/api-contracts/erp';
import { cookies, headers } from 'next/headers';

const DEFAULT_SESSION_MAX_AGE_SECONDS = 60 * 60;
const DEFAULT_REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function resolveSessionMaxAgeSeconds(expiresIn?: number): number {
    if (typeof expiresIn === 'number' && Number.isFinite(expiresIn) && expiresIn > 0) {
        return Math.floor(expiresIn);
    }
    return DEFAULT_SESSION_MAX_AGE_SECONDS;
}

function resolveRefreshMaxAgeSeconds(refreshExpiresIn?: number): number {
    if (
        typeof refreshExpiresIn === 'number' &&
        Number.isFinite(refreshExpiresIn) &&
        refreshExpiresIn > 0
    ) {
        return Math.floor(refreshExpiresIn);
    }
    return DEFAULT_REFRESH_MAX_AGE_SECONDS;
}

/**
 * Decide si las cookies de sesión van con flag Secure.
 *
 * Prioridad:
 * 1. COOKIE_SECURE=true|false (override explícito por deploy)
 * 2. x-forwarded-proto del reverse proxy
 * 3. false (permite HTTP en preprod/staging sin HTTPS)
 *
 * En producción final con HTTPS: COOKIE_SECURE=true (o confiar en x-forwarded-proto=https).
 * En preprod HTTP: COOKIE_SECURE=false.
 */
async function getIsSecure(): Promise<boolean> {
    const override = process.env.COOKIE_SECURE?.trim().toLowerCase();
    if (override === 'true' || override === '1') return true;
    if (override === 'false' || override === '0') return false;

    const headersList = await headers();
    const xForwardedProto = headersList
        .get('x-forwarded-proto')
        ?.split(',')[0]
        ?.trim()
        .toLowerCase();
    if (xForwardedProto) {
        return xForwardedProto === 'https';
    }

    return false;
}

function buildPermissionsFromProfile(profile: {
    rolesEffective?: string[] | null;
    scopesEffective?: string[] | null;
}): string[] {
    return Array.from(new Set([
        ...(profile.rolesEffective || []),
        ...(profile.scopesEffective || []),
    ]));
}

async function writeAccessCookies(options: {
    permissions: string[];
    license?: TFMeLicenseField | null;
    maxAgeSeconds: number;
    clearLicenseIfEmpty?: boolean;
}) {
    const cookieStore = await cookies();
    const isSecure = await getIsSecure();
    const maxAge = resolveSessionMaxAgeSeconds(options.maxAgeSeconds);

    cookieStore.set('permissions', encodeURIComponent(JSON.stringify(options.permissions)), {
        httpOnly: false,
        secure: isSecure,
        sameSite: 'lax',
        path: '/',
        maxAge,
    });

    if (options.license) {
        cookieStore.set('companyLicense', encodeURIComponent(JSON.stringify(options.license)), {
            httpOnly: false,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge,
        });
    } else if (options.clearLicenseIfEmpty) {
        cookieStore.delete('companyLicense');
    }
}

async function writeAuthTokenCookies(options: {
    accessToken: string;
    expiresIn?: number;
    refreshToken?: string | null;
    refreshExpiresIn?: number;
}) {
    const cookieStore = await cookies();
    const isSecure = await getIsSecure();
    const sessionMaxAge = resolveSessionMaxAgeSeconds(options.expiresIn);

    cookieStore.set('authToken', options.accessToken, {
        httpOnly: true,
        secure: isSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: sessionMaxAge,
    });

    if (options.refreshToken) {
        cookieStore.set('refreshToken', options.refreshToken, {
            httpOnly: true,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge: resolveRefreshMaxAgeSeconds(options.refreshExpiresIn),
        });
    }

    return sessionMaxAge;
}

async function renewAccessCookieMaxAges(maxAgeSeconds: number) {
    const cookieStore = await cookies();
    const isSecure = await getIsSecure();
    const maxAge = resolveSessionMaxAgeSeconds(maxAgeSeconds);

    const permissions = cookieStore.get('permissions')?.value;
    if (permissions) {
        cookieStore.set('permissions', permissions, {
            httpOnly: false,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge,
        });
    }

    const companyLicense = cookieStore.get('companyLicense')?.value;
    if (companyLicense) {
        cookieStore.set('companyLicense', companyLicense, {
            httpOnly: false,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge,
        });
    }

    const mustChangePassword = cookieStore.get('mustChangePassword')?.value;
    if (mustChangePassword) {
        cookieStore.set('mustChangePassword', mustChangePassword, {
            httpOnly: true,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge,
        });
    }
}

export async function syncAccessCookiesAction(
    companyId?: string | number | null,
    maxAgeSeconds: number = DEFAULT_SESSION_MAX_AGE_SECONDS,
) {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get('authToken')?.value;
        if (!token) {
            return { success: false as const, error: 'No auth token' };
        }

        const profileData = await authService.getProfileContext(
            token,
            companyId != null && companyId !== '' ? String(companyId) : undefined,
        );
        const permissions = buildPermissionsFromProfile(profileData);

        await writeAccessCookies({
            permissions,
            license: profileData.license ?? null,
            maxAgeSeconds,
            clearLicenseIfEmpty: true,
        });

        return {
            success: true as const,
            permissions,
            license: profileData.license ?? null,
            profileContext: profileData,
        };
    } catch (error: any) {
        console.error('Error syncing access cookies from server:', error);
        return { success: false as const, error: error?.message || 'Error syncing access cookies' };
    }
}

export async function applySessionTokensAction(input: {
    accessToken: string;
    expiresIn?: number;
    refreshToken?: string | null;
    refreshExpiresIn?: number;
}) {
    try {
        if (!input.accessToken) {
            return { success: false as const, error: 'Missing access token' };
        }
        const sessionMaxAge = await writeAuthTokenCookies({
            accessToken: input.accessToken,
            expiresIn: input.expiresIn,
            refreshToken: input.refreshToken,
            refreshExpiresIn: input.refreshExpiresIn,
        });
        await renewAccessCookieMaxAges(sessionMaxAge);
        return {
            success: true as const,
            accessToken: input.accessToken,
            expiresIn: sessionMaxAge,
        };
    } catch (error: any) {
        return {
            success: false as const,
            error: error?.message || 'Error applying session tokens',
        };
    }
}

export async function refreshSessionAction() {
    const cookieStore = await cookies();
    try {
        const refreshToken = cookieStore.get('refreshToken')?.value;
        if (!refreshToken) {
            return { success: false as const, error: 'No refresh token' };
        }

        const refreshed = await authService.refresh(refreshToken);
        const sessionMaxAge = await writeAuthTokenCookies({
            accessToken: refreshed.accessToken,
            expiresIn: refreshed.expiresIn,
            refreshToken: refreshed.refreshToken,
            refreshExpiresIn: refreshed.refreshExpiresIn,
        });
        await renewAccessCookieMaxAges(sessionMaxAge);

        return {
            success: true as const,
            accessToken: refreshed.accessToken,
            expiresIn: sessionMaxAge,
        };
    } catch (error: any) {
        cookieStore.delete('authToken');
        cookieStore.delete('refreshToken');
        return {
            success: false as const,
            error: error?.message || 'Error al renovar la sesión',
        };
    }
}

export async function loginAction(email: string, password: string) {
    try {
        const authData = await authService.login(email, password);

        const cookieStore = await cookies();
        const isSecure = await getIsSecure();
        const sessionMaxAge = await writeAuthTokenCookies({
            accessToken: authData.accessToken,
            expiresIn: authData.expiresIn,
            refreshToken: authData.refreshToken,
            refreshExpiresIn: authData.refreshExpiresIn,
        });

        if (authData.mustChangePassword) {
            cookieStore.set('mustChangePassword', '1', {
                httpOnly: true,
                secure: isSecure,
                sameSite: 'lax',
                path: '/',
                maxAge: sessionMaxAge,
            });

            return {
                success: true,
                mustChangePassword: true,
                user: {
                    ...authData.user,
                    active: true,
                    roles: [] as string[],
                },
                token: authData.accessToken,
                expiresIn: sessionMaxAge,
            };
        }

        cookieStore.delete('mustChangePassword');

        const defaultCompanyId = authData.user?.companyIds?.[0];
        const profileData = await authService.getProfileContext(authData.accessToken, defaultCompanyId);
        const permissionsArray = buildPermissionsFromProfile(profileData);

        await writeAccessCookies({
            permissions: permissionsArray,
            license: profileData.license ?? null,
            maxAgeSeconds: sessionMaxAge,
            clearLicenseIfEmpty: true,
        });

        const userWithRoles = {
            ...authData.user,
            login: profileData.login,
            active: true,
            roles: permissionsArray,
        };

        return {
            success: true,
            mustChangePassword: false,
            user: userWithRoles,
            token: authData.accessToken,
            expiresIn: sessionMaxAge,
            profileContext: profileData,
        };
    } catch (error: any) {
        return { success: false, error: error.message || 'Error al iniciar sesión' };
    }
}

export async function setMustChangePasswordCookieAction(
    required: boolean,
    maxAgeSeconds: number = DEFAULT_SESSION_MAX_AGE_SECONDS,
) {
    const cookieStore = await cookies();
    const isSecure = await getIsSecure();
    if (required) {
        cookieStore.set('mustChangePassword', '1', {
            httpOnly: true,
            secure: isSecure,
            sameSite: 'lax',
            path: '/',
            maxAge: resolveSessionMaxAgeSeconds(maxAgeSeconds),
        });
    } else {
        cookieStore.delete('mustChangePassword');
    }
    return { success: true };
}

export async function logoutAction() {
    const cookieStore = await cookies();
    const accessToken = cookieStore.get('authToken')?.value;
    const refreshToken = cookieStore.get('refreshToken')?.value;

    if (accessToken) {
        try {
            await authService.logout(accessToken, refreshToken);
        } catch (error) {
            console.error('Error calling backend logout:', error);
        }
    }

    cookieStore.delete('authToken');
    cookieStore.delete('refreshToken');
    cookieStore.delete('permissions');
    cookieStore.delete('companyLicense');
    cookieStore.delete('mustChangePassword');
}
