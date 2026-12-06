// Local helper: same as playwright.config.ts but without video recording
// (the ffmpeg add-on isn't installed on this machine).
import base from "./playwright.config";

export default { ...base, use: { ...base.use, video: "off" as const } };
