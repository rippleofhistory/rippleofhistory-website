import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.rippleofhistory.therip";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outPath = path.join(root, "public", "images", "google-play-qr.svg");

const svg = await QRCode.toString(PLAY_STORE_URL, {
  type: "svg",
  margin: 1,
  errorCorrectionLevel: "M",
  color: { dark: "#050403", light: "#f6e7a8" },
});

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, svg);
console.log(`Wrote ${outPath}`);
