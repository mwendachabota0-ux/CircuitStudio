import { Router, type IRouter } from "express";
import chatRouter from "./chat";
import healthRouter from "./health";
import groqVisionReviewRouter from "./groq-vision-review";

const router: IRouter = Router();

router.use(healthRouter);
router.use(chatRouter);
router.use(groqVisionReviewRouter);

export default router;
