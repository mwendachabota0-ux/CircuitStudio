import "./groq-vision-review.css";

type ReviewVerdict = "good" | "needs_improvement" | "uncertain";
type FindingSeverity = "critical" | "major" | "minor" | "note";

type VisualReview = {
  verdict: ReviewVerdict;
  summary: string;
  scores: Record<string, number>;
  strengths: string[];
  findings: Array<{
    severity: FindingSeverity;
    category: string;
    observation: string;
    recommendation: string;
  }>;
  uncertainties: string[];
};

const MAX_SOURCE_BYTES = 20 * 1024 * 1024;
const MAX_PROCESSED_DATA_URL_LENGTH = 10_800_000;
const MAX_IMAGE_WIDTH = 1800;
const MAX_IMAGE_HEIGHT = 1400;
const SCORE_LABELS: Record<string, string> = {
  readability: "Readability",
  layout_and_spacing: "Layout & spacing",
  electrical_conventions: "Electrical conventions",
  connection_clarity: "Connection clarity",
  overall_finish: "Overall finish",
};

const fileInput = requiredElement<HTMLInputElement>("#image-file");
const dropZone = requiredElement<HTMLLabelElement>("#drop-zone");
const dropCopy = requiredElement<HTMLSpanElement>("#drop-copy");
const previewWrap = requiredElement<HTMLElement>("#image-preview-wrap");
const preview = requiredElement<HTMLImageElement>("#image-preview");
const imageMeta = requiredElement<HTMLElement>("#image-meta");
const contextInput = requiredElement<HTMLTextAreaElement>("#review-context");
const pasteImageButton = requiredElement<HTMLButtonElement>("#paste-image-button");
const reviewButton = requiredElement<HTMLButtonElement>("#review-button");
const reviewStatus = requiredElement<HTMLParagraphElement>("#review-status");
const results = requiredElement<HTMLElement>("#results");
const modelLabel = requiredElement<HTMLParagraphElement>("#model-label");
const verdictLabel = requiredElement<HTMLSpanElement>("#verdict");
const summary = requiredElement<HTMLParagraphElement>("#review-summary");
const scoreGrid = requiredElement<HTMLDivElement>("#score-grid");
const strengthsList = requiredElement<HTMLUListElement>("#strengths");
const findingsList = requiredElement<HTMLDivElement>("#findings");
const uncertaintiesList = requiredElement<HTMLUListElement>("#uncertainties");
const uncertaintiesSection = requiredElement<HTMLElement>("#uncertainties-section");

