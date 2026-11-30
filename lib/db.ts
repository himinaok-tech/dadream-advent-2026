import { neon } from "@neondatabase/serverless";
import crypto from "crypto";

export function getSql() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL 환경변수가 설정되지 않았습니다.");
  }
  return neon(process.env.DATABASE_URL);
}

export function hashPin(pin: string): string {
  return crypto.createHash("sha256").update(`dadream2026:${pin}`).digest("hex");
}

export function isValidAdmin(password: string | null): boolean {
  if (!password || !process.env.ADMIN_PASSWORD) return false;
  return password === process.env.ADMIN_PASSWORD;
}