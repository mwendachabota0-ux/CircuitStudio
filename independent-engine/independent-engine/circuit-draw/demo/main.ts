import CircuitDraw from "../src/index.js";
import { initializeChatbots } from "./chat";
import "./style.css";

function requiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`CircuitDraw playground is missing "${selector}".`);
  }
  return element;
}

const input = requiredElement<HTMLTextAreaElement>("#spec-input");
const drawButton = requiredElement<HTMLButtonElement>("#draw-button");
const status = requiredElement<HTMLParagraphElement>("#status");
const preview = requiredElement<HTMLDivElement>("#preview");
const previewState = requiredElement<HTMLSpanElement>("#preview-state");
const zoomOutButton = requiredElement<HTMLButtonElement>("#zoom-out");
const zoomInButton = requiredElement<HTMLButtonElement>("#zoom-in");
const zoomFitButton = requiredElement<HTMLButtonElement>("#zoom-fit");
const zoomLevel = requiredElement<HTMLOutputElement>("#zoom-level");
const showChatbotsButton =
  requiredElement<HTMLButtonElement>("#show-chatbots");
const drawingScreen = requiredElement<HTMLElement>("#drawing-screen");
const chatbotsScreen = requiredElement<HTMLElement>("#chatbots-screen");

const MIN_ZOOM = 0.02;
const MAX_ZOOM = 8;
let zoom = 1;
let offset = { x: 0, y: 0 };
let canvasSize = { width: 0, height: 0 };
let autoFit = true;
let drag: {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  moved: boolean;
} | null = null;

const sampleCircuit = {
  title: "LED and resistor",
  elements: [
    { type: "battery", from: [100, 80], to: [100, 260], label: "B1", value: "9V" },
    { type: "resistor", from: [100, 80], to: [260, 80], label: "R1", value: "1k" },
    { type: "led", from: [260, 80], to: [260, 260], label: "D1" },
    { type: "wire", points: [[100, 260], [260, 260]] },
  ],
};

input.value = JSON.stringify(sampleCircuit, null, 2);
let lastRenderedSpecText: string | null = null;

function updateZoomControls() {
  zoomLevel.textContent = `${Math.round(zoom * 100)}%`;
  zoomOutButton.disabled = zoom <= MIN_ZOOM * 1.01;
  zoomInButton.disabled = zoom >= MAX_ZOOM * 0.99;
}

function updatePreviewTransform() {
  const svg = preview.querySelector<SVGSVGElement>("svg");
  const stage = preview.querySelector<HTMLDivElement>(".preview-stage");
  if (!svg || !stage) {
    return;
  }

  stage.style.width = `${canvasSize.width}px`;
  stage.style.height = `${canvasSize.height}px`;
  stage.style.left = `calc(50% + ${offset.x}px)`;
  stage.style.top = `calc(50% + ${offset.y}px)`;
  stage.style.transform = `translate(-50%, -50%) scale(${zoom})`;
  updateZoomControls();
}

function fitToView() {
  const svg = preview.querySelector<SVGSVGElement>("svg");
  if (!svg) {
    return;
  }

  const viewBox = svg.viewBox.baseVal;
  const width = viewBox.width || svg.width.baseVal.value || 900;
  const height = viewBox.height || svg.height.baseVal.value || 640;
  if (width <= 0 || height <= 0) {
    throw new Error("Rendered circuit SVG has invalid dimensions.");
  }

  canvasSize = { width, height };
  const padding = 56;
  const scale = Math.min(
    (preview.clientWidth - padding) / width,
    (preview.clientHeight - padding) / height,
  );
  if (Number.isFinite(scale) && scale > 0) {
    zoom = Math.max(MIN_ZOOM, scale);
  }
  offset = { x: 0, y: 0 };
  autoFit = true;
  updatePreviewTransform();
}

function applyZoom(nextZoom: number, anchor?: { clientX: number; clientY: number }) {
  const clampedZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
  if (anchor && clampedZoom !== zoom) {
    const rect = preview.getBoundingClientRect();
    const pointerX = anchor.clientX - rect.left - rect.width / 2;
    const pointerY = anchor.clientY - rect.top - rect.height / 2;
    offset = {
      x: pointerX - ((pointerX - offset.x) / zoom) * clampedZoom,
      y: pointerY - ((pointerY - offset.y) / zoom) * clampedZoom,
    };
  }
  autoFit = false;
  zoom = clampedZoom;
  updatePreviewTransform();
}

