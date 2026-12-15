"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { CLASS_LIST, DEVOTIONS, ClassName } from "@/lib/devotions";

interface CommentItem {
  id: number;
  devotion_date: string;
  class_name: string;
  nickname: string;
  content: string;
  is_hidden: boolean;
  created_at: string;
}

interface DailyStat {
  date: string;
  displayDate: string;
  participants: number;
  comments: number;
}

interface ClassStat {
  className: ClassName;
  totalParticipants: number;
  totalComments: number;
  daily: DailyStat[];
}

interface DashboardData {
  overallParticipants: number;
  overallComments: number;
  classes: ClassStat[];
}

const USER_STORAGE_KEY = "dadream_advent_2026_profile";

function getTodayKST(): string {
  const now = new Date();
  const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const yyyy = kst.getUTCFullYear();
  const mm = String(kst.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(kst.getUTCDate()).padStart(2, "0");
  const todayStr = `${yyyy}-${mm}-${dd}`;
  const exists = DEVOTIONS.some((d) => d.date === todayStr);
  return exists ? todayStr : DEVOTIONS[0].date;
}

export default function AdventApp() {
  const [activeTab, setActiveTab] = useState<"devotion" | "dashboard">("devotion");
  const [selectedDate, setSelectedDate] = useState<string>(DEVOTIONS[0].date);
  // 오늘 날짜(KST)로 맞춘 뒤에만 댓글을 불러오도록 하는 플래그
  const [dateReady, setDateReady] = useState(false);

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentsError, setCommentsError] = useState(false);
  // 가장 마지막 요청의 응답만 화면에 반영하기 위한 요청 번호
  const commentsRequestSeq = useRef(0);
  const dashboardRequestSeq = useRef(0);

  const [className, setClassName] = useState<ClassName>(CLASS_LIST[0]);
  const [nickname, setNickname] = useState("");
  const [pin, setPin] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [hasSavedProfile, setHasSavedProfile] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [editPin, setEditPin] = useState("");
  const [updating, setUpdating] = useState(false);

  const [adminPassword, setAdminPassword] = useState<string>("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [adminInput, setAdminInput] = useState("");

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [selectedDashClass, setSelectedDashClass] = useState<ClassName>(CLASS_LIST[0]);
  const [loadingDash, setLoadingDash] = useState(false);

  useEffect(() => {
    setSelectedDate(getTodayKST());
    setDateReady(true);

    try {
      const saved = window.localStorage.getItem(USER_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.className && CLASS_LIST.some((c) => c === parsed.className)) {
          setClassName(parsed.className as ClassName);
        }
        if (typeof parsed.nickname === "string") {
          setNickname(parsed.nickname);
        }
        if (typeof parsed.pin === "string" && /^\d{4}$/.test(parsed.pin)) {
          setPin(parsed.pin);
        }
        setHasSavedProfile(true);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  const currentIdx = DEVOTIONS.findIndex((d) => d.date === selectedDate);
  const currentDevotion = DEVOTIONS[currentIdx >= 0 ? currentIdx : 0];

  const fetchComments = useCallback(async () => {
    const seq = ++commentsRequestSeq.current;
    const date = selectedDate;

    setLoadingComments(true);
    setCommentsError(false);
    setEditingId(null);
    // 다른 날짜의 글이 잠깐이라도 남아 보이지 않도록 먼저 비움
    setComments([]);

    try {
      const res = await fetch(`/api/comments?date=${encodeURIComponent(date)}`, {
        cache: "no-store",
        headers: isAdmin ? { "x-admin-password": adminPassword } : {},
      });
      const data = await res.json();
      // 그 사이 날짜가 바뀌어 새 요청이 나갔다면 이 응답은 버림
      if (seq !== commentsRequestSeq.current) return;

      if (res.ok && Array.isArray(data.comments)) {
        setComments(
          (data.comments as CommentItem[]).filter((c) => c.devotion_date === date)
        );
      } else {
        setCommentsError(true);
      }
    } catch (e) {
      console.error(e);
      if (seq === commentsRequestSeq.current) setCommentsError(true);
    } finally {
      if (seq === commentsRequestSeq.current) setLoadingComments(false);
    }
  }, [selectedDate, isAdmin, adminPassword]);

  useEffect(() => {
    if (!dateReady) return;
    fetchComments();
  }, [dateReady, fetchComments]);

  const fetchDashboard = useCallback(async () => {
    const seq = ++dashboardRequestSeq.current;
    setLoadingDash(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const data = await res.json();
      if (seq !== dashboardRequestSeq.current) return;
      if (res.ok && data.classes) setDashboard(data);
    } catch (e) {
      console.error(e);
    } finally {
      if (seq === dashboardRequestSeq.current) setLoadingDash(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "dashboard") {
      fetchDashboard();
    }
  }, [activeTab, fetchDashboard]);

  const handleClearProfile = () => {
    try {
      window.localStorage.removeItem(USER_STORAGE_KEY);
    } catch (e) {
      console.error(e);
    }
    setClassName(CLASS_LIST[0]);
    setNickname("");
    setPin("");
    setHasSavedProfile(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim() || !/^\d{4}$/.test(pin) || !content.trim()) {
      alert("반, 가명, 숫자 4자리 비밀번호, 묵상 내용을 모두 입력해주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          devotionDate: selectedDate,
          className,
          nickname,
          pin,
          content,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "등록에 실패했습니다.");
      } else {
        try {
          window.localStorage.setItem(
            USER_STORAGE_KEY,
            JSON.stringify({
              className,
              nickname: nickname.trim(),
              pin,
            })
          );
          setHasSavedProfile(true);
        } catch (e) {
          console.error(e);
        }
        setContent("");
        fetchComments();
      }
    } catch {
      alert("네트워크 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (item: CommentItem) => {
    setEditingId(item.id);
    setEditContent(item.content);
    if (
      className === item.class_name &&
      nickname.trim() === item.nickname &&
      /^\d{4}$/.test(pin)
    ) {
      setEditPin(pin);
    } else {
      setEditPin("");
    }
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditContent("");
    setEditPin("");
  };

  const handleUpdateComment = async (id: number) => {
    if (!/^\d{4}$/.test(editPin)) {
      alert("작성 시 입력한 숫자 4자리 비밀번호를 입력해주세요.");
      return;
    }
    if (!editContent.trim()) {
      alert("수정할 내용을 입력해주세요.");
      return;
    }

    setUpdating(true);
    try {
      const res = await fetch("/api/comments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          pin: editPin,
          content: editContent,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "수정에 실패했습니다.");
      } else {
        cancelEditing();
        fetchComments();
      }
    } catch {
      alert("네트워크 오류가 발생했습니다.");
    } finally {
      setUpdating(false);
    }
  };

  const handleDeleteByOwner = async (item: CommentItem) => {
    const defaultPin =
      className === item.class_name &&
      nickname.trim() === item.nickname &&
      /^\d{4}$/.test(pin)
        ? pin
        : "";

    const inputPin = window.prompt(
      "작성 시 입력한 비밀번호 4자리를 입력하세요.",
      defaultPin
    );
    if (!inputPin) return;

    const res = await fetch("/api/comments", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: item.id, pin: inputPin }),
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "삭제할 수 없습니다.");
    } else {
      alert("삭제되었습니다.");
      fetchComments();
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: adminInput }),
    });
    if (res.ok) {
      setAdminPassword(adminInput);
      setIsAdmin(true);
      setShowAdminModal(false);
      setAdminInput("");
    } else {
      alert("관리자 비밀번호가 일치하지 않습니다.");
    }
  };

  const handleToggleHide = async (id: number, nextHidden: boolean) => {
    const res = await fetch("/api/comments", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "x-admin-password": adminPassword,
      },
      body: JSON.stringify({ id, isHidden: nextHidden }),
    });
    if (res.ok) {
      fetchComments();
    } else {
      alert("처리에 실패했습니다.");
    }
  };

  const selectedClassDetail = dashboard?.classes.find(
    (c) => c.className === selectedDashClass
  );
  const maxParticipants = Math.max(
    1,
    ...(dashboard?.classes.map((c) => c.totalParticipants) || [1])
  );

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 pb-16">
      <header className="bg-emerald-900 text-white px-4 py-5 shadow-sm">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-200">온천제일교회 다드림청소년부</p>
            <h1 className="text-lg font-bold tracking-tight">2026 대림절 묵상집</h1>
          </div>
          {isAdmin ? (
            <button
              onClick={() => {
                setIsAdmin(false);
                setAdminPassword("");
              }}
              className="text-xs bg-amber-500 text-stone-950 font-semibold px-3 py-1.5 rounded-full"
            >
              관리자 모드 해제
            </button>
          ) : (
            <button
              onClick={() => setShowAdminModal(true)}
              className="text-xs bg-emerald-800 hover:bg-emerald-700 text-emerald-100 px-3 py-1.5 rounded-full border border-emerald-700"
            >
              선생님 관리
            </button>
          )}
        </div>
      </header>

      <nav className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-lg mx-auto grid grid-cols-2">
          <button
            onClick={() => setActiveTab("devotion")}
            className={`py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "devotion"
                ? "border-emerald-800 text-emerald-900"
                : "border-transparent text-stone-500"
            }`}
          >
            오늘의 말씀 & 나눔
          </button>
          <button
            onClick={() => setActiveTab("dashboard")}
            className={`py-3 text-sm font-semibold border-b-2 transition-colors ${
              activeTab === "dashboard"
                ? "border-emerald-800 text-emerald-900"
                : "border-transparent text-stone-500"
            }`}
          >
            반별 참여 현황
          </button>
        </div>
      </nav>

      <main className="max-w-lg mx-auto px-4 pt-5">
        {activeTab === "devotion" ? (
          <div className="space-y-5">
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-stone-200">
              <div className="flex items-center justify-between gap-2 mb-3">
                <button
                  disabled={currentIdx <= 0}
                  onClick={() => setSelectedDate(DEVOTIONS[currentIdx - 1].date)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-100 disabled:opacity-40"
                >
                  이전 날
                </button>

                <select
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="flex-1 text-center text-sm font-bold bg-stone-100 py-2 px-2 rounded-lg text-stone-800"
                >
                  {DEVOTIONS.map((d) => (
                    <option key={d.date} value={d.date}>
                      {d.displayDate} - {d.scriptureTitle}
                    </option>
                  ))}
                </select>

                <button
                  disabled={currentIdx >= DEVOTIONS.length - 1}
                  onClick={() => setSelectedDate(DEVOTIONS[currentIdx + 1].date)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-100 disabled:opacity-40"
                >
                  다음 날
                </button>
              </div>

              <div className="bg-emerald-50 border border-emerald-100 rounded-xl p-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-800 text-white">
                    {currentDevotion.week} : {currentDevotion.theme}
                  </span>
                  <span className="text-xs text-emerald-800 font-medium">
                    {currentDevotion.themeVerse}
                  </span>
                </div>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  {currentDevotion.themeDesc}
                </p>
              </div>
            </div>

            <article className="bg-white rounded-2xl p-5 shadow-sm border border-stone-200">
              <p className="text-xs text-stone-500 mb-1">{currentDevotion.displayDate}</p>
              <h2 className="text-xl font-bold text-stone-900 mb-4">
                {currentDevotion.scriptureTitle}
              </h2>

              <div className="space-y-2.5 text-[15px] leading-7 text-stone-800 border-t border-b border-stone-100 py-4">
                {currentDevotion.verses.map((v, i) => (
                  <p key={i}>{v}</p>
                ))}
              </div>

              <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-4">
                <p className="text-xs font-bold text-amber-900 mb-1">오늘의 묵상 질문</p>
                <p className="text-sm font-semibold text-stone-900 leading-relaxed">
                  Q. {currentDevotion.question}
                </p>
              </div>
            </article>

            <section className="bg-white rounded-2xl p-5 shadow-sm border border-stone-200">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-bold text-stone-900">나의 묵상 나누기</h3>
                {hasSavedProfile && (
                  <button
                    type="button"
                    onClick={handleClearProfile}
                    className="text-xs text-stone-500 underline hover:text-stone-800"
                  >
                    내 정보 초기화
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-xs text-stone-500 mb-1">반 선택</label>
                    <select
                      value={className}
                      onChange={(e) => setClassName(e.target.value as ClassName)}
                      className="w-full text-sm border border-stone-300 rounded-lg px-2 py-2 bg-white"
                    >
                      {CLASS_LIST.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-stone-500 mb-1">가명</label>
                    <input
                      type="text"
                      maxLength={15}
                      placeholder="예: 다윗"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      className="w-full text-sm border border-stone-300 rounded-lg px-2.5 py-2"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-stone-500 mb-1">폰 뒤 4자리</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      placeholder="1234"
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                      className="w-full text-sm border border-stone-300 rounded-lg px-2.5 py-2"
                    />
                  </div>
                </div>

                <p className="text-[11px] text-stone-400">
                  * 한 번 등록한 반·가명·비밀번호는 이 휴대폰에 자동 저장됩니다.
                </p>

                <div>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    placeholder="오늘 말씀을 읽고 느낀 점이나 기도제목을 자유롭게 적어주세요."
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    className="w-full text-sm border border-stone-300 rounded-lg p-3 leading-relaxed"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-semibold py-2.5 rounded-xl text-sm disabled:opacity-50"
                >
                  {submitting ? "등록 중..." : "묵상 나눔 등록하기"}
                </button>
              </form>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <h3 className="text-sm font-bold text-stone-700">
                  함께 나눈 묵상 ({comments.length}건)
                </h3>
              </div>

              {loadingComments || !dateReady ? (
                <p className="text-center text-sm text-stone-400 py-8">불러오는 중...</p>
              ) : commentsError ? (
                <div className="bg-white rounded-2xl p-6 text-center text-sm text-stone-500 border border-stone-200 space-y-3">
                  <p>묵상 나눔을 불러오지 못했습니다.</p>
                  <button
                    type="button"
                    onClick={() => fetchComments()}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-100 text-stone-700"
                  >
                    다시 불러오기
                  </button>
                </div>
              ) : comments.length === 0 ? (
                <div className="bg-white rounded-2xl p-8 text-center text-sm text-stone-400 border border-stone-200">
                  아직 등록된 묵상이 없습니다. 첫 번째로 나눔을 남겨보세요!
                </div>
              ) : (
                comments.map((item) => {
                  const isEditingThis = editingId === item.id;

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-4 border shadow-sm ${
                        item.is_hidden
                          ? "bg-stone-200 border-stone-300 opacity-75"
                          : "bg-white border-stone-200"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded">
                            {item.class_name}
                          </span>
                          <span className="text-sm font-bold text-stone-900">
                            {item.nickname}
                          </span>
                          {item.is_hidden && (
                            <span className="text-xs font-bold text-red-600">
                              [가려진 글]
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5">
                          {isAdmin && (
                            <button
                              onClick={() => handleToggleHide(item.id, !item.is_hidden)}
                              className="text-xs px-2 py-1 rounded bg-amber-100 text-amber-900 font-medium"
                            >
                              {item.is_hidden ? "가리기 해제" : "가리기"}
                            </button>
                          )}
                          {!isEditingThis && (
                            <button
                              onClick={() => startEditing(item)}
                              className="text-xs text-stone-500 hover:text-emerald-800"
                            >
                              수정
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteByOwner(item)}
                            className="text-xs text-stone-400 hover:text-red-600"
                          >
                            삭제
                          </button>
                        </div>
                      </div>

                      {isEditingThis ? (
                        <div className="space-y-2.5 pt-1">
                          <textarea
                            rows={3}
                            maxLength={1000}
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            className="w-full text-sm border border-emerald-600 rounded-lg p-2.5 leading-relaxed bg-emerald-50/30"
                            autoFocus
                          />
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              placeholder="비밀번호 4자리"
                              value={editPin}
                              onChange={(e) =>
                                setEditPin(e.target.value.replace(/\D/g, ""))
                              }
                              className="w-32 text-xs border border-stone-300 rounded-lg px-2.5 py-1.5 bg-white"
                            />
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={cancelEditing}
                                disabled={updating}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-stone-100 text-stone-700"
                              >
                                취소
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUpdateComment(item.id)}
                                disabled={updating}
                                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-800 text-white disabled:opacity-50"
                              >
                                {updating ? "저장 중..." : "저장"}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-stone-800 whitespace-pre-wrap leading-relaxed">
                          {item.content}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            {loadingDash || !dashboard ? (
              <p className="text-center text-sm text-stone-400 py-12">통계를 집계하는 중...</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
                    <p className="text-xs text-stone-500">전체 누적 참여 인원</p>
                    <p className="text-2xl font-bold text-emerald-900 mt-1">
                      {dashboard.overallParticipants}명
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-4 border border-stone-200 shadow-sm">
                    <p className="text-xs text-stone-500">전체 누적 묵상 건수</p>
                    <p className="text-2xl font-bold text-stone-900 mt-1">
                      {dashboard.overallComments}건
                    </p>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
                  <div className="flex items-center justify-between mb-1">
                    <h2 className="text-base font-bold text-stone-900">
                      반별 누적 참여 현황
                    </h2>
                    <button
                      type="button"
                      onClick={() => fetchDashboard()}
                      className="text-xs px-2.5 py-1 rounded-lg bg-stone-100 text-stone-600 hover:text-stone-900"
                    >
                      새로고침
                    </button>
                  </div>
                  <p className="text-xs text-stone-500 mb-4">
                    반을 클릭하면 아래에서 일자별 참여 인원을 확인할 수 있습니다.
                  </p>

                  <div className="space-y-3">
                    {dashboard.classes.map((c) => {
                      const widthPercent = Math.round(
                        (c.totalParticipants / maxParticipants) * 100
                      );
                      const isSelected = selectedDashClass === c.className;

                      return (
                        <button
                          key={c.className}
                          onClick={() => setSelectedDashClass(c.className)}
                          className={`w-full text-left p-3 rounded-xl border transition-all ${
                            isSelected
                              ? "border-emerald-700 bg-emerald-50/60"
                              : "border-stone-200 hover:bg-stone-50"
                          }`}
                        >
                          <div className="flex items-center justify-between text-sm mb-1.5">
                            <span className="font-bold text-stone-900">{c.className}</span>
                            <span className="text-xs font-semibold text-emerald-900">
                              참여 {c.totalParticipants}명 · 총 {c.totalComments}건
                            </span>
                          </div>
                          <div className="w-full h-2.5 bg-stone-100 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-700 rounded-full transition-all"
                              style={{ width: `${widthPercent}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedClassDetail && (
                  <div className="bg-white rounded-2xl p-5 border border-stone-200 shadow-sm">
                    <h3 className="text-base font-bold text-stone-900 mb-3">
                      {selectedClassDetail.className} 일자별 참여 현황
                    </h3>
                    <div className="divide-y divide-stone-100">
                      {selectedClassDetail.daily.map((day) => (
                        <div
                          key={day.date}
                          className="py-2.5 flex items-center justify-between text-sm"
                        >
                          <span className="text-stone-700">{day.displayDate}</span>
                          <div className="flex items-center gap-3">
                            <span
                              className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                day.participants > 0
                                  ? "bg-emerald-100 text-emerald-900"
                                  : "bg-stone-100 text-stone-400"
                              }`}
                            >
                              {day.participants}명 참여
                            </span>
                            <span className="text-xs text-stone-400 w-10 text-right">
                              {day.comments}건
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {showAdminModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-5 max-w-xs w-full shadow-lg">
            <h3 className="text-base font-bold text-stone-900 mb-2">선생님 관리자 인증</h3>
            <p className="text-xs text-stone-500 mb-3">
              부적절한 댓글 가리기 관리를 위해 비밀번호를 입력하세요.
            </p>
            <form onSubmit={handleAdminLogin} className="space-y-3">
              <input
                type="password"
                placeholder="관리자 비밀번호"
                value={adminInput}
                onChange={(e) => setAdminInput(e.target.value)}
                className="w-full text-sm border border-stone-300 rounded-lg px-3 py-2"
                autoFocus
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminModal(false)}
                  className="flex-1 py-2 text-xs font-semibold rounded-lg bg-stone-100 text-stone-700"
                >
                  취소
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 text-xs font-semibold rounded-lg bg-emerald-800 text-white"
                >
                  확인
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}