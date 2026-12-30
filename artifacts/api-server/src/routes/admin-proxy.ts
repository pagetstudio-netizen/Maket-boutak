import { Router, type IRouter, type Request, type Response } from "express";
import { timingSafeEqual } from "node:crypto";
import { Readable } from "node:stream";
import {
  AdminLoginBody,
  AdminLoginResponse,
  GetAdminTurnstileConfigResponse,
  AdminLogoutResponse,
  GetAdminSessionResponse,
  GetAdminApiHealthResponse,
  GetAdminPanelAccessResponse,
  GetAdminDashboardResponse,
  UpdateAdminDashboardCommissionSettingsBody,
  UpdateAdminDashboardCommissionSettingsResponse,
  ResetAdminDashboardStatisticsResponse,
  ListAdminUsersResponse,
  ListAdminShopsResponse,
  ListAdminProductsResponse,
  ListAdminOrdersResponse,
  GetAdminFinanceResponse,
  ListAdminWithdrawalsResponse,
  ListAdminReportsResponse,
  ListAdminKycResponse,
  GetAdminKycSubmissionResponse,
  ListAdminCertificationsResponse,
  ListAdminAuditEventsResponse,
  ListAdminNotificationsQueryParams,
  ListAdminNotificationsResponse,
  GetAdminNotificationAudienceCountQueryParams,
  GetAdminNotificationAudienceCountResponse,
  GetAdminNotificationBroadcastStatusParams,
  GetAdminNotificationBroadcastStatusResponse,
  BroadcastAdminNotificationBody,
  BroadcastAdminNotificationResponse,
  ListAdminAccountsQueryParams,
  ListAdminAccountsResponse,
  CreateAdminAccountBody,
  CreateAdminAccountResponse,
  UpdateAdminAccountRoleParams,
  UpdateAdminAccountRoleBody,
  UpdateAdminAccountRoleResponse,
  ListAdminRefundsQueryParams,
  ListAdminRefundsResponse,
  ListAdminFinanceTransactionsQueryParams,
  ListAdminFinanceTransactionsResponse,
  ListAdminWithdrawalAccountsQueryParams,
  ListAdminWithdrawalAccountsResponse,
  SaveAdminWithdrawalAccountBody,
  SaveAdminWithdrawalAccountResponse,
  AdjustAdminSellerBalanceParams,
  AdjustAdminSellerBalanceBody,
  AdjustAdminSellerBalanceResponse,
  ListAdminSecurityEventsQueryParams,
  ListAdminSecurityEventsResponse,
  ListAdminSecurityDevicesQueryParams,
  ListAdminSecurityDevicesResponse,
  ListAdminSecurityDeviceEventsQueryParams,
  ListAdminSecurityDeviceEventsResponse,
  ListAdminSecurityRisksQueryParams,
  ListAdminSecurityRisksResponse,
  ListAdminIpBlocksQueryParams,
  ListAdminIpBlocksResponse,
  GetAdminShareConfigResponse,
  GetAdminPaymentConfigResponse,
  GetAdminPaymentProviderConfigResponse,
  GetAdminSellerAdsPricingResponse,
  ListAdminSellerAdsQueryParams,
  ListAdminSellerAdsResponse,
  UpdateAdminSellerAdsPricingBody,
  UpdateAdminSellerAdsPricingResponse,
  ActivateAdminSellerAdParams,
  ActivateAdminSellerAdBody,
  ActivateAdminSellerAdResponse,
  GetAdminPlatformControlsResponse,
  GetAdminSupportContactResponse,
  GetAdminReferralConfigResponse,
  GetAdminLoyaltyWheelConfigResponse,
  GetAdminShareStatsQueryParams,
  GetAdminShareStatsResponse,
  UpdateAdminShareConfigBody,
  UpdateAdminShareConfigResponse,
  UpdateAdminPaymentConfigBody,
  UpdateAdminPaymentConfigResponse,
  UpdateAdminPaymentProviderConfigBody,
  UpdateAdminPaymentProviderConfigResponse,
  ListAdminProviderTransactionsQueryParams,
  ListAdminProviderTransactionsResponse,
  VerifyAdminProviderTransactionParams,
  VerifyAdminProviderTransactionResponse,
  ListAdminTransactionsQueryParams,
  ListAdminTransactionsResponse,
  GetAdminTransactionParams,
  GetAdminTransactionResponse,
  VerifyAdminTransactionParams,
  VerifyAdminTransactionResponse,
  UpdateAdminPlatformControlsBody,
  UpdateAdminPlatformControlsResponse,
  UpdateAdminSupportContactBody,
  UpdateAdminSupportContactResponse,
  UpdateAdminReferralConfigBody,
  UpdateAdminReferralConfigResponse,
  UpdateAdminLoyaltyWheelConfigBody,
  UpdateAdminLoyaltyWheelConfigResponse,
  ListAdminNegotiationsResponse,
  ListAdminNegotiationModerationLogsResponse,
  CloseAdminNegotiationParams,
  CloseAdminNegotiationResponse,
  GetAdminAppUpdatePolicyResponse,
  UpdateAdminAppUpdatePolicyBody,
  UpdateAdminAppUpdatePolicyResponse,
  GetAdminAppUpdateStatsQueryParams,
  GetAdminAppUpdateStatsResponse,
  UploadAdminAppUpdateBannerResponse,
  GetAdminVisualIdentityResponse,
  UpdateAdminVisualIdentityBody,
  UpdateAdminVisualIdentityResponse,
  UploadAdminVisualIdentityIconImageParams,
  UploadAdminVisualIdentityIconImageResponse,
  ListAdminHomeBannersResponse,
  ImportOfficialHomeBannersBody,
  CreateAdminHomeBannerBody,
  CreateAdminHomeBannerResponse,
  UploadAdminHomeBannerImageResponse,
  ReorderAdminHomeBannersBody,
  ReorderAdminHomeBannersResponse,
  UpdateAdminHomeBannerParams,
  UpdateAdminHomeBannerBody,
  UpdateAdminHomeBannerResponse,
  DeleteAdminHomeBannerParams,
  DeleteAdminHomeBannerResponse,
  CreateAdminIpBlockBody,
  CreateAdminIpBlockResponse,
  UnblockAdminIpParams,
  UnblockAdminIpBody,
  UnblockAdminIpResponse,
  MarkAdminNotificationReadParams,
  MarkAdminNotificationReadResponse,
  SetAdminUserStatusBody,
  SetAdminUserReferralCodeBody,
  SetAdminUserReferralCodeResponse,
  GetAdminUserParams,
  GetAdminUserResponse,
  UpdateAdminUserParams,
  UpdateAdminUserBody,
  UpdateAdminUserResponse,
  ResetAdminUserPasswordParams,
  ResetAdminUserPasswordBody,
  ResetAdminUserPasswordResponse,
  PermanentlyDeleteAdminUserParams,
  PermanentlyDeleteAdminUserBody,
  PermanentlyDeleteAdminUserResponse,
  GetAdminUserReferralsQueryParams,
  GetAdminUserReferralsResponse,
  ListAdminReferralWalletsQueryParams,
  ListAdminReferralWalletsResponse,
  AdjustAdminReferralWalletParams,
  AdjustAdminReferralWalletBody,
  AdjustAdminReferralWalletResponse,
  SetAdminShopStatusBody,
  GetAdminShopParams,
  GetAdminShopResponse,
  UpdateAdminShopParams,
  UpdateAdminShopBody,
  UpdateAdminShopResponse,
  SetAdminProductStatusBody,
  RemoveAdminProductParams,
  RemoveAdminProductBody,
  RemoveAdminProductResponse,
  SetAdminOrderPaymentBody,
  ExecuteAdminRefundPayoutBody,
  ExecuteAdminRefundPayoutParams,
  ExecuteAdminRefundPayoutResponse,
  CheckAdminRefundPayoutParams,
  CheckAdminRefundPayoutResponse,
  SetAdminWithdrawalStatusBody,
  SetAdminReportStatusBody,
  ReviewAdminKycBody,
  ConfirmAdminCertificationPaymentBody,
  ListAdminUsersQueryParams,
  ListAdminShopsQueryParams,
  ListAdminProductsQueryParams,
  ListAdminOrdersQueryParams,
  GetAdminDashboardQueryParams,
  GetAdminFinanceQueryParams,
  ListAdminWithdrawalsQueryParams,
  ListAdminReportsQueryParams,
  ListAdminKycQueryParams,
  GetAdminKycSubmissionParams,
  ListAdminCertificationsQueryParams,
  ListAdminAuditEventsQueryParams,
  GetAdminKycFileParams,
  SetAdminUserStatusParams,
  SetAdminUserReferralCodeParams,
  SetAdminShopStatusParams,
  SetAdminProductStatusParams,
  SetAdminOrderPaymentParams,
  SetAdminWithdrawalStatusParams,
  SetAdminReportStatusParams,
  ReviewAdminKycParams,
  ConfirmAdminCertificationPaymentParams,
} from "@workspace/api-zod";
import { logger } from "../lib/logger";

