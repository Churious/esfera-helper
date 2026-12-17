import { sparseMap } from "./sparse";
import { captureMessage, detach } from "./capture";
import { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Orbit,
  Sun,
  Moon,
  BookOpen,
  Info,
  MonitorUp,
  ImagePlus,
  ClipboardPaste,
  Scan,
  Map,
  RotateCcw,
  Target,
  Crosshair,
  ShieldCheck,
  Bug,
  Radio,
  Maximize,
  Minimize,
  Square,
  Layers,
  Check,
  TriangleAlert,
  Monitor,
  Timer,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  tinyGates,
  analyze,
  pixels,
  type Box,
  type Point,
  type Mark,
} from "./cv";
import { Dial } from "./Dial";
import {
  fit,
  smallLayout,
  Tracker,
  identify,
  ticks,
  type Reading,
} from "./guide";
import { detect, compare, unknown, Stabilizer, type Sight } from "./sight";
import "./style.css";

type Config = {
  threshold: number;
  hz: number;
  compact: boolean;
  light?: boolean;
  map?: Box;
  aim?: Box;
  gauge?: Box;
};
const defaults: Config = { threshold: 48, hz: 5, compact: false };
const tools = [
  "선택",
  "미니맵",
  "조준부",
  "게이지",
  "목표물",
  "플레이어",
  "포탑",
] as const;
type Tool = (typeof tools)[number];
const regions = { 미니맵: "map", 조준부: "aim", 게이지: "gauge" } as const;
const hints: Record<Tool, string> = {
  선택: "목표물을 선택하면 위치와 인식 점수를 확인할 수 있습니다.",
  미니맵: "전체 화면에서 미니맵 안쪽을 드래그하세요.",
  조준부: "포인터 축이 왼쪽 아래에 오도록 조준 부채꼴을 드래그하세요.",
  게이지: "아이콘을 제외하고 에르다 막대 전체를 드래그하세요.",
  목표물:
    "클릭해서 목표물을 추가하거나 지웁니다. 보정 후에는 목록이 고정됩니다.",
  플레이어: "플레이어 위치를 클릭하세요.",
  포탑: "포탑 중심을 클릭하세요.",
};

