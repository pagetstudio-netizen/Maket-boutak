import { Router, type IRouter, type Request, type Response } from "express";
import {
  AdminLoginBody,
  AdminLoginResponse,
  AdminLogoutResponse,
  GetAdminSessionResponse,
  GetAdminDashboardResponse,
  ListAdminUsersResponse,
  ListAdminShopsResponse,
  ListAdminProductsResponse,
  ListAdminOrdersResponse,
  GetAdminFinanceResponse,
  ListAdminWithdrawalsResponse,
  ListAdminReportsResponse,
  ListAdminKycResponse,
  ListAdminCertificationsResponse,
  ListAdminAuditEventsResponse,
  ListAdminNotificationsQueryParams,
  ListAdminNotificationsResponse,
  ListAdminAccountsQueryParams,
  ListAdminAccountsResponse,
  CreateAdminAccountBody,
  CreateAdminAccountResponse,
  UpdateAdminAccountRoleParams,
  UpdateAdminAccountRoleBody,
  UpdateAdminAccountRoleResponse,
  ListAdminRefundsQueryParams,
  ListAdminRefundsResponse,
  MarkAdminNotificationReadParams,
  MarkAdminNotificationReadResponse,
  SetAdminUserStatusBody,
  SetAdminShopStatusBody,
  SetAdminProductStatusBody,
  SetAdminOrderPaymentBody,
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
  ListAdminCertificationsQueryParams,
  ListAdminAuditEventsQueryParams,
  GetAdminKycFileParams,
  SetAdminUserStatusParams,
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
const queryAllowlist = new Set([
  "period",
  "search",
  "role",
  "status",
  "paymentStatus",
  "readStatus",
  "page",
  "pageSize",
]);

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

async function proxyRequest(
  req: Request,
  res: Response,
  options: {
    method: "GET" | "POST";
    upstreamPath: string;
    query?: string;
    bodySchema?: Schema<unknown>;
    responseSchema?: Schema<unknown>;
    binary?: boolean;
  },
): Promise<void> {
  const authorization = String(req.headers.authorization || "");
  const isLogin = options.upstreamPath === "/v1/admin/auth/login";
  if (!isLogin && !/^Bearer [A-Za-z0-9_-]{32,128}$/.test(authorization)) {
    res.status(401).json({ error: "AUTH_REQUIRED", message: "Sign in to continue." });
    return;
  }

  const body = options.bodySchema ? options.bodySchema.parse(req.body) : undefined;
  const baseUrl = getPleskBaseUrl();
  const target = new URL(
    `${options.upstreamPath}${options.query || ""}`,
    `${baseUrl.origin}${baseUrl.pathname}/`,
  );
  const headers = new Headers({ accept: options.binary ? "image/*" : "application/json" });
  if (!isLogin) headers.set("authorization", authorization);
  if (body !== undefined) headers.set("content-type", "application/json");

  let upstream: globalThis.Response;
  try {
    upstream = await fetch(target, {
      method: options.method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(upstreamTimeoutMs),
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
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.json(data || { error: "PLESK_API_ERROR", message: "The TEKO API rejected the request." });
    return;
  }

  const response = options.responseSchema ? options.responseSchema.parse(data) : data;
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
      res.status(status).json({
        error: code,
        message: status >= 500 ? "The request could not be completed." : (error as Error).message,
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
