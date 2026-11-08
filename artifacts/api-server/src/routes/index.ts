import { Router, type IRouter } from "express";
import healthRouter from "./health";
import callingRouter from "./calling";
import adminRouter from "./admin";
import membersRouter from "./members";
import postsRouter from "./posts";

const router: IRouter = Router();

router.use(healthRouter);
router.use(adminRouter);
router.use(membersRouter);
router.use(postsRouter);
router.use(callingRouter);

export default router;
