import type { AllData } from "./gameData";

/**
 * Downloads the game data. The file is stored gzip-compressed, as the plain JSON is too large for GitHub.
 */
export async function fetchGameData(): Promise<AllData> {
  const response = await fetch("/data/game-data/all.json.gz");
  if (!response.ok) {
    throw new Error("Network response was not ok");
  }
  const blob = await response.blob();

  // Some web servers send .gz files with "Content-Encoding: gzip", then the browser has already unpacked them.
  const magic = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  const isCompressed = magic[0] === 0x1f && magic[1] === 0x8b;
  const json = isCompressed ? blob.stream().pipeThrough(new DecompressionStream("gzip")) : blob;
  return (await new Response(json).json()) as AllData;
}
