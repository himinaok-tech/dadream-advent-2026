import { NextResponse, connection } from "next/server";
import { getSql } from "@/lib/db";
import { CLASS_LIST, DEVOTIONS } from "@/lib/devotions";

export async function GET() {
  // 빌드 시 정적 응답으로 굳지 않고 항상 요청 시점에 집계하도록 함 (try 밖에 둬야 함)
  await connection();
  try {
    const sql = getSql();

    const rows = await sql`
      SELECT devotion_date, class_name, nickname, password_hash
      FROM devotion_comments
      WHERE is_hidden = FALSE
    `;

    const classSummary = CLASS_LIST.map((className) => {
      const classRows = rows.filter((r) => r.class_name === className);
      const uniqueStudents = new Set(
        classRows.map((r) => `${r.nickname}::${r.password_hash}`)
      );

      const daily = DEVOTIONS.map((d) => {
        const dayRows = classRows.filter((r) => r.devotion_date === d.date);
        const dayStudents = new Set(
          dayRows.map((r) => `${r.nickname}::${r.password_hash}`)
        );
        return {
          date: d.date,
          displayDate: d.displayDate,
          participants: dayStudents.size,
          comments: dayRows.length,
        };
      });

      return {
        className,
        totalParticipants: uniqueStudents.size,
        totalComments: classRows.length,
        daily,
      };
    });

    const studentKey = (r: Record<string, unknown>) =>
      `${r.class_name}::${r.nickname}::${r.password_hash}`;

    const allUniqueStudents = new Set(rows.map(studentKey));

    // 모든 반을 합친 일자별 참여 현황
    const overallDaily = DEVOTIONS.map((d) => {
      const dayRows = rows.filter((r) => r.devotion_date === d.date);
      return {
        date: d.date,
        displayDate: d.displayDate,
        participants: new Set(dayRows.map(studentKey)).size,
        comments: dayRows.length,
      };
    });

    // 참여자별 누적 건수 순위 (시상용). 비밀번호 해시는 내보내지 않음
    const byStudent = new Map<
      string,
      { className: string; nickname: string; comments: number; dates: Set<string> }
    >();
    for (const r of rows) {
      const key = studentKey(r);
      let s = byStudent.get(key);
      if (!s) {
        s = { className: r.class_name, nickname: r.nickname, comments: 0, dates: new Set() };
        byStudent.set(key, s);
      }
      s.comments += 1;
      s.dates.add(r.devotion_date);
    }
    const ranking = [...byStudent.values()]
      .map((s) => ({
        className: s.className,
        nickname: s.nickname,
        comments: s.comments,
        days: s.dates.size,
      }))
      .sort(
        (a, b) =>
          b.comments - a.comments ||
          b.days - a.days ||
          a.className.localeCompare(b.className, "ko") ||
          a.nickname.localeCompare(b.nickname, "ko")
      );

    return NextResponse.json(
      {
        overallParticipants: allUniqueStudents.size,
        overallComments: rows.length,
        overallDaily,
        ranking,
        classes: classSummary,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "통계를 불러오지 못했습니다." }, { status: 500 });
  }
}