const num = (i: number) => String(i + 1).padStart(2, "0");
const blank = () => document.createElement("canvas");
function App() {
  const [cfg, setCfg] = useState<Config>(() => {
    try {
      return {
        ...defaults,
        ...JSON.parse(localStorage.getItem("esfera-v1") || "{}"),
      };
    } catch {
      return defaults;
    }
  });
  const supported =
    window.isSecureContext &&
    typeof navigator.mediaDevices?.getDisplayMedia === "function";
  const [paused, pause] = useState(""),
    [ended, disconnected] = useState(false);
  const tracker = useRef(new Tracker());
  const [src, source] = useState<HTMLCanvasElement | HTMLVideoElement>(blank);
  const [kind, change] = useState("대기"),
    [error, err] = useState(""),
    [pending, wait] = useState(false);
  const [debug, dbg] = useState(false),
    [mask, maskOn] = useState(false),
    [help, open] = useState(false),
    [full, show] = useState(false),
    [editing, edit] = useState(false);
  const [tool, choose] = useState<Tool>("선택"),
    [selected, select] = useState(-1),
    [zoom, magnify] = useState(1);
  const [override, fix] = useState<{
    targets?: Mark[];
    player?: Point;
    cannon?: Point;
  }>({});
  const [drag, setDrag] = useState<Box>(),
    start = useRef<Point | undefined>(undefined);
  const output = useRef<HTMLCanvasElement>(null),
    file = useRef<HTMLInputElement>(null),
    videoRef = useRef<HTMLVideoElement | null>(null),
    epoch = useRef(0);
  const [data, update] = useState<{
    w: number;
    h: number;
    reading: Reading;
    fps: number;
    time: number;
    box: Box;
    roi?: Box;
    targets: Mark[];
    player?: Point;
    cannon?: Point;
    sight: Sight;
    candidates: number;
  }>();
  const idle = kind === "대기",
    live = kind === "화면 공유";
  const config = (patch: Partial<Config>) =>
    setCfg((old) => ({ ...old, ...patch }));
  useEffect(() => {
    try {
      localStorage.setItem("esfera-v1", JSON.stringify(cfg));
    } catch {
      err("브라우저 설정 저장 실패");
    }
  }, [cfg]);
  useEffect(() => {
    tracker.current.clear();
  }, [src, cfg.map, override.targets]);
  function reset() {
    tracker.current.clear();

    fix({});
    choose("선택");
    select(-1);
    show(false);
    magnify(1);
    maskOn(false);
    setDrag(undefined);
  }
  function release() {
    detach(videoRef.current);
    videoRef.current = null;
  }
  function load(s: typeof src, k: string) {
    if (videoRef.current !== s) release();
    pause("");
    disconnected(false);
    update(undefined);
    source(s);
    change(k);
    reset();
    edit(false);
    err("");
    wait(false);
  }
  function stop() {
    epoch.current++;
    release();
    load(blank(), "대기");
    disconnected(true);
  }
  useEffect(() => {
    function leave() {
      epoch.current++;
      release();
    }
    function resume(e: PageTransitionEvent) {
      if (e.persisted) stop();
    }
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", resume);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("pageshow", resume);
      leave();
    };
  }, []);
  async function share() {
    const id = ++epoch.current;
    wait(true);
    err("");
    disconnected(false);
    let deadline: number | undefined;
    try {
      const media = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      if (id !== epoch.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      const v = document.createElement("video");
      v.muted = true;
      v.srcObject = media;
      videoRef.current = v;
      const track = media.getVideoTracks()[0];
      if (!track) throw new DOMException("", "NotFoundError");
      track.onended = () => {
        if (videoRef.current === v) {
          stop();
          disconnected(true);
        }
      };
      const timeout = new Promise<never>((_, reject) => {
        deadline = window.setTimeout(
          () => reject(new DOMException("", "NotReadableError")),
          12000,
        );
      });
      await Promise.race([v.play(), timeout]);
      if (id !== epoch.current) {
        detach(v);
        return;
      }
      if (track.readyState === "ended")
        throw new DOMException("", "NotReadableError");
      load(v, "화면 공유");
      track.onmute = () =>
        pause("공유가 일시 중단됐습니다. 게임 창 최소화를 해제하세요.");
      track.onunmute = () => pause("");
    } catch (e) {
      if (id === epoch.current) {
        release();
        wait(false);
        err(captureMessage(e));
      }
    } finally {
      clearTimeout(deadline);
    }
  }
  async function upload(blob: Blob) {
    if (!/^image\/(png|jpeg|webp|bmp|gif)$/.test(blob.type)) {
      err("PNG, JPG, WebP, BMP, GIF 이미지를 선택하세요.");
      return;
    }
    if (pending && videoRef.current) release();
    const id = ++epoch.current;
    wait(false);
    try {
      const img = await createImageBitmap(blob);
      try {
        if (id !== epoch.current) return;
        if (img.width * img.height > 33e6) throw Error();
        const el = blank();
        el.width = img.width;
        el.height = img.height;
        el.getContext("2d")!.drawImage(img, 0, 0);
        load(el, "이미지");
      } finally {
        img.close();
      }
    } catch {
      if (id === epoch.current)
        err("이미지를 읽지 못했습니다. 33MP 이하의 파일을 확인하세요.");
    }
  }
  useEffect(() => {
    function paste(e: ClipboardEvent) {
      const file = e.clipboardData?.files[0];
      if (file) upload(file);
    }
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);
  async function clipboard() {
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"));
        if (type) {
          upload(await item.getType(type));
          return;
        }
      }
      err("클립보드에 이미지가 없습니다.");
    } catch {
      err("클립보드 접근이 제한되었습니다. Ctrl+V로 붙여넣으세요.");
    }
  }
  useEffect(() => {
    if (idle) return;
    const smooth = new Stabilizer();
    const track = tracker.current;
    const buffer = blank(),
      ctx = buffer.getContext("2d", { willReadFrequently: true })!;
    let last = performance.now(),
      count =
        src instanceof HTMLVideoElement
          ? src.getVideoPlaybackQuality().totalVideoFrames
          : 0,
      fps = 0;
    function render() {
      const now = performance.now(),
        video = src instanceof HTMLVideoElement ? src : null;
      const w = video ? video.videoWidth : src.width,
        h = video ? video.videoHeight : src.height;
      if (!output.current) return;
      if (
        video &&
        (!w ||
          !h ||
          video.readyState < 2 ||
          (video.srcObject as MediaStream | null)?.getVideoTracks()[0]?.muted)
      ) {
        pause(
          "화면 입력이 멈췄습니다. 게임 창을 복원하거나 공유를 다시 시작하세요.",
        );
        return;
      }
      if (!w || !h) return;
      const scale = Math.min(1, 1920 / w, 1200 / h),
        W = Math.round(w * scale),
        H = Math.round(h * scale);
      if (buffer.width !== W || buffer.height !== H) {
        buffer.width = W;
        buffer.height = H;
      }
      ctx.drawImage(src, 0, 0, W, H);
      const f = ctx.getImageData(0, 0, W, H),
        all = { x: 0, y: 0, w: W, h: H };
      if (video) {
        let visible = false;
        for (let i = 0; i < f.data.length; i += 4 * 173)
          if (f.data[i] + f.data[i + 1] + f.data[i + 2] > 45) {
            visible = true;
            break;
          }
        if (!visible) {
          pause(
            "검은 화면입니다. 게임 창을 복원하거나 창 모드로 다시 공유하세요.",
          );
          return;
        }
        pause("");
      }
      const result = analyze(
        f,
        cfg.map ? pixels(cfg.map, W, H) : track.crop(W, H),
        cfg.threshold,
      );

      const raw = detect(
        f,
        cfg.aim && pixels(cfg.aim, W, H),
        cfg.gauge && pixels(cfg.gauge, W, H),
      );
      if (
        video &&
        !cfg.map &&
        !override.targets &&
        ((raw.fan && raw.fan.w < 118) ||
          (track.lock && track.lock.layout.unit < 1.4))
      ) {
        const tiny = smallLayout(
          tinyGates(f, track.lock?.roi ?? all),
          W,
          H,
          track.lock,
        );
        if (
          tiny &&
          (!track.lock ||
            tiny.targets.length >= result.targets.length ||
            track.lock.layout.unit < 1.4)
        )
          Object.assign(result, tiny);
      }
      const sparse =
        !track.lock && !cfg.map && !override.targets && !fit(result.targets)
          ? sparseMap(f, result.red)
          : undefined;
      if (sparse)
        Object.assign(result, {
          roi: sparse.roi,
          targets: sparse.targets,
          player: undefined,
          cannon: undefined,
        });
      const targets = override.targets ?? result.targets,
        player = override.player ?? result.player;
      const reading: Reading = track.read(
        targets,
        result.roi,
        W,
        H,
        live,
        sparse?.layout,
        !!(sparse || cfg.map || override.targets),
      );
      const box =
        full || (!reading.pattern && !reading.unassigned && !debug && !cfg.map)
          ? all
          : result.roi || all;
      const sight = live ? smooth.read(raw) : raw;
      if (debug && mask) {
        for (let i = 0; i < result.mask.length; i++) {
          const v = result.mask[i];
          f.data.set(
            [v ? 255 : 8, v === 2 ? 213 : 14, v ? 66 : 23, 255],
            i * 4,
          );
        }
        ctx.putImageData(f, 0, 0);
      }
      const el = output.current;
      const factor = Math.min(6, Math.max(1, 1100 / box.w));
      el.width = box.w * factor;
      el.height = box.h * factor;
      const c = el.getContext("2d")!;
      c.drawImage(
        buffer,
        box.x,
        box.y,
        box.w,
        box.h,
        0,
        0,
        el.width,
        el.height,
      );
      if ((full && editing) || debug) {
        c.scale(factor, factor);
        c.lineWidth = 2 / factor;
        for (const b of [result.roi, sight.fan, sight.bar]) {
          if (b) {
            c.strokeStyle = "#66eadd";
            c.strokeRect(b.x - box.x, b.y - box.y, b.w, b.h);
          }
        }
      }
      if (video && performance.now() - last >= 1000) {
        const n = video.getVideoPlaybackQuality().totalVideoFrames;
        fps = Math.round(((n - count) * 1000) / (performance.now() - last));
        count = n;
        last = performance.now();
      }
      update({
        w,
        h,
        box,
        reading,
        roi: result.roi,
        targets,
        player,
        cannon: override.cannon ?? result.cannon,
        sight,
        candidates: result.candidates,
        fps,
        time: performance.now() - now,
      });
    }
    render();
    if (live) {
      const timer = setInterval(render, 1000 / cfg.hz);
      return () => clearInterval(timer);
    }
  }, [src, full, cfg, override, debug, mask, editing, idle]);
  function point(e: React.PointerEvent) {
    const b = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)),
      y: Math.min(1, Math.max(0, (e.clientY - b.top) / b.height)),
    };
  }
  function rect(e: React.PointerEvent) {
    const a = start.current!,
      b = point(e);
    return {
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      w: Math.abs(a.x - b.x),
      h: Math.abs(a.y - b.y),
    };
  }
  function finish(e: React.PointerEvent) {
    if (!data || !start.current) return;
    const b = rect(e);
    start.current = undefined;
    setDrag(undefined);
    if (tool in regions) {
      if (b.w < 0.01 || b.h < 0.005) {
        err("더 큰 영역을 드래그하세요.");
        return;
      }
      const key = regions[tool as keyof typeof regions];
      config({ [key]: b });
      if (key === "map") fix({});
      choose("선택");
      show(false);
      err("");
      return;
    }
    const a = point(e),
      p = {
        x: data.box.x + a.x * data.box.w,
        y: data.box.y + a.y * data.box.h,
      };
    const i = data.targets.findIndex(
      (m) => Math.hypot(p.x - m.x, p.y - m.y) < data.box.w * 0.033,
    );
    if (tool === "목표물") {
      fix({
        ...override,
        targets:
          i < 0
            ? [...data.targets, { ...p, size: 0, score: 0 }].slice(0, 10)
            : data.targets.filter((_, n) => n !== i),
      });
      select(-1);
    } else if (tool === "플레이어") fix({ ...override, player: p });
    else if (tool === "포탑") fix({ ...override, cannon: p });
    else select(i < 0 ? -1 : slot(data.targets[i]));
  }
  const box = data?.box,
    reading = paused ? undefined : data?.reading,
    pattern = reading?.pattern;
  const ids = reading?.ids ?? [];
  const layout = tracker.current.lock?.layout;
  function slot(p: Point) {
    return layout ? (identify(layout, [p])[0] ?? -1) : -1;
  }
  const focus = ids.includes(selected) ? selected : ids[0];
  const tick = pattern && focus != null ? ticks[pattern][focus] : null;
  const sight = paused ? undefined : data?.sight;
  const verdict =
    paused || ended
      ? "화면 공유 중단"
      : reading?.held
        ? unknown
        : compare(sight, tick, !!pattern && focus != null && !tick);
  const targets =
    reading?.unassigned ??
    (data?.targets ?? []).filter(
      (p) => debug || (!!pattern && ids.includes(slot(p))),
    );
  function pos(p: Point) {
    return box
      ? {
          left: percentExact((p.x - box.x) / box.w),
          top: percentExact((p.y - box.y) / box.h),
        }
      : {};
  }
  function percentExact(n: number) {
    return n * 100 + "%";
  }
  const controls = (
    <div className={idle ? "startActions" : "actions"}>
      <button
        className="primary"
        disabled={pending || !supported}
        onClick={live ? stop : share}
      >
        {live ? <Square /> : <MonitorUp />}
        {live
          ? "공유 종료"
          : pending
            ? "권한 확인 중"
            : ended
              ? "다시 연결"
              : "화면 공유"}
      </button>
      <button onClick={() => file.current?.click()}>
        <ImagePlus />
        이미지 열기
      </button>
      <input
        hidden
        ref={file}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = "";
        }}
      />
      <button onClick={clipboard}>
        <ClipboardPaste />
        붙여넣기 <kbd>Ctrl V</kbd>
      </button>

      {kind === "이미지" && (
        <button
          onClick={() => {
            stop();
            disconnected(false);
          }}
        >
          닫기
        </button>
      )}
    </div>
  );
  const score = targets
    .filter((p) => p.size)
    .reduce((sum, p, _, arr) => sum + p.score / arr.length, 0);
  return (
    <div
      className={
        (cfg.compact ? "compact " : "") + (cfg.light ? "light" : "dark")
      }
    >
      <header>
        <div className="wrap">
          <span className="brand">
            <Orbit size={30} strokeWidth={2.4} />
            Esfera Helper
          </span>
          <i />
          <small>프로텍트 에스페라 · 비공식</small>
          <span className="grow" />
          <span className="status" role="status">
            <b className={live ? "on" : ""} />
            {paused
              ? "일시 중단"
              : pending
                ? "연결 중"
                : live
                  ? "공유 중"
                  : idle
                    ? "공유 대기"
                    : "이미지"}
          </span>
          <i />
          <button
            title={cfg.light ? "다크 모드" : "라이트 모드"}
            onClick={() => config({ light: !cfg.light })}
          >
            {cfg.light ? <Moon /> : <Sun />}
          </button>
          <button
            aria-label="사용법"
            aria-expanded={help}
            onClick={() => open(!help)}
          >
            <BookOpen />
            <span>사용법</span>
          </button>
          <button
            title="컴팩트 모드"
            aria-pressed={cfg.compact}
            onClick={() => config({ compact: !cfg.compact })}
          >
            {cfg.compact ? <Maximize /> : <Minimize />}
          </button>
          <button
            aria-label="디버그"
            aria-pressed={debug}
            onClick={() => {
              dbg(!debug);
              choose("선택");
              edit(false);
            }}
            title="디버그"
          >
            <Bug />
          </button>
        </div>
      </header>
      <main className="wrap">
        {help && (
          <section className="help">
            <button onClick={() => open(false)}>닫기</button>
            <strong>프로텍트 에스페라 사용법</strong>
            <ol>
              <li>
                입장 직후 미니맵을 펼치고 메이플스토리 창을 공유하세요. 열 개의
                문이 보이면 배치 찾기가 가장 쉽습니다.
              </li>
              <li>
                왼쪽 몬스터를 처치해 에르다를 모으고 포탑 앞에서 NPC/채집 키를
                누르세요.
              </li>
              <li>
                일반탄을 선택하고 부채꼴 위부터 큰 구간과 작은 눈금을 세세요.
                소수점은 눈금 사이입니다. 한 발씩 쏘고 남은 문을 확인하세요.
              </li>
              <li>
                문이 가려지면 Shift + 방향키로 시점을 바꾸세요. 배치를 놓치면
                미니맵을 다시 펼치거나 디버그에서 영역을 지정하세요.
              </li>
            </ol>
            <a
              href="https://maplestory.nexon.com/Guide/N23GameInformation/Articles/465"
              target="_blank"
              rel="noreferrer"
            >
              게임 가이드 ↗
            </a>{" "}
            ·{" "}
            <a
              href="https://matsu1207.tistory.com/631"
              target="_blank"
              rel="noreferrer"
            >
              배치별 공략 ↗
            </a>{" "}
            ·{" "}
            <a
              target="_blank"
              rel="noreferrer"
              href="https://maplestory.nexon.com/Common/Footer/OperationPolicy"
            >
              운영정책 ↗
            </a>
            <p>
              실시간 보조 도구의 허용 여부는 확인되지 않았습니다. 실제 사용 전
              넥슨에 문의하세요.
            </p>
            <p>
              공유 화면과 이미지는 브라우저에서만 분석합니다. 앱은 화면을
              녹화하거나 전송하지 않으며 설정만 기기에 저장합니다. GitHub
              Pages는 보안상 방문 IP를 기록합니다. 넥슨과 무관한 비공식
              도구입니다.
            </p>
          </section>
        )}
        {!idle && controls}
        {!supported && (
          <div className="notice" role="status">
            {window.isSecureContext
              ? "이 브라우저에서는 화면 공유를 지원하지 않습니다."
              : "화면 공유에는 HTTPS 연결이 필요합니다."}{" "}
            이미지를 열거나 아래 A/B형 눈금표를 이용하세요.
          </div>
        )}
        {paused && (
          <div className="notice" role="status">
            {paused}
            <button
              onClick={() => {
                stop();
                void share();
              }}
            >
              다시 연결
            </button>
          </div>
        )}
        {error && (
          <div role="alert" onClick={() => err("")}>
            <TriangleAlert />
            {error}
          </div>
        )}
        <div className={"grid " + (idle ? "waiting" : "")}>
          <section className={"viewer" + (paused ? " paused" : "")}>
            <div className="row title">
              <Map />
              {idle ? "게임 화면" : "차원 문 지도"}{" "}
              {pattern && <span className="type">{pattern}형 추정</span>}
              <span className="grow" />
              {!idle && (
                <div className="tabs">
                  {["미니맵", "전체 화면"].map((t, i) => (
                    <button
                      key={t}
                      className={full === !!i ? "chosen" : ""}
                      onClick={() => {
                        show(!!i);
                        choose("선택");
                        magnify(1);
                      }}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              {idle && <small>입력 대기</small>}
            </div>
            {idle ? (
              <div className="start">
                <div className="scanArt">
                  <MonitorUp strokeWidth={1.5} />
                </div>
                <h2>
                  {ended ? "화면 공유 중단" : "메이플스토리 창을 공유하세요"}
                </h2>
                <p>미니맵과 포탑이 보이면 배치와 조준 눈금을 읽습니다.</p>
                {controls}
              </div>
            ) : (
              <div className="viewport">
                <div
                  className="scene"
                  style={{
                    width: zoom * 100 + "%",
                    cursor: tool === "선택" ? "pointer" : "crosshair",
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    start.current = point(e);
                  }}
                  onPointerMove={(e) => {
                    if (start.current && tool in regions) setDrag(rect(e));
                  }}
                  onPointerUp={finish}
                  onPointerCancel={() => {
                    start.current = undefined;
                    setDrag(undefined);
                  }}
                >
                  <canvas ref={output} />

                  {targets.map((p, i) => (
                    <div
                      key={i}
                      style={pos(p)}
                      className={
                        "target " + (slot(p) === focus ? "active" : "")
                      }
                    >
                      <span>
                        {slot(p) >= 0 ? num(slot(p)) : "?"}
                        {debug ? " · " + (p.size ? p.score : "수동") : ""}
                      </span>
                    </div>
                  ))}
                  {data?.player && (
                    <div className="player" style={pos(data.player)} />
                  )}
                  {data?.cannon && (
                    <div className="cannon" style={pos(data.cannon)}>
                      <Crosshair />
                      포탑
                    </div>
                  )}
                  {drag && (
                    <div
                      className="drag"
                      style={{
                        left: percentExact(drag.x),
                        top: percentExact(drag.y),
                        width: percentExact(drag.w),
                        height: percentExact(drag.h),
                      }}
                    />
                  )}
                </div>
              </div>
            )}
            <div className="progress">
              <div className="row">
                남은 차원 문{" "}
                <strong className="count">
                  {pattern ? ids.length : (reading?.unassigned?.length ?? "—")}{" "}
                  <em>/ 10</em>
                </strong>
                <span className="grow" />
                <small>
                  {override.targets
                    ? "수동 고정"
                    : reading?.held
                      ? "확인 중"
                      : pattern
                        ? "미니맵 기준"
                        : idle
                          ? "배치 대기"
                          : reading?.lost
                            ? "문이 보이지 않습니다"
                            : "배치 미확인"}
                </small>
              </div>
              <div className="steps">
                {Array.from({ length: 10 }, (_, i) => (
                  <button
                    key={i}
                    title={"차원 문 " + num(i)}
                    className={i === focus ? "active" : ""}
                    disabled={!ids.includes(i)}
                    onClick={() => select(i === selected ? -1 : i)}
                  >
                    {pattern && !ids.includes(i) ? <Check /> : num(i)}
                  </button>
                ))}
              </div>
            </div>
          </section>
          <section className="coach">
            <div className="row title">
              <Crosshair />
              조준 상태
              <span className="grow" />
              {pattern && <span className="type">문 {num(focus)}</span>}
            </div>
            <div className="aimBody">
              <div
                className={
                  "verdict " +
                  (verdict === "조준 일치"
                    ? "yes"
                    : verdict.includes("불일치")
                      ? "no"
                      : "")
                }
                role="status"
              >
                <Target />
                {idle && !ended ? "조준 대기 중" : verdict}
              </div>
              <div className="reference">
                <Dial tick={tick} direction={sight?.direction} />
                <div>
                  <small>
                    <b className="swatch" />
                    참고 눈금
                  </small>
                  <strong>{tick || "—"}</strong>
                  <small>
                    <b className="swatch now" />
                    현재 조준
                  </small>
                  <b className="current">
                    {sight?.direction == null
                      ? "—"
                      : sight.direction.toFixed(1) + "°"}
                  </b>
                </div>
              </div>
              <div className="reading">
                <span>발사 모드</span>
                <b>{sight?.mode ?? "—"}</b>
              </div>
              <div className="reading">
                <span>에르다 잔량</span>
                <b>
                  {sight?.charge != null ? "약 " + sight.charge + "%" : "—"}
                </b>
              </div>
              <div className="bar">
                <div style={{ width: (sight?.charge ?? 0) + "%" }} />
              </div>
              <p className="hint">
                {paused || ended
                  ? "공유를 재개하면 다시 확인합니다."
                  : idle
                    ? "공유를 시작하거나 스크린샷을 열어 주세요."
                    : !pattern
                      ? reading?.unassigned
                        ? "문 위치는 보이지만 배치를 구분할 수 없어 눈금을 표시하지 않습니다."
                        : "미니맵을 펼치고 위·아래와 오른쪽 테두리가 보이도록 해 주세요."
                      : !tick
                        ? "참고 눈금이 다른 위치입니다. 에르다 3칸 이상이면 S 직선 조준선을 문 중앙에 맞추세요."
                        : verdict === "발사 모드 불일치"
                          ? "A 키로 일반 포탄을 선택하세요."
                          : verdict === unknown
                            ? "포탑에 탑승하고 부채꼴 눈금 전체가 보이는지 확인하세요."
                            : "일반 포탄 기준입니다. 눈금이 일치해도 파워와 문 크기에 따라 빗나갈 수 있습니다."}
              </p>
            </div>
          </section>
        </div>
        <div className="privacy">
          <ShieldCheck />
          화면은 브라우저 안에서만 분석하며 외부로 전송하지 않습니다.
        </div>
        <details className="lookup" open={!supported || undefined}>
          <summary>
            <BookOpen />
            A/B형 공략 눈금표
          </summary>
          <p>
            첫 배치 기준입니다. 위에서부터 큰 구간과 작은 눈금을 세세요. 파워는
            최대 근처를 권장합니다. 빈칸은 공략 간 이견이 있는 위치입니다.
          </p>
          {(["A", "B"] as const).map((type) => (
            <div className="chart" key={type}>
              <b>{type}형</b>
              {ticks[type].map((value, i) => (
                <div key={i}>
                  <small>{num(i)}</small>
                  {value ?? "—"}
                </div>
              ))}
            </div>
          ))}
          <p>일반탄 A · 1칸　슈퍼탄 S · 3칸　↑↓ 조준　Space 발사</p>
        </details>
        <footer>
          <Info />
          넥슨과 무관한 비공식 도구입니다. 실시간 보조의 허용 여부는 사용 전
          확인하세요.
        </footer>
        {debug && (
          <>
            {" "}
            <section className="options">
              <strong>분석 설정</strong>
              <label>
                색상 차이 {cfg.threshold}{" "}
                <input
                  type="range"
                  min="20"
                  max="110"
                  value={cfg.threshold}
                  onChange={(e) => config({ threshold: +e.target.value })}
                />
              </label>
              <label>
                초당 분석 횟수{" "}
                <select
                  value={cfg.hz}
                  onChange={(e) => config({ hz: +e.target.value })}
                >
                  {[1, 3, 5, 10].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <button
                onClick={() => {
                  setCfg(defaults);
                  reset();
                }}
              >
                초기화
              </button>
              <button
                onClick={() => {
                  dbg(false);
                  choose("선택");
                  edit(false);
                }}
              >
                닫기
              </button>
            </section>
            <div className="row legend">
              <button onClick={() => edit(!editing)}>
                <Scan />
                수동 보정
              </button>
              <button
                title="축소"
                onClick={() => magnify(Math.max(1, zoom - 0.5))}
              >
                <ZoomOut />
              </button>
              {zoom * 100}%
              <button
                title="확대"
                onClick={() => magnify(Math.min(3, zoom + 0.5))}
              >
                <ZoomIn />
              </button>
              <span className="grow" />
              <span>{cfg.map ? "직접 지정" : "자동 탐색"}</span> · 마커{" "}
              {Math.round(score)} · 조준 점수{" "}
              {Math.round((sight?.quality ?? 0) * 100)}
            </div>
            {editing && (
              <section className="options">
                {tools.map((t) => (
                  <button
                    key={t}
                    disabled={idle && t !== "선택"}
                    className={tool === t ? "chosen" : ""}
                    onClick={() => {
                      output.current?.scrollIntoView({ block: "center" });
                      choose(t);
                      show(t in regions);
                      magnify(1);
                    }}
                  >
                    {t}
                  </button>
                ))}
                <button
                  onClick={() => {
                    reset();
                    if (!idle)
                      config({
                        map: undefined,
                        aim: undefined,
                        gauge: undefined,
                      });
                  }}
                >
                  <RotateCcw />
                  보정 초기화
                </button>
                <small>
                  {hints[tool]}{" "}
                  {idle
                    ? "영역 지정은 이미지를 열거나 화면을 공유하면 활성화됩니다."
                    : ""}
                </small>
              </section>
            )}
            <section className="bottom">
              <div className="row">
                <span className="tag">
                  <Layers />
                  {kind}
                </span>
                <i />
                <Monitor />
                {data?.w} × {data?.h}
                <i />
                <Radio />
                {live ? data?.fps : "—"} FPS
                <i />
                <Timer />
                {data?.time.toFixed(1)} ms
                <span className="grow" />
              </div>
              {debug && (
                <div className="options">
                  <button
                    className={mask ? "chosen" : ""}
                    onClick={() => maskOn(!mask)}
                  >
                    색상 마스크
                  </button>
                  빨간 후보 {data?.candidates}개　분석 영역{" "}
                  {box && [box.x, box.y, box.w, box.h].join(" / ")}
                  <small>
                    점수는 가로세로 비율, 주변 명암, 채움 비율의 합산값입니다.
                    정확도나 명중 확률을 의미하지 않습니다. 좌표는 축소 분석
                    프레임 기준입니다.
                  </small>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
