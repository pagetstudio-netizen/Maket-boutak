import { Router, type IRouter } from "express";
import adminProxyRouter from "./admin-proxy";
import healthRouter from "./health";

const router: IRouter = Router();

router.use(adminProxyRouter);
router.use(healthRouter);

export default router;
