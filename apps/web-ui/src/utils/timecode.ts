/** Format seconds as authentic DaVinci Resolve HH:MM:SS:FF timecode. */
export function formatTimecode(sec: number, fps = 60): string {
  const safe = Math.max(0, sec);
  const totalFrames = Math.floor(safe * fps);
  const frames = totalFrames % fps;
  const totalSec = Math.floor(totalFrames / fps);
  const seconds = totalSec % 60;
  const minutes = Math.floor(totalSec / 60) % 60;
  const hours = Math.floor(totalSec / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}:${pad(frames)}`;
}

/** Calculate total timeline duration across all 8 tracks. */
export function getTimelineDuration(
  tracks: Record<string, Array<{ end_sec: number }>>
): number {
  let maxEnd = 0;
  for (const list of Object.values(tracks)) {
    for (const c of list) {
      if (c.end_sec > maxEnd) maxEnd = c.end_sec;
    }
  }
  return Math.max(10, Number(maxEnd.toFixed(2)));
}
