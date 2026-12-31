export function isLive() {
  return process.env.MUSE_LIVE === "1" && !!process.env.FAL_KEY;
}
