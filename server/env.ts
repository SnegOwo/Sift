import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

export const APP_DIR = process.env.SIFT_APP_DIR
  ? path.resolve(process.env.SIFT_APP_DIR)
  : process.cwd();

export const DATA_DIR = process.env.SIFT_DATA_DIR
  ? path.resolve(process.env.SIFT_DATA_DIR)
  : path.join(APP_DIR, ".data");

export const WEB_DIR = process.env.SIFT_WEB_DIR
  ? path.resolve(process.env.SIFT_WEB_DIR)
  : path.join(APP_DIR, "dist");

export const ENV_FILE = process.env.SIFT_ENV_FILE
  ? path.resolve(process.env.SIFT_ENV_FILE)
  : path.join(APP_DIR, ".env");

export const IS_PACKAGED = process.env.SIFT_PACKAGED === "1";

if (existsSync(ENV_FILE)) {
  dotenv.config({ path: ENV_FILE });
}
