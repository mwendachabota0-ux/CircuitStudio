export type GroqVisionReview = {
    verdict: "bad" | "good" | "excellent" | "uncertain";
    summary: string;
    scores: {
        readability: number;
        layout_and_spacing: number;
        electrical_conventions: number;
        connection_clarity: number;
        overall_finish: number;
    };
    strengths: string[];
    findings: Array<{
        severity: "critical" | "major" | "minor" | "note";
        category: string;
        observation: string;
        recommendation: string;
    }>;
    uncertainties: string[];
};
export type GroqVisionReviewResult = {
    model: string;
    imageBytes: number;
    review: GroqVisionReview;
};
export declare class GroqVisionReviewError extends Error {
    readonly statusCode: number;
    readonly retryable: boolean;
    constructor(message: string, statusCode: number, retryable: boolean);
}
export declare function getGroqVisionKeys(): string[];
export declare function parseVisionReview(value: unknown): GroqVisionReview;
export declare function runWithRotatingKeys<T>(keys: string[], startIndex: number, operation: (key: string) => Promise<T>, shouldRotate: (error: unknown) => boolean, onRetry: (nextAttempt: number, error: unknown) => void, onCursorChange: (nextIndex: number) => void): Promise<T>;
export declare function isShortWindowRateLimit(message: string): boolean;
export declare function reviewCircuitImage(input: {
    image: unknown;
    context?: string;
    keys?: string[];
    startIndex?: number;
    onCursorChange?: (nextIndex: number) => void;
}): Promise<GroqVisionReviewResult>;
//# sourceMappingURL=index.d.ts.map