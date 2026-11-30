import {
  ReviewCircuitBuilderImageBody,
  ReviewCircuitBuilderImageResponse,
} from "@workspace/api-zod";
import {
  getGroqVisionKeys,
  GroqVisionReviewError,
  reviewCircuitImage,
} from "@workspace/groq-vision-review";
import { getAuth } from "@clerk/express";
import rateLimit from "express-rate-limit";
import { Router, type IRouter, type RequestHandler } from "express";

const router: IRouter = Router();

const requireAuth: RequestHandler = (req, res, next) => {
  if (!getAuth(req).userId) {
    res.status(401).json({ error: "Sign in to review a circuit image." });
    return;
  }
  next();
};

const reviewLimiter = rateLimit({
  windowMs: 60_000,
  limit: 4,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Please wait before requesting another image review." },
});

router.post(
  "/circuit-builder/vision-review",
  requireAuth,
  reviewLimiter,
  async (req, res): Promise<void> => {
    const parsed = ReviewCircuitBuilderImageBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.message });
      return;
    }

    try {
      const result = await reviewCircuitImage({
        image: parsed.data.image,
        context: parsed.data.context,
        keys: getGroqVisionKeys(),
        startIndex: Number.isInteger(req.app.locals.groqVisionKeyCursor)
          ? req.app.locals.groqVisionKeyCursor as number
          : 0,
        onCursorChange: (nextIndex) => {
          req.app.locals.groqVisionKeyCursor = nextIndex;
        },
      });
      res.json(ReviewCircuitBuilderImageResponse.parse(result));
    } catch (error) {
      const visionError = error instanceof GroqVisionReviewError
        ? error
        : new GroqVisionReviewError(
            "Groq could not complete the visual review. Please try again.",
            502,
            true,
          );
      req.log.warn(
        { statusCode: visionError.statusCode },
        "Circuit Studio Groq visual review failed",
      );
      res.status(visionError.statusCode).json({ error: visionError.message });
    }
  },
);

export default router;
