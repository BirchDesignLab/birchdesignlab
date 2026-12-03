/**
 * The site pieces' captured pages (#143): Cheer and Chatter, Magnolia & Mane and Bayou Kitchen open to the real site, top
 * to bottom, instead of a drawn page. captures.json is written by scripts/lab-wall/captures.mjs along with the chunks in
 * public/lab-wall/captures/; run it again when a site changes.
 */
import manifest from './captures.json';

export type CaptureDevice = 'desk' | 'phone';

export interface CaptureInfo {
  /** The page's width and height in CSS px. */
  w: number;
  h: number;
  /** The pixel ratio it was captured at. */
  dpr: number;
  /** Each chunk's height in CSS px, top to bottom. */
  chunks: number[];
}

export const CAPTURE_DIR = '/lab-wall/captures/';

const M = manifest as Record<string, Partial<Record<CaptureDevice, CaptureInfo>>>;

/** The ids that have a captured page. */
export const CAPTURE_IDS: readonly string[] = Object.keys(M);

/** A piece's capture for a device (desktop and tablet use desk), or null. */
export function captureInfo(id: string, device: CaptureDevice): CaptureInfo | null {
  return M[id]?.[device] ?? null;
}

/** Chunk n of a piece's capture for a device. */
export function captureSrc(id: string, device: CaptureDevice, n: number): string {
  return CAPTURE_DIR + id + '-' + device + '-' + n + '.webp';
}
