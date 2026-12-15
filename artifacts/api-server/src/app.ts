import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);
app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (res.headersSent) return next(error);
  const errorName = error instanceof Error ? error.name : "UnknownError";
  const candidate = error as { status?: unknown; code?: unknown };
  const candidateStatus = Number(candidate?.status);
  const status = errorName === "ZodError"
    ? 400
    : Number.isInteger(candidateStatus) && candidateStatus >= 400 && candidateStatus <= 599
      ? candidateStatus
      : 500;
  const code = typeof candidate?.code === "string"
    ? candidate.code
    : errorName === "ZodError"
      ? "INVALID_REQUEST"
      : status === 400
        ? "BAD_REQUEST"
        : "API_ERROR";
  logger.error({ errorName, status, code }, "API request failed");
  res.status(status).json({
    error: code,
    message: status >= 500 ? "The request could not be completed." : "The request is invalid.",
  });
});

export default app;
