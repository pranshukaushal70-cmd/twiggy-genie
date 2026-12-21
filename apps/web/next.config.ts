import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnvFile } from "node:process";
import type { NextConfig } from "next";

const envPath = resolve(process.cwd(), "../../.env");
if (existsSync(envPath)) loadEnvFile(envPath);

const publicApiUrl = process.env.NEXT_PUBLIC_API_URL;
if (publicApiUrl && !/^https?:$/.test(URL.parse(publicApiUrl)?.protocol ?? "")) {
  throw new Error("Invalid frontend environment field: NEXT_PUBLIC_API_URL");
}

const config: NextConfig = {
  transpilePackages: ["@twiggy/shared"],
};

export default config;
