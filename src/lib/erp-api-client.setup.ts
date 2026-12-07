import { configureErpApiClient } from "@repo/erp-api-client";
import { registerErrorMapper } from "@repo/erp-services/errors";
import { isPathInRecoveryWhiteList } from "@repo/recovery";
import { getToken } from "@/lib/utils/token.helper";

configureErpApiClient({
    getToken,
    isPathInRecoveryWhiteList,
    useCookieProxy: false,
});

registerErrorMapper();