function drawCircuit(
  specText = input.value,
  options: { preservePreviewOnError?: boolean; generated?: boolean } = {},
): boolean {
  try {
    const spec: unknown = JSON.parse(specText);
    if (typeof spec !== "object" || spec === null || Array.isArray(spec)) {
      throw new Error("Circuit spec must be a JSON object.");
    }

    const report = CircuitDraw.validate(spec);
    if (report.errors.length > 0) {
      if (!options.preservePreviewOnError) {
        preview.replaceChildren();
        previewState.textContent = "Invalid";
      }
      status.textContent = report.errors.join("\n");
      return false;
    }

    preview.innerHTML = `<div class="preview-stage">${CircuitDraw.render(spec)}</div>`;
    fitToView();
    previewState.textContent = "Rendered";
    lastRenderedSpecText = specText;
    status.textContent = report.warnings.length
      ? report.warnings.join("\n")
      : options.generated
        ? "Gemini circuit validated and drawn."
        : "Circuit is valid.";
    return true;
  } catch (error) {
    if (!options.preservePreviewOnError) {
      preview.replaceChildren();
      previewState.textContent = "Invalid";
    }
    status.textContent = error instanceof Error ? error.message : String(error);
    return false;
  }
}

zoomOutButton.addEventListener("click", () => applyZoom(zoom / 1.2));
zoomInButton.addEventListener("click", () => applyZoom(zoom * 1.2));
zoomFitButton.addEventListener("click", fitToView);
preview.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const delta = event.deltaY || event.deltaX;
    if (!delta) {
      return;
    }

    applyZoom(zoom * Math.exp(-delta * 0.002), {
      clientX: event.clientX,
      clientY: event.clientY,
    });
  },
  { passive: false },
);
preview.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || !canvasSize.width) {
    return;
  }
  drag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    originX: offset.x,
    originY: offset.y,
    moved: false,
  };
  preview.setPointerCapture(event.pointerId);
  preview.classList.add("is-panning");
  event.preventDefault();
});
preview.addEventListener("pointermove", (event) => {
  if (!drag || drag.pointerId !== event.pointerId) {
    return;
  }
  const deltaX = event.clientX - drag.startX;
  const deltaY = event.clientY - drag.startY;
  if (!drag.moved && Math.hypot(deltaX, deltaY) > 2) {
    drag.moved = true;
    autoFit = false;
  }
  offset = { x: drag.originX + deltaX, y: drag.originY + deltaY };
  updatePreviewTransform();
});
const stopPanning = (event: PointerEvent) => {
  if (drag?.pointerId !== event.pointerId) {
    return;
  }
  drag = null;
  preview.classList.remove("is-panning");
};
preview.addEventListener("pointerup", stopPanning);
preview.addEventListener("pointercancel", stopPanning);
preview.addEventListener("keydown", (event) => {
  const panAmount = 40;
  const panByKey: Record<string, { x: number; y: number }> = {
    ArrowLeft: { x: -panAmount, y: 0 },
    ArrowRight: { x: panAmount, y: 0 },
    ArrowUp: { x: 0, y: -panAmount },
    ArrowDown: { x: 0, y: panAmount },
  };
  if (panByKey[event.key]) {
    autoFit = false;
    offset = {
      x: offset.x + panByKey[event.key].x,
      y: offset.y + panByKey[event.key].y,
    };
    updatePreviewTransform();
    event.preventDefault();
  } else if (event.key === "+" || event.key === "=") {
    applyZoom(zoom * 1.2);
    event.preventDefault();
  } else if (event.key === "-") {
    applyZoom(zoom / 1.2);
    event.preventDefault();
  } else if (event.key === "0") {
    fitToView();
    event.preventDefault();
  }
});
new ResizeObserver(() => {
  if (autoFit) {
    fitToView();
  }
}).observe(preview);

drawButton.addEventListener("click", () => {
  drawCircuit();
});
initializeChatbots({
  showChatbotsButton,
  drawingScreen,
  chatbotsScreen,
  onCircuitSpec(spec, explicitApply) {
    if (!explicitApply && input.value !== lastRenderedSpecText) {
      return "editor-has-unsaved-changes";
    }

    const specText = JSON.stringify(spec, null, 2);
    if (
      !drawCircuit(specText, {
        preservePreviewOnError: true,
        generated: true,
      })
    ) {
      return "not-drawn";
    }

    input.value = specText;
    drawingScreen.hidden = false;
    chatbotsScreen.hidden = true;
    drawButton.focus();
    return "drawn";
  },
});
input.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    drawCircuit();
  }
});

drawCircuit();
