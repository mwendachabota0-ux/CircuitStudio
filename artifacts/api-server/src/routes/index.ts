import { Router, type IRouter } from "express";
import circuitsRouter from "./circuits";
import healthRouter from "./health";
import aiUsageRouter from "./aiUsage";
import tutorRouter from "./tutor";
import circuitBuilderRouter from "./circuitBuilder";
import circuitBuilderHistoryRouter from "./circuitBuilderHistory";
import circuitBuilderMemoriesRouter from "./circuitBuilderMemories";
import circuitBuilderVisionReviewRouter from "./circuitBuilderVisionReview";
import kicadSymbolsRouter from "./kicadSymbols";
import { trackCircuitAiKeyUsage } from "../lib/circuitAiKeyActivity";

const router: IRouter = Router();

router.use(trackCircuitAiKeyUsage);
router.use(healthRouter);
router.use(circuitsRouter);
router.use(tutorRouter);
router.use(circuitBuilderRouter);
router.use(circuitBuilderHistoryRouter);
router.use(circuitBuilderMemoriesRouter);
router.use(circuitBuilderVisionReviewRouter);
router.use(kicadSymbolsRouter);
router.use(aiUsageRouter);

export default router;
