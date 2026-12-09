import { Router, type IRouter } from "express";
import healthRouter from "./health";
import marketplaceRouter from "./marketplace";
import requirementsRouter from "./requirements";
import demosRouter from "./demos";
import accountRouter from "./account";
import opsRouter from "./ops";
import adminRouter from "./admin";
import contactRouter from "./contact";
import pushRouter from "./push";
import offlineOpportunityRouter from "./offline_opportunity";

const router: IRouter = Router();

router.use(healthRouter);
router.use(marketplaceRouter);
router.use(requirementsRouter);
router.use(demosRouter);
router.use(accountRouter);
router.use(opsRouter);
router.use(adminRouter);
router.use(contactRouter);
router.use(pushRouter);
router.use(offlineOpportunityRouter);

export default router;
