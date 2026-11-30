import { NextRequest, NextResponse } from "next/server";
import { isValidAdmin } from "@/lib/db";

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    if (isValidAdmin(password)) {
      return NextResponse.json({ valid: true });
    }
    return NextResponse.json({ valid: false, error: "비밀번호가 올바르지 않습니다." }, { status: 401 });
  } catch {
    return NextResponse.json({ valid: false, error: "오류가 발생했습니다." }, { status: 500 });
  }
}