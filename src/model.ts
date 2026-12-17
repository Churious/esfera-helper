// Future contracts only. No model is registered in this build.
import type { Point, Box } from "./cv";
export type Mode = "normal" | "super";
export interface Measurement {
  id: string;
  patch: string;
  recording: string;
  frameMs: number;
  resolution: [number, number];
  uiScale: number;
  cameraOffset?: Point;
  map: Box;
  pattern: "A" | "B" | "unknown";
  cannon: Point;
  gates: { id: string; center: Point; radius?: number }[];
  mode: Mode;
  erdaBefore: number;
  erdaAfter?: number;
  power?: number;
  pointer: Point;
  input: { key: "up" | "down" | "space"; startMs: number; endMs: number }[];
  trail: { ms: number; position: Point }[];
  outcome: "hit" | "miss" | "support" | "unknown";
  disappeared: string[];
}
export interface ModelConfig {
  version: string;
  patch: string;
  method: "lookup" | "fitted";
  trainingIds: string[];
  cost: Record<Mode, number>;
  parameters: Record<string, number[]>;
}
export interface Calibrator {
  fit(samples: Measurement[]): ModelConfig | undefined;
  evaluate(
    config: ModelConfig,
    heldOut: Measurement[],
  ): { coverage: number; hitRate?: number; count: number };
}
export interface Advisor {
  suggest(
    frame: Measurement,
    model: ModelConfig,
  ):
    | undefined
    | {
        mode: Mode;
        target: string;
        instruction: string;
        confidence: number;
        sampleCount: number;
      };
}
