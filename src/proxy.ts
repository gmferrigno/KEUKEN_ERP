import { createAuthProxy } from '@repo/auth/server';

export const proxy = createAuthProxy();

export const config = {
    matcher: [
        '/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|css|js|json|woff|woff2|ttf|eot)).*)',
    ],
};
