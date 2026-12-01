import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { CLASS_LIST, DEVOTIONS } from "@/lib/devotions";

export async function GET(req: NextRequest) {
  try {
    void req.nextUrl.searchParams;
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

    const allUniqueStudents = new Set(
      rows.map((r) => `${r.class_name}::${r.nickname}::${r.password_hash}`)
    );

    return NextResponse.json({
      overallParticipants: allUniqueStudents.size,
      overallComments: rows.length,
      classes: classSummary,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "통계를 불러오지 못했습니다." }, { status: 500 });
  }
}