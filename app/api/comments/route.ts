import { NextRequest, NextResponse } from "next/server";
import { getSql, hashPin, isValidAdmin } from "@/lib/db";
import { CLASS_LIST } from "@/lib/devotions";

export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date");
    if (!date) {
      return NextResponse.json({ error: "날짜가 필요합니다." }, { status: 400 });
    }

    const adminPass = req.headers.get("x-admin-password");
    const adminMode = isValidAdmin(adminPass);
    const sql = getSql();

    const rows = adminMode
      ? await sql`
          SELECT id, devotion_date, class_name, nickname, content, is_hidden, created_at
          FROM devotion_comments
          WHERE devotion_date = ${date}
          ORDER BY created_at DESC
        `
      : await sql`
          SELECT id, devotion_date, class_name, nickname, content, is_hidden, created_at
          FROM devotion_comments
          WHERE devotion_date = ${date} AND is_hidden = FALSE
          ORDER BY created_at DESC
        `;

    return NextResponse.json(
      { comments: rows },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "댓글을 불러오지 못했습니다." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { devotionDate, className, nickname, pin, content } = body;

    if (!devotionDate || !className || !nickname?.trim() || !pin || !content?.trim()) {
      return NextResponse.json({ error: "모든 항목을 입력해주세요." }, { status: 400 });
    }

    if (!CLASS_LIST.includes(className)) {
      return NextResponse.json({ error: "올바른 반을 선택해주세요." }, { status: 400 });
    }

    if (!/^\d{4}$/.test(pin)) {
      return NextResponse.json({ error: "비밀번호는 숫자 4자리여야 합니다." }, { status: 400 });
    }

    const sql = getSql();
    const passwordHash = hashPin(pin);

    await sql`
      INSERT INTO devotion_comments (devotion_date, class_name, nickname, password_hash, content)
      VALUES (${devotionDate}, ${className}, ${nickname.trim().slice(0, 15)}, ${passwordHash}, ${content.trim().slice(0, 1000)})
    `;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "묵상 등록에 실패했습니다." }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { id, pin, content } = await req.json();

    if (!id || !/^\d{4}$/.test(pin || "") || !content?.trim()) {
      return NextResponse.json(
        { error: "숫자 4자리 비밀번호와 수정할 내용을 입력해주세요." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const passwordHash = hashPin(pin);

    const updated = await sql`
      UPDATE devotion_comments
      SET content = ${content.trim().slice(0, 1000)}
      WHERE id = ${Number(id)} AND password_hash = ${passwordHash}
      RETURNING id
    `;

    if (updated.length === 0) {
      return NextResponse.json(
        { error: "비밀번호가 일치하지 않습니다." },
        { status: 403 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "수정에 실패했습니다." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const adminPass = req.headers.get("x-admin-password");
    if (!isValidAdmin(adminPass)) {
      return NextResponse.json({ error: "관리자 권한이 없습니다." }, { status: 401 });
    }

    const { id, isHidden } = await req.json();
    const sql = getSql();

    await sql`
      UPDATE devotion_comments
      SET is_hidden = ${Boolean(isHidden)}
      WHERE id = ${Number(id)}
    `;

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "상태 변경에 실패했습니다." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id, pin } = await req.json();
    if (!id || !/^\d{4}$/.test(pin || "")) {
      return NextResponse.json({ error: "숫자 4자리 비밀번호를 입력해주세요." }, { status: 400 });
    }

    const sql = getSql();
    const passwordHash = hashPin(pin);

    const deleted = await sql`
      DELETE FROM devotion_comments
      WHERE id = ${Number(id)} AND password_hash = ${passwordHash}
      RETURNING id
    `;

    if (deleted.length === 0) {
      return NextResponse.json({ error: "비밀번호가 일치하지 않습니다." }, { status: 403 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "삭제에 실패했습니다." }, { status: 500 });
  }
}