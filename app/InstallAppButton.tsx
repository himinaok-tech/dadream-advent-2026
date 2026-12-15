"use client";

import { useState, useSyncExternalStore } from "react";

// 크롬/삼성인터넷 등이 보내는 설치 프롬프트 이벤트 (표준 타입에 없음)
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

declare global {
  interface Window {
    __installPrompt?: BeforeInstallPromptEvent | null;
  }
}

type Platform = "kakao" | "inapp" | "ios" | "android" | "desktop";

function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/NAVER\(|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp/i.test(ua)) return "inapp";
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  if (isIOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

// ---- 설치 프롬프트 / 설치 여부 구독 ----
function subscribeInstall(onChange: () => void) {
  const onPrompt = (e: Event) => {
    e.preventDefault();
    window.__installPrompt = e as BeforeInstallPromptEvent;
    onChange();
  };
  const onInstalled = () => {
    window.__installPrompt = null;
    onChange();
  };
  const mq = window.matchMedia("(display-mode: standalone)");
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  window.addEventListener("dadream-install-ready", onChange);
  mq.addEventListener("change", onChange);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
    window.removeEventListener("dadream-install-ready", onChange);
    mq.removeEventListener("change", onChange);
  };
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export default function InstallAppButton() {
  const installed = useSyncExternalStore(subscribeInstall, isStandalone, () => false);
  const installPrompt = useSyncExternalStore(
    subscribeInstall,
    () => window.__installPrompt ?? null,
    () => null
  );
  const [guide, setGuide] = useState<Platform | null>(null);

  // 이미 홈 화면 앱으로 실행 중이면 버튼을 숨김
  if (installed) return null;

  const handleClick = async () => {
    const platform = detectPlatform();
    // 크롬 등에서 바로 설치 가능한 경우: 설치 창을 띄움
    if (installPrompt && platform !== "kakao" && platform !== "inapp") {
      try {
        await installPrompt.prompt();
        await installPrompt.userChoice;
      } catch (e) {
        console.error(e);
      }
      // 프롬프트는 한 번만 쓸 수 있으므로 비우고 다시 그리도록 알림
      window.__installPrompt = null;
      window.dispatchEvent(new Event("dadream-install-ready"));
      return;
    }
    setGuide(platform);
  };

  const openInExternalBrowser = () => {
    window.location.href =
      "kakaotalk://web/openExternal?url=" + encodeURIComponent(window.location.href);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="text-xs bg-amber-400 hover:bg-amber-300 text-stone-950 font-semibold px-3 py-1.5 rounded-full shadow-sm"
      >
        📲 앱 추가
      </button>

      {guide && (
        <div
          className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center p-4 z-50"
          onClick={() => setGuide(null)}
        >
          <div
            className="bg-white text-stone-900 rounded-2xl p-5 max-w-sm w-full shadow-lg"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-guide-title"
          >
            <h3 id="install-guide-title" className="text-base font-bold mb-1">
              홈 화면에 앱 추가하기
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              바로가기 아이콘을 만들어 두면 매일 한 번에 묵상집을 열 수 있어요.
            </p>

            {guide === "kakao" && (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed">
                  카카오톡 안에서는 바로 추가할 수 없어요.
                  <br />
                  아래 버튼을 눌러 <b>기본 브라우저</b>로 연 다음, 다시{" "}
                  <b>[앱 추가]</b> 버튼을 눌러주세요.
                </p>
                <button
                  type="button"
                  onClick={openInExternalBrowser}
                  className="w-full bg-emerald-800 text-white font-semibold py-2.5 rounded-xl text-sm"
                >
                  기본 브라우저로 열기
                </button>
              </div>
            )}

            {guide === "inapp" && (
              <ol className="text-sm leading-relaxed list-decimal pl-5 space-y-1.5">
                <li>
                  화면의 <b>⋮</b> 또는 <b>···</b> 메뉴를 누르세요.
                </li>
                <li>
                  <b>다른 브라우저로 열기</b> (크롬·사파리)를 선택하세요.
                </li>
                <li>
                  열린 화면에서 다시 <b>[앱 추가]</b> 버튼을 눌러주세요.
                </li>
              </ol>
            )}

            {guide === "ios" && (
              <ol className="text-sm leading-relaxed list-decimal pl-5 space-y-1.5">
                <li>
                  화면 아래(또는 주소창 옆)의 <b>공유 버튼</b>{" "}
                  <span aria-hidden className="inline-block border border-stone-300 rounded px-1 text-xs">
                    ⬆︎
                  </span>{" "}
                  을 누르세요.
                </li>
                <li>
                  목록을 내려 <b>홈 화면에 추가</b>를 누르세요.
                </li>
                <li>
                  오른쪽 위 <b>추가</b>를 누르면 완료!
                </li>
              </ol>
            )}

            {guide === "android" && (
              <ol className="text-sm leading-relaxed list-decimal pl-5 space-y-1.5">
                <li>
                  <b>크롬</b>: 오른쪽 위 <b>⋮</b> 메뉴 → <b>홈 화면에 추가</b> 또는{" "}
                  <b>앱 설치</b>
                </li>
                <li>
                  <b>삼성 인터넷</b>: 아래 <b>≡</b> 메뉴 → <b>현재 페이지 추가</b> →{" "}
                  <b>홈 화면</b>
                </li>
              </ol>
            )}

            {guide === "desktop" && (
              <p className="text-sm leading-relaxed">
                주소창 오른쪽의 <b>설치</b> 아이콘을 누르거나, 브라우저 메뉴에서{" "}
                <b>앱 설치 / 홈 화면에 추가</b>를 선택하세요.
                <br />
                휴대폰에서 열면 더 편하게 사용할 수 있어요.
              </p>
            )}

            <button
              type="button"
              onClick={() => setGuide(null)}
              className="w-full mt-4 py-2 text-xs font-semibold rounded-lg bg-stone-100 text-stone-700"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </>
  );
}
