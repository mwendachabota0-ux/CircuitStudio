import { Router, type IRouter } from "express";
import {
  getGroqVisionKeys,
  GroqVisionReviewError,
  reviewCircuitImage,
} from "@workspace/groq-vision-review";

const router: IRouter = Router();

router.post("/groq/vision-review", async (req, res): Promise<void> => {
  const body = req.body as unknown;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    res.status(400).json({ error: "Send an image data URL and optional context." });
    return;
  }
  try {
    const result = await reviewCircuitImage({
      image: body.image,
      context: typeof body.context === "string" ? body.context : "",
      keys: getGroqVisionKeys(),
      startIndex: Number.isInteger(req.app.locals.groqVisionKeyCursor)
      ? req.app.locals.groqVisionKeyCursor as number
      : 0,
      onCursorChange: (nextIndex) => {
        req.app.locals.groqVisionKeyCursor = nextIndex;
      },
    });
    res.json(result);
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
      "Groq visual circuit review failed",
    );
    res.status(visionError.statusCode).json({ error: visionError.message });
  }
});

export default router;