let imageDataUrl: string | null = null;
let imageBytes = 0;

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Groq visual review is missing "${selector}".`);
  }
  return element;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value.trim() : fallback;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === "string" && item.trim().length > 0,
      )
    : [];
}

function scoreValue(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(5, Math.max(1, Math.round(value)));
}

function parseReview(value: unknown): VisualReview {
  if (
    !isRecord(value) ||
    !isRecord(value.scores) ||
    typeof value.summary !== "string" ||
    !["good", "needs_improvement", "uncertain"].includes(String(value.verdict)) ||
    Object.keys(SCORE_LABELS).some(
      (key) =>
        typeof value.scores[key] !== "number" ||
        !Number.isFinite(value.scores[key]),
    )
  ) {
    throw new Error("Groq's response did not contain a structured review.");
  }

  const verdict = value.verdict as ReviewVerdict;
  const findings = Array.isArray(value.findings)
    ? value.findings.flatMap((item) => {
        if (!isRecord(item)) {
          return [];
        }
        const severity =
          item.severity === "critical" ||
          item.severity === "major" ||
          item.severity === "minor" ||
          item.severity === "note"
            ? item.severity
            : "note";
        const observation = stringValue(item.observation);
        if (!observation) {
          return [];
        }
        return [
          {
            severity,
            category: stringValue(item.category, "Visual quality"),
            observation,
            recommendation: stringValue(
              item.recommendation,
              "Review this area manually.",
            ),
          },
        ];
      })
    : [];

  return {
    verdict,
    summary: stringValue(value.summary),
    scores: Object.fromEntries(
      Object.keys(SCORE_LABELS).map((key) => [key, scoreValue(value.scores[key])]),
    ),
    strengths: stringList(value.strengths),
    findings,
    uncertainties: stringList(value.uncertainties),
  };
}

function setStatus(message: string, isError = false): void {
  reviewStatus.textContent = message;
  reviewStatus.classList.toggle("error", isError);
}

async function prepareImage(file: File): Promise<void> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Use a PNG, JPEG, or WebP image.");
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error("Choose an image smaller than 20 MB.");
  }

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_IMAGE_WIDTH / bitmap.width,
    MAX_IMAGE_HEIGHT / bitmap.height,
  );
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("This browser could not prepare the image.");
  }
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const processed = canvas.toDataURL("image/jpeg", 0.88);
  if (processed.length > MAX_PROCESSED_DATA_URL_LENGTH) {
    throw new Error("The resized image is still too large. Use a smaller screenshot.");
  }

  imageDataUrl = processed;
  imageBytes = Math.floor((processed.split(",")[1]?.length ?? 0) * 0.75);
  preview.src = processed;
  previewWrap.hidden = false;
  dropCopy.textContent = "Image ready. Drop another image or choose a different file.";
  imageMeta.textContent =
    `${width} × ${height}px · about ${(imageBytes / 1024).toFixed(0)} KB sent`;
  reviewButton.disabled = false;
  results.hidden = true;
  setStatus("Ready to review.");
}

function appendListItems(
  list: HTMLUListElement,
  values: string[],
  emptyText: string,
): void {
  list.replaceChildren();
  const items = values.length > 0 ? values : [emptyText];
  for (const value of items) {
    const item = document.createElement("li");
    item.textContent = value;
    list.append(item);
  }
}

function renderReview(rawReview: unknown, model: string): void {
  const review = parseReview(rawReview);
  modelLabel.textContent = `Model: ${model}`;
  verdictLabel.textContent = review.verdict.replaceAll("_", " ");
  verdictLabel.className = `verdict ${review.verdict}`;
  summary.textContent = review.summary;

  scoreGrid.replaceChildren();
  for (const [key, label] of Object.entries(SCORE_LABELS)) {
    const card = document.createElement("div");
    card.className = "score-card";
    const name = document.createElement("span");
    name.className = "score-name";
    name.textContent = label;
    const value = document.createElement("span");
    value.className = "score-value";
    value.textContent = `${review.scores[key]}/5`;
    card.append(name, value);
    scoreGrid.append(card);
  }

  appendListItems(
    strengthsList,
    review.strengths,
    "No clear strengths were identified.",
  );
  findingsList.replaceChildren();
  if (review.findings.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No specific visual issues were identified.";
    findingsList.append(empty);
  }
  for (const finding of review.findings) {
    const card = document.createElement("article");
    card.className = `finding ${finding.severity}`;
    const heading = document.createElement("div");
    heading.className = "finding-heading";
    heading.textContent = `${finding.severity} · ${finding.category}`;
    const observation = document.createElement("p");
    observation.textContent = finding.observation;
    const recommendation = document.createElement("p");
    recommendation.textContent = `Suggestion: ${finding.recommendation}`;
    card.append(heading, observation, recommendation);
    findingsList.append(card);
  }

  appendListItems(
    uncertaintiesList,
    review.uncertainties,
    "No additional uncertainty was reported.",
  );
  uncertaintiesSection.hidden = review.uncertainties.length === 0;
  results.hidden = false;
}

async function handleImage(file: File | undefined): Promise<void> {
  if (!file) {
    return;
  }
  try {
    await prepareImage(file);
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : "Could not read the image.",
      true,
    );
  }
}

fileInput.addEventListener("change", () => {
  void handleImage(fileInput.files?.[0]);
});

pasteImageButton.addEventListener("click", async () => {
  if (!navigator.clipboard?.read) {
    setStatus(
      "Clipboard image access is unavailable in this browser. Use Ctrl+V, drag an image here, or choose a file.",
      true,
    );
    return;
  }

  pasteImageButton.disabled = true;
  setStatus("Reading the latest image from your clipboard…");
  try {
    const clipboardItems = await navigator.clipboard.read();
    let imageFile: File | undefined;
    for (const item of clipboardItems) {
      const imageType = item.types.find((type) => type.startsWith("image/"));
      if (!imageType) {
        continue;
      }
      const imageBlob = await item.getType(imageType);
      imageFile = new File([imageBlob], "clipboard-image", { type: imageType });
      break;
    }

    if (!imageFile) {
      throw new Error("No image was found in the clipboard. Copy a screenshot and try again.");
    }
    await handleImage(imageFile);
  } catch (error) {
    const message =
      error instanceof DOMException && error.name === "NotAllowedError"
        ? "Clipboard access was denied. Allow access for this page, or use Ctrl+V, drag an image here, or choose a file."
        : error instanceof Error
          ? error.message
          : "Could not read an image from the clipboard.";
    setStatus(message, true);
  } finally {
    pasteImageButton.disabled = false;
  }
});

for (const eventName of ["dragenter", "dragover"] as const) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("dragging");
  });
}
for (const eventName of ["dragleave", "drop"] as const) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("dragging");
  });
}
dropZone.addEventListener("drop", (event) => {
  void handleImage(event.dataTransfer?.files[0]);
});

document.addEventListener("paste", (event) => {
  const image = Array.from(event.clipboardData?.items ?? []).find((item) =>
    item.type.startsWith("image/"),
  );
  const file = image?.getAsFile();
  if (!file) {
    return;
  }
  event.preventDefault();
  void handleImage(file);
});

reviewButton.addEventListener("click", async () => {
  if (!imageDataUrl) {
    setStatus("Choose a circuit image first.", true);
    return;
  }
  reviewButton.disabled = true;
  setStatus("Sending the image to Groq for visual review…");
  results.hidden = true;

  try {
    const response = await fetch(
      `${import.meta.env.BASE_URL}api/groq/vision-review`,
      {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        image: imageDataUrl,
        context: contextInput.value.trim(),
      }),
      },
    );
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok) {
      const errorMessage =
        isRecord(payload) && typeof payload.error === "string"
          ? payload.error
          : "Groq could not complete the visual review.";
      throw new Error(errorMessage);
    }
    if (!isRecord(payload)) {
      throw new Error("The review service returned an invalid response.");
    }
    renderReview(payload.review, stringValue(payload.model, "Groq vision model"));
    setStatus(
      "Review complete. This is a visual critique, not an electrical simulation.",
    );
  } catch (error) {
    setStatus(
      error instanceof Error ? error.message : "The visual review failed.",
      true,
    );
  } finally {
    reviewButton.disabled = !imageDataUrl;
  }
});