type Schema<T> = { parse: (value: unknown) => T };

const router: IRouter = Router();
const upstreamTimeoutMs = 20_000;
let cachedPleskHealth: { expiresAt: number; status: "ok" | "unavailable"; error?: string } | undefined;
const adminSessionCookieName = "__Secure-teko_admin_session";
const adminSessionCookiePath = "/api/admin-proxy";
const adminSessionTokenPattern = /^[A-Za-z0-9_-]{32,128}$/;
const queryAllowlist = new Set([
  "period",
  "fromDate",
  "toDate",
  "search",
  "shopId",
  "userId",
  "role",
  "status",
  "paymentStatus",
  "readStatus",
  "audience",
  "popup",
  "type",
  "severity",
  "state",
  "page",
  "pageSize",
]);

function adminSessionCookieToken(req: Request): string | null {
  const matches = String(req.headers.cookie || "")
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${adminSessionCookieName}=`));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(adminSessionCookieName.length + 1);
  return adminSessionTokenPattern.test(token) ? token : null;
}

function clearAdminSessionCookie(res: Response): void {
  res.clearCookie(adminSessionCookieName, {
    httpOnly: true,
    secure: true,
    sameSite: "strict",
    path: adminSessionCookiePath,
  });
}

function configuredPanelUrl(): URL | null {
  const raw = String(process.env.RESPONSABLE_PANEL_URL || "").trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    const configuredPath = url.pathname.replace(/\/+$/, "") || "/";
    if (configuredPath === "/" || configuredPath.toLowerCase() === "/login") return null;
    return url;
  } catch {
    return null;
  }
}

function matchesConfiguredAdminCredentials(email: string, password: string): boolean {
  const expectedEmail = String(process.env.RESPONSABLE_EMAIL || "").trim().toLowerCase();
  const expectedPassword = String(process.env.RESPONSABLE_PASSWORD || "");
  if (!expectedEmail || !expectedPassword) {
    throw Object.assign(new Error("Administrator sign-in is not configured."), {
      status: 503,
      code: "ADMIN_CREDENTIALS_NOT_CONFIGURED",
    });
  }

  const actualEmail = Buffer.from(String(email || "").trim().toLowerCase(), "utf8");
  const configuredEmail = Buffer.from(expectedEmail, "utf8");
  const actualPassword = Buffer.from(String(password || ""), "utf8");
  const configuredPassword = Buffer.from(expectedPassword, "utf8");
  const emailMatches = actualEmail.length === configuredEmail.length
    && timingSafeEqual(actualEmail, configuredEmail);
  const passwordMatches = actualPassword.length === configuredPassword.length
    && timingSafeEqual(actualPassword, configuredPassword);
  return emailMatches && passwordMatches;
}

function isConfiguredPanelRequest(
  req: Request,
  {
    requireLoginPath = false,
    requirePanelPath = false,
  }: { requireLoginPath?: boolean; requirePanelPath?: boolean } = {},
): boolean {
  const configuredUrl = configuredPanelUrl();
  if (!configuredUrl) return false;

  const forwardedHost = req.get("x-forwarded-host");
  const requestHost = (forwardedHost || req.get("host") || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  if (!requestHost || requestHost !== configuredUrl.host.toLowerCase()) return false;

  const originOrReferer = requireLoginPath || requirePanelPath
    ? req.get("referer")
    : req.get("origin") || req.get("referer");
  if (!originOrReferer) return !requireLoginPath && !requirePanelPath;
  try {
    const sourceUrl = new URL(originOrReferer);
    if (sourceUrl.origin !== configuredUrl.origin) return false;
    if (!requireLoginPath && !requirePanelPath) return true;

    const configuredPath = configuredUrl.pathname.replace(/\/+$/, "") || "/";
      const expectedLoginPath = configuredPath.toLowerCase().endsWith("/login")
        ? configuredPath
        : `${configuredPath}/login`;
    const sourcePath = sourceUrl.pathname.replace(/\/+$/, "") || "/";
    if (requireLoginPath) return sourcePath === expectedLoginPath;

    const panelBasePath = expectedLoginPath.slice(0, -"/login".length) || "/";
    return sourcePath === panelBasePath
      || panelBasePath === "/"
      || sourcePath.startsWith(`${panelBasePath}/`);
  } catch {
    return false;
  }
}

function getPleskBaseUrl(): URL {
  const value = String(process.env.TEKO_PLESK_API_BASE_URL || "").trim();
  if (!value) {
    throw Object.assign(new Error("Plesk API is not configured."), {
      status: 503,
      code: "PLESK_API_NOT_CONFIGURED",
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw Object.assign(new Error("Plesk API base URL is invalid."), {
      status: 503,
      code: "PLESK_API_CONFIGURATION_INVALID",
    });
  }

  if (
    parsed.protocol !== "https:" ||
    parsed.pathname !== "/" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash
  ) {
    throw Object.assign(new Error("Plesk API must use an HTTPS origin without a path."), {
      status: 503,
      code: "PLESK_API_CONFIGURATION_INVALID",
    });
  }

  parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  return parsed;
}

router.get("/admin-proxy/panel-access", (req, res) => {
  res
    .setHeader("Cache-Control", "no-store, private")
    .json(GetAdminPanelAccessResponse.parse({
      allowed: isConfiguredPanelRequest(req, { requirePanelPath: true }),
    }));
});

router.use((req, res, next) => {
  if (isConfiguredPanelRequest(req)) {
    next();
    return;
  }
  res
    .status(404)
    .setHeader("Cache-Control", "no-store, private")
    .json({ error: "NOT_FOUND" });
});

function validatedId(value: unknown): string {
  const id = String(value || "");
  if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) {
    throw Object.assign(new Error("Invalid entity identifier."), {
      status: 400,
      code: "INVALID_ENTITY_ID",
    });
  }
  return id;
}

function queryString(value: unknown, schema: Schema<Record<string, unknown>>): string {
  const parsed = schema.parse(value);
  const params = new URLSearchParams();
  for (const [key, raw] of Object.entries(parsed)) {
    if (!queryAllowlist.has(key) || raw === undefined || raw === null || raw === "") continue;
    params.set(key, String(raw));
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

router.get("/admin-proxy/health", async (req, res) => {
  if (cachedPleskHealth && cachedPleskHealth.expiresAt > Date.now()) {
    res.status(cachedPleskHealth.status === "ok" ? 200 : 503)
      .setHeader("Cache-Control", "no-store, private")
      .json(GetAdminApiHealthResponse.parse(cachedPleskHealth));
    return;
  }
  try {
    const baseUrl = getPleskBaseUrl();
    const upstream = await fetch(new URL("/health", baseUrl), {
      headers: { accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(5_000),
    });
    const body = await upstream.json().catch(() => null) as { ok?: unknown } | null;
    const status = upstream.ok && body?.ok === true ? "ok" : "unavailable";
    cachedPleskHealth = {
      expiresAt: Date.now() + 5_000,
      status,
      ...(status === "unavailable" ? { error: "PLESK_API_UNAVAILABLE" } : {}),
    };
    res.status(status === "ok" ? 200 : 503)
      .setHeader("Cache-Control", "no-store, private")
      .json(GetAdminApiHealthResponse.parse(cachedPleskHealth));
  } catch (error) {
    const code = typeof (error as { code?: unknown })?.code === "string"
      ? String((error as { code: string }).code)
      : "PLESK_API_UNAVAILABLE";
    const result = { expiresAt: Date.now() + 5_000, status: "unavailable" as const, error: code };
    cachedPleskHealth = result;
    req.log.warn({ code }, "Plesk API health check unavailable");
    res.status(503)
      .setHeader("Cache-Control", "no-store, private")
      .json(GetAdminApiHealthResponse.parse(result));
  }
});

async function proxyRequest(
  req: Request,
  res: Response,
  options: {
    method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    upstreamPath: string;
    query?: string;
    bodySchema?: Schema<unknown>;
    responseSchema?: Schema<unknown>;
    binary?: boolean;
    streamBody?: boolean;
  },
): Promise<void> {
  const suppliedAuthorization = String(req.headers.authorization || "");
  const bearerToken = suppliedAuthorization.startsWith("Bearer ")
    ? suppliedAuthorization.slice(7).trim()
    : "";
  const sessionToken = adminSessionTokenPattern.test(bearerToken)
    ? bearerToken
    : adminSessionCookieToken(req);
  const authorization = sessionToken ? `Bearer ${sessionToken}` : "";
  const isLogin = options.upstreamPath === "/v1/admin/auth/login";
  const isTurnstileConfig = options.upstreamPath === "/v1/admin/auth/turnstile-config";
  if (isLogin && !isConfiguredPanelRequest(req, { requireLoginPath: true })) {
    res.status(404).json({ error: "NOT_FOUND" });
    return;
  }
  if (isTurnstileConfig && !isConfiguredPanelRequest(req, { requirePanelPath: true })) {
    res.status(404).json({ error: "NOT_FOUND" });
    return;
  }
  if (!isLogin && !isTurnstileConfig && !sessionToken) {
    res.status(401).json({ error: "AUTH_REQUIRED", message: "Sign in to continue." });
    return;
  }

  const body = options.bodySchema ? options.bodySchema.parse(req.body) : undefined;
  if (isLogin) {
    const credentials = body as { email: string; password: string };
    if (!matchesConfiguredAdminCredentials(credentials.email, credentials.password)) {
      req.log.warn({ code: "ADMIN_SECRET_CREDENTIAL_MISMATCH" }, "Administrator login rejected by server-side credential check");
      res.status(401).json({
        error: "INVALID_CREDENTIALS",
        message: "Email ou mot de passe incorrect.",
      });
      return;
    }
  }
  const baseUrl = getPleskBaseUrl();
  const target = new URL(
    `${options.upstreamPath}${options.query || ""}`,
    `${baseUrl.origin}${baseUrl.pathname}/`,
  );
  const headers = new Headers({ accept: options.binary ? "image/*" : "application/json" });
  if (!isLogin && !isTurnstileConfig) headers.set("authorization", authorization);
  if (body !== undefined) headers.set("content-type", "application/json");
  if (options.streamBody) {
    headers.set("content-type", req.get("content-type") || "application/octet-stream");
    const contentLength = req.get("content-length");
    if (contentLength) headers.set("content-length", contentLength);
  }

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(target, {
      method: options.method,
      headers,
      body: options.streamBody
        ? Readable.toWeb(req) as ReadableStream<Uint8Array>
        : body === undefined ? undefined : JSON.stringify(body),
      ...(options.streamBody ? { duplex: "half" } : {}),
      redirect: "manual",
      signal: AbortSignal.timeout(options.streamBody ? 90_000 : upstreamTimeoutMs),
    });
  } catch (error) {
    req.log.error({ err: error }, "Plesk administrator API request failed");
    res.status(502).json({
      error: "PLESK_API_UNAVAILABLE",
      message: "The TEKO API could not be reached. Check its server URL and availability.",
    });
    return;
  }

  if (upstream.status >= 300 && upstream.status < 400) {
    req.log.warn({ status: upstream.status }, "Plesk API returned an unexpected redirect");
    res.status(502).json({
      error: "PLESK_API_REDIRECT",
      message: "The TEKO API returned an unexpected redirect.",
    });
    return;
  }

  const contentType = upstream.headers.get("content-type") || "application/json";
  res.status(upstream.status);
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (options.binary) {
    res.setHeader("Content-Type", contentType);
    res.end(Buffer.from(await upstream.arrayBuffer()));
    return;
  }

  const data: unknown = await upstream.json().catch(() => null);
  if (!upstream.ok) {
    if (options.upstreamPath === "/v1/admin/auth/me") clearAdminSessionCookie(res);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.json(data || { error: "PLESK_API_ERROR", message: "The TEKO API rejected the request." });
    return;
  }

  const response = options.responseSchema ? options.responseSchema.parse(data) : data;
  if (isLogin) {
    const session = response as { token?: unknown; expiresAt?: unknown };
    const token = typeof session?.token === "string" ? session.token : "";
    const expiresAt = typeof session?.expiresAt === "string" ? Date.parse(session.expiresAt) : NaN;
    const maxAge = Math.min(24 * 60 * 60 * 1000, expiresAt - Date.now());
    if (adminSessionTokenPattern.test(token) && Number.isFinite(expiresAt) && maxAge > 0) {
      res.cookie(adminSessionCookieName, token, {
        maxAge,
        expires: new Date(expiresAt),
        httpOnly: true,
        secure: true,
        sameSite: "strict",
        path: adminSessionCookiePath,
      });
    }
  }
  if (options.upstreamPath === "/v1/admin/auth/logout") clearAdminSessionCookie(res);
  res.json(response);
}

function handle(
  options: Parameters<typeof proxyRequest>[2],
) {
  return async (req: Request, res: Response): Promise<void> => {
    try {
      await proxyRequest(req, res, options);
    } catch (error) {
      const status = Number.isInteger((error as { status?: number }).status)
        ? (error as { status: number }).status
        : 400;
      const code = (error as { code?: string }).code || "INVALID_ADMIN_REQUEST";
      if (status >= 500) {
        req.log.error({ err: error, code }, "Administrator proxy request failed");
      }
      const configurationMessage = code === "PLESK_API_NOT_CONFIGURED"
        ? "Ajoutez le secret TEKO_PLESK_API_BASE_URL au service API Replit pour relier la connexion administrateur à l’API Plesk."
        : code === "PLESK_API_CONFIGURATION_INVALID"
          ? "TEKO_PLESK_API_BASE_URL doit contenir uniquement l’origine HTTPS de l’API Plesk, sans chemin."
          : undefined;
      res.status(status).json({
        error: code,
        message: configurationMessage ?? (status >= 500 ? "The request could not be completed." : (error as Error).message),
      });
    }
  };
}

router.post(
  "/admin-proxy/auth/login",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/auth/login",
    bodySchema: AdminLoginBody,
    responseSchema: AdminLoginResponse,
  }),
);
router.get(
  "/admin-proxy/auth/turnstile-config",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/auth/turnstile-config",
    responseSchema: GetAdminTurnstileConfigResponse,
  }),
);
router.get(
  "/admin-proxy/auth/me",
  handle({ method: "GET", upstreamPath: "/v1/admin/auth/me", responseSchema: GetAdminSessionResponse }),
);
router.post(
  "/admin-proxy/auth/logout",
  handle({ method: "POST", upstreamPath: "/v1/admin/auth/logout", responseSchema: AdminLogoutResponse }),
);
router.get(
  "/admin-proxy/notifications",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminNotificationsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/notifications",
        query,
        responseSchema: ListAdminNotificationsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/notifications/broadcast",
  (req, res, next) => {
    try {
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: "/v1/admin/notifications/broadcast",
        bodySchema: BroadcastAdminNotificationBody,
        responseSchema: BroadcastAdminNotificationResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/notifications/broadcast/:id",
  (req, res, next) => {
    try {
      const { id } = GetAdminNotificationBroadcastStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/notifications/broadcast/${validatedId(id)}`,
        responseSchema: GetAdminNotificationBroadcastStatusResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/notifications/audience-count",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminNotificationAudienceCountQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/notifications/audience-count",
        query,
        responseSchema: GetAdminNotificationAudienceCountResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/notifications/:id/read",
  (req, res, next) => {
    try {
      const { id } = MarkAdminNotificationReadParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/notifications/${validatedId(id)}/read`,
        responseSchema: MarkAdminNotificationReadResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/admins",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminAccountsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/admins",
        query,
        responseSchema: ListAdminAccountsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/admins",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/admins",
    bodySchema: CreateAdminAccountBody,
    responseSchema: CreateAdminAccountResponse,
  }),
);
router.post(
  "/admin-proxy/admins/:id/role",
  (req, res, next) => {
    try {
      const { id } = UpdateAdminAccountRoleParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/admins/${validatedId(id)}/role`,
        bodySchema: UpdateAdminAccountRoleBody,
        responseSchema: UpdateAdminAccountRoleResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/dashboard",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminDashboardQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/dashboard", query, responseSchema: GetAdminDashboardResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.put(
  "/admin-proxy/dashboard/commission-settings",
  (req, res, next) => {
    try {
      void proxyRequest(req, res, {
        method: "PUT",
        upstreamPath: "/v1/admin/dashboard/commission-settings",
        bodySchema: UpdateAdminDashboardCommissionSettingsBody,
        responseSchema: UpdateAdminDashboardCommissionSettingsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/dashboard/reset",
  (req, res, next) => {
    try {
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: "/v1/admin/dashboard/reset",
        responseSchema: ResetAdminDashboardStatisticsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/users",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminUsersQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/users", query, responseSchema: ListAdminUsersResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/users/:id",
  (req, res, next) => {
    try {
      const { id } = GetAdminUserParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/users/${validatedId(id)}`,
        responseSchema: GetAdminUserResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.patch(
  "/admin-proxy/users/:id",
  (req, res, next) => {
    try {
      const { id } = UpdateAdminUserParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "PATCH",
        upstreamPath: `/v1/admin/users/${validatedId(id)}`,
        bodySchema: UpdateAdminUserBody,
        responseSchema: UpdateAdminUserResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/users/:id/password-reset",
  (req, res, next) => {
    try {
      const { id } = ResetAdminUserPasswordParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/users/${validatedId(id)}/password-reset`,
        bodySchema: ResetAdminUserPasswordBody,
        responseSchema: ResetAdminUserPasswordResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/users/:id/permanent-delete",
  (req, res, next) => {
    try {
      const { id } = PermanentlyDeleteAdminUserParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/users/${validatedId(id)}/permanent-delete`,
        bodySchema: PermanentlyDeleteAdminUserBody,
        responseSchema: PermanentlyDeleteAdminUserResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/user-referrals",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminUserReferralsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/user-referrals",
        query,
        responseSchema: GetAdminUserReferralsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/referral-wallets",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminReferralWalletsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/referral-wallets",
        query,
        responseSchema: ListAdminReferralWalletsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.patch(
  "/admin-proxy/users/:id/referral-wallet",
  (req, res, next) => {
    try {
      const { id } = AdjustAdminReferralWalletParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "PATCH",
        upstreamPath: `/v1/admin/users/${validatedId(id)}/referral-wallet`,
        bodySchema: AdjustAdminReferralWalletBody,
        responseSchema: AdjustAdminReferralWalletResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/users/:id/status",
  (req, res, next) => {
    try {
      const { id } = SetAdminUserStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/users/${validatedId(id)}/status`,
        bodySchema: SetAdminUserStatusBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.patch(
  "/admin-proxy/users/:id/referral-code",
  (req, res, next) => {
    try {
      const { id } = SetAdminUserReferralCodeParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "PATCH",
        upstreamPath: `/v1/admin/users/${validatedId(id)}/referral-code`,
        bodySchema: SetAdminUserReferralCodeBody,
        responseSchema: SetAdminUserReferralCodeResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/shops",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminShopsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/shops", query, responseSchema: ListAdminShopsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/shops/:id",
  (req, res, next) => {
    try {
      const { id } = GetAdminShopParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/shops/${validatedId(id)}`,
        responseSchema: GetAdminShopResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.patch(
  "/admin-proxy/shops/:id",
  (req, res, next) => {
    try {
      const { id } = UpdateAdminShopParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "PATCH",
        upstreamPath: `/v1/admin/shops/${validatedId(id)}`,
        bodySchema: UpdateAdminShopBody,
        responseSchema: UpdateAdminShopResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/shops/:id/status",
  (req, res, next) => {
    try {
      const { id } = SetAdminShopStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/shops/${validatedId(id)}/status`,
        bodySchema: SetAdminShopStatusBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/products",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminProductsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/products", query, responseSchema: ListAdminProductsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/products/:id/status",
  (req, res, next) => {
    try {
      const { id } = SetAdminProductStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/products/${validatedId(id)}/status`,
        bodySchema: SetAdminProductStatusBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/products/:id/remove",
  (req, res, next) => {
    try {
      const { id } = RemoveAdminProductParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/products/${validatedId(id)}/remove`,
        bodySchema: RemoveAdminProductBody,
        responseSchema: RemoveAdminProductResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/orders",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminOrdersQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/orders", query, responseSchema: ListAdminOrdersResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/orders/:id/payment",
  (req, res, next) => {
    try {
      const { id } = SetAdminOrderPaymentParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/orders/${validatedId(id)}/payment`,
        bodySchema: SetAdminOrderPaymentBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/refunds",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminRefundsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/refunds",
        query,
        responseSchema: ListAdminRefundsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/refunds/:id/payout",
  (req, res, next) => {
    try {
      const { id } = ExecuteAdminRefundPayoutParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/refunds/${validatedId(id)}/payout`,
        bodySchema: ExecuteAdminRefundPayoutBody,
        responseSchema: ExecuteAdminRefundPayoutResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/refunds/:id/check",
  (req, res, next) => {
    try {
      const { id } = CheckAdminRefundPayoutParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/refunds/${validatedId(id)}/check`,
        responseSchema: CheckAdminRefundPayoutResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/finance",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminFinanceQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/finance", query, responseSchema: GetAdminFinanceResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/finance/transactions",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminFinanceTransactionsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/finance/transactions",
        query,
        responseSchema: ListAdminFinanceTransactionsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/finance/withdrawal-accounts",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminWithdrawalAccountsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/finance/withdrawal-accounts",
        query,
        responseSchema: ListAdminWithdrawalAccountsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/finance/withdrawal-accounts",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/finance/withdrawal-accounts",
    bodySchema: SaveAdminWithdrawalAccountBody,
    responseSchema: SaveAdminWithdrawalAccountResponse,
  }),
);
router.post(
  "/admin-proxy/finance/sellers/:sellerId/adjustments",
  (req, res, next) => {
    try {
      const sellerId = validatedId(req.params.sellerId);
      const params = AdjustAdminSellerBalanceParams.parse({ sellerId });
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/finance/sellers/${validatedId(params.sellerId)}/adjustments`,
        bodySchema: AdjustAdminSellerBalanceBody,
        responseSchema: AdjustAdminSellerBalanceResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/security/events",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminSecurityEventsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/security/events",
        query,
        responseSchema: ListAdminSecurityEventsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/security/devices",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminSecurityDevicesQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/security/devices",
        query,
        responseSchema: ListAdminSecurityDevicesResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/security/device-events",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminSecurityDeviceEventsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/security/device-events",
        query,
        responseSchema: ListAdminSecurityDeviceEventsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/security/risks",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminSecurityRisksQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/security/risks",
        query,
        responseSchema: ListAdminSecurityRisksResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/security/ip-blocks",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminIpBlocksQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/security/ip-blocks",
        query,
        responseSchema: ListAdminIpBlocksResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/security/ip-blocks",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/security/ip-blocks",
    bodySchema: CreateAdminIpBlockBody,
    responseSchema: CreateAdminIpBlockResponse,
  }),
);
router.post(
  "/admin-proxy/security/ip-blocks/:id/unblock",
  (req, res, next) => {
    try {
      const { id } = UnblockAdminIpParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/security/ip-blocks/${validatedId(id)}/unblock`,
        bodySchema: UnblockAdminIpBody,
        responseSchema: UnblockAdminIpResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/app-updates/policy",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/app-updates/policy",
    responseSchema: GetAdminAppUpdatePolicyResponse,
  }),
);
router.put(
  "/admin-proxy/app-updates/policy",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/app-updates/policy",
    bodySchema: UpdateAdminAppUpdatePolicyBody,
    responseSchema: UpdateAdminAppUpdatePolicyResponse,
  }),
);
router.get(
  "/admin-proxy/app-updates/stats",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminAppUpdateStatsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/app-updates/stats",
        query,
        responseSchema: GetAdminAppUpdateStatsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/app-updates/banner",
  (req, res, next) => {
    void proxyRequest(req, res, {
      method: "POST",
      upstreamPath: "/v1/admin/app-updates/banner",
      responseSchema: UploadAdminAppUpdateBannerResponse,
      streamBody: true,
    }).catch(next);
  },
);
router.get(
  "/admin-proxy/visual-identity",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/visual-identity",
    responseSchema: GetAdminVisualIdentityResponse,
  }),
);
router.put(
  "/admin-proxy/visual-identity",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/visual-identity",
    bodySchema: UpdateAdminVisualIdentityBody,
    responseSchema: UpdateAdminVisualIdentityResponse,
  }),
);
router.post(
  "/admin-proxy/visual-identity/icons/:id/image",
  (req, res, next) => {
    try {
      const { id } = UploadAdminVisualIdentityIconImageParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/visual-identity/icons/${id}/image`,
        responseSchema: UploadAdminVisualIdentityIconImageResponse,
        streamBody: true,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/home-banners",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/home-banners",
    responseSchema: ListAdminHomeBannersResponse,
  }),
);
router.post(
  "/admin-proxy/home-banners/import-official",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/home-banners/import-official",
    bodySchema: ImportOfficialHomeBannersBody,
    responseSchema: ListAdminHomeBannersResponse,
  }),
);
router.post(
  "/admin-proxy/home-banners",
  handle({
    method: "POST",
    upstreamPath: "/v1/admin/home-banners",
    bodySchema: CreateAdminHomeBannerBody,
    responseSchema: CreateAdminHomeBannerResponse,
  }),
);
router.post(
  "/admin-proxy/home-banners/image",
  (req, res, next) => {
    void proxyRequest(req, res, {
      method: "POST",
      upstreamPath: "/v1/admin/home-banners/image",
      responseSchema: UploadAdminHomeBannerImageResponse,
      streamBody: true,
    }).catch(next);
  },
);
router.put(
  "/admin-proxy/home-banners/order",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/home-banners/order",
    bodySchema: ReorderAdminHomeBannersBody,
    responseSchema: ReorderAdminHomeBannersResponse,
  }),
);
router.put(
  "/admin-proxy/home-banners/:id",
  (req, res, next) => {
    try {
      const params = UpdateAdminHomeBannerParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "PUT",
        upstreamPath: `/v1/admin/home-banners/${validatedId(params.id)}`,
        bodySchema: UpdateAdminHomeBannerBody,
        responseSchema: UpdateAdminHomeBannerResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.delete(
  "/admin-proxy/home-banners/:id",
  (req, res, next) => {
    try {
      const params = DeleteAdminHomeBannerParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "DELETE",
        upstreamPath: `/v1/admin/home-banners/${validatedId(params.id)}`,
        responseSchema: DeleteAdminHomeBannerResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/share/config",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/share/config",
    responseSchema: GetAdminShareConfigResponse,
  }),
);
router.put(
  "/admin-proxy/share/config",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/share/config",
    bodySchema: UpdateAdminShareConfigBody,
    responseSchema: UpdateAdminShareConfigResponse,
  }),
);
router.get(
  "/admin-proxy/payments/config",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/payments/config",
    responseSchema: GetAdminPaymentConfigResponse,
  }),
);
router.get(
  "/admin-proxy/payment-providers/config",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/payment-providers/config",
    responseSchema: GetAdminPaymentProviderConfigResponse,
  }),
);
router.put(
  "/admin-proxy/payment-providers/config",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/payment-providers/config",
    bodySchema: UpdateAdminPaymentProviderConfigBody,
    responseSchema: UpdateAdminPaymentProviderConfigResponse,
  }),
);
router.get(
  "/admin-proxy/payment-providers/transactions",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminProviderTransactionsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/payment-providers/transactions",
        query,
        responseSchema: ListAdminProviderTransactionsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/payment-providers/transactions/:id/verify",
  (req, res, next) => {
    try {
      const { id } = VerifyAdminProviderTransactionParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/payment-providers/transactions/${validatedId(id)}/verify`,
        responseSchema: VerifyAdminProviderTransactionResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/transactions",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminTransactionsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/transactions",
        query,
        responseSchema: ListAdminTransactionsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/transactions/:id",
  (req, res, next) => {
    try {
      const { id } = GetAdminTransactionParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/transactions/${validatedId(id)}`,
        responseSchema: GetAdminTransactionResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/transactions/:id/verify",
  (req, res, next) => {
    try {
      const { id } = VerifyAdminTransactionParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/transactions/${validatedId(id)}/verify`,
        responseSchema: VerifyAdminTransactionResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.put(
  "/admin-proxy/payments/config",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/payments/config",
    bodySchema: UpdateAdminPaymentConfigBody,
    responseSchema: UpdateAdminPaymentConfigResponse,
  }),
);
router.get(
  "/admin-proxy/seller-ads/pricing",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/seller-ads/pricing",
    responseSchema: GetAdminSellerAdsPricingResponse,
  }),
);
router.put(
  "/admin-proxy/seller-ads/pricing",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/seller-ads/pricing",
    bodySchema: UpdateAdminSellerAdsPricingBody,
    responseSchema: UpdateAdminSellerAdsPricingResponse,
  }),
);
router.get(
  "/admin-proxy/seller-ads",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminSellerAdsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/seller-ads",
        query,
        responseSchema: ListAdminSellerAdsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/seller-ads/:id/activate",
  (req, res, next) => {
    try {
      const { id } = ActivateAdminSellerAdParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/ads/${validatedId(id)}/activate`,
        bodySchema: ActivateAdminSellerAdBody,
        responseSchema: ActivateAdminSellerAdResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/platform-controls",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/platform-controls",
    responseSchema: GetAdminPlatformControlsResponse,
  }),
);
router.put(
  "/admin-proxy/platform-controls",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/platform-controls",
    bodySchema: UpdateAdminPlatformControlsBody,
    responseSchema: UpdateAdminPlatformControlsResponse,
  }),
);
router.get(
  "/admin-proxy/support/contact",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/support/contact",
    responseSchema: GetAdminSupportContactResponse,
  }),
);
router.put(
  "/admin-proxy/support/contact",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/support/contact",
    bodySchema: UpdateAdminSupportContactBody,
    responseSchema: UpdateAdminSupportContactResponse,
  }),
);
router.get(
  "/admin-proxy/referral-config",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/referral-config",
    responseSchema: GetAdminReferralConfigResponse,
  }),
);
router.put(
  "/admin-proxy/referral-config",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/referral-config",
    bodySchema: UpdateAdminReferralConfigBody,
    responseSchema: UpdateAdminReferralConfigResponse,
  }),
);
router.get(
  "/admin-proxy/loyalty/wheel",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/loyalty/wheel",
    responseSchema: GetAdminLoyaltyWheelConfigResponse,
  }),
);
router.put(
  "/admin-proxy/loyalty/wheel",
  handle({
    method: "PUT",
    upstreamPath: "/v1/admin/loyalty/wheel",
    bodySchema: UpdateAdminLoyaltyWheelConfigBody,
    responseSchema: UpdateAdminLoyaltyWheelConfigResponse,
  }),
);
router.get(
  "/admin-proxy/negotiations",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/negotiations",
    responseSchema: ListAdminNegotiationsResponse,
  }),
);
router.get(
  "/admin-proxy/negotiations/moderation-logs",
  handle({
    method: "GET",
    upstreamPath: "/v1/admin/negotiations/moderation-logs",
    responseSchema: ListAdminNegotiationModerationLogsResponse,
  }),
);
router.delete(
  "/admin-proxy/negotiations/:id",
  (req, res, next) => {
    try {
      const params = CloseAdminNegotiationParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "DELETE",
        upstreamPath: `/v1/admin/negotiations/${validatedId(params.id)}`,
        responseSchema: CloseAdminNegotiationResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/share/stats",
  (req, res, next) => {
    try {
      const query = queryString(req.query, GetAdminShareStatsQueryParams);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: "/v1/admin/share/stats",
        query,
        responseSchema: GetAdminShareStatsResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/withdrawals",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminWithdrawalsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/withdrawals", query, responseSchema: ListAdminWithdrawalsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/withdrawals/:id/status",
  (req, res, next) => {
    try {
      const { id } = SetAdminWithdrawalStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/withdrawals/${validatedId(id)}/status`,
        bodySchema: SetAdminWithdrawalStatusBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/reports",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminReportsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/reports", query, responseSchema: ListAdminReportsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/reports/:id/status",
  (req, res, next) => {
    try {
      const { id } = SetAdminReportStatusParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/reports/${validatedId(id)}/status`,
        bodySchema: SetAdminReportStatusBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/kyc",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminKycQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/seller-kyc", query, responseSchema: ListAdminKycResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/kyc/:id",
  (req, res, next) => {
    try {
      const { id } = GetAdminKycSubmissionParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/seller-kyc/${validatedId(id)}`,
        responseSchema: GetAdminKycSubmissionResponse,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/kyc/:id/review",
  (req, res, next) => {
    try {
      const { id } = ReviewAdminKycParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/seller-kyc/${validatedId(id)}/review`,
        bodySchema: ReviewAdminKycBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/kyc/:id/files/:kind",
  (req, res, next) => {
    try {
      const { id, kind } = GetAdminKycFileParams.parse(req.params);
      if (!["documentFront", "documentBack", "selfieWithDocument"].includes(String(kind))) {
        throw Object.assign(new Error("Invalid KYC file type."), { status: 400, code: "INVALID_KYC_FILE_KIND" });
      }
      void proxyRequest(req, res, {
        method: "GET",
        upstreamPath: `/v1/admin/seller-kyc/${validatedId(id)}/files/${kind}`,
        binary: true,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/certifications",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminCertificationsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/certifications", query, responseSchema: ListAdminCertificationsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.post(
  "/admin-proxy/certifications/:id/confirm",
  (req, res, next) => {
    try {
      const { id } = ConfirmAdminCertificationPaymentParams.parse(req.params);
      void proxyRequest(req, res, {
        method: "POST",
        upstreamPath: `/v1/admin/certifications/${validatedId(id)}/confirm`,
        bodySchema: ConfirmAdminCertificationPaymentBody,
      }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);
router.get(
  "/admin-proxy/audit",
  (req, res, next) => {
    try {
      const query = queryString(req.query, ListAdminAuditEventsQueryParams);
      void proxyRequest(req, res, { method: "GET", upstreamPath: "/v1/admin/audit", query, responseSchema: ListAdminAuditEventsResponse }).catch(next);
    } catch (error) {
      next(error);
    }
  },
);

export default router;
