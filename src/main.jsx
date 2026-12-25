import { useEffect, useId, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Aperture,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Gift,
  Hand,
  ImagePlus,
  Images,
  Mouse,
  Music2,
  Pause,
  Play,
  Settings2,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  TreePine,
  Upload,
  X,
} from "lucide-react";
import { defaultPhotos, localRead, localWrite, photoStorage } from "./data";
import { defaultTrack, useSound } from "./sound";
import { HandController } from "./hand";
import { Intro } from "./intro";
import "./styles.css";

const lite = new URLSearchParams(location.search).has("lite");
const initialSettings = {
  particles: lite ? 1500 : 6000,
  boxes: lite ? 80 : 220,
  bells: lite ? 80 : 220,
  primary: "#ffd98a",
  accent: "#ff5964",
  box1: "#a02a41",
  box2: "#2d7561",
  bellColor: "#f2c14e",
};
const emptyHand = { x: 0.5, y: 0.5, present: false, gesture: "idle" };
const storageKeys = { removed: "ct_removed_defaults" };
let sceneModule;
const loadScene = () => (sceneModule ??= import("./scene"));

function FileButton({ accept, multiple, onFiles, children, className = "" }) {
  const input = useRef(null);
  return (
    <>
      <button
        type="button"
        className={"secondary " + className}
        onClick={() => input.current?.click()}
      >
        {children}
      </button>
      <input
        tabIndex={-1}
        hidden
        type="file"
        ref={input}
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = "";
        }}
      />
    </>
  );
}

function Color({ label, value, onChange }) {
  return (
    <label className="color-control">
      <span>{label}</span>
      <input
        type="color"
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Range({ label, value, min, max, step, onChange }) {
  const id = useId();
  return (
    <div className="range-control">
      <span>
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{value.toLocaleString("zh-CN")}</output>
      </span>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function Settings({ settings, setSettings, mode, setMode, sound }) {
  const set = (key, value) =>
    setSettings((previous) => ({ ...previous, [key]: value }));
  return (
    <>
      <section className="panel-section">
        <h3>圣诞音乐</h3>
        <div className="track">
          <button
            type="button"
            className="track-play"
            data-sound-toggle
            aria-label={sound.playing ? "暂停音乐" : "播放音乐"}
            onClick={sound.toggle}
          >
            {sound.playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
          <div className="track-meta">
            <span>
              当前曲目 · {sound.index + 1} / {sound.count}
            </span>
            <strong title={sound.title}>{sound.title}</strong>
          </div>
          <button
            type="button"
            className="track-step"
            data-sound-toggle
            aria-label="上一首"
            title="上一首"
            onClick={sound.previous}
          >
            <SkipBack size={15} />
          </button>
          <button
            type="button"
            className="track-step"
            data-sound-toggle
            aria-label="下一首"
            title="下一首"
            onClick={sound.next}
          >
            <SkipForward size={15} />
          </button>
        </div>
        {sound.failed && (
          <p className="notice" role="status">
            曲目无法播放，请试试其他音频文件。
          </p>
        )}
        <FileButton
          accept="audio/*"
          onFiles={(files) => sound.upload(files[0])}
        >
          <Upload size={15} /> 上传本地音乐
        </FileButton>
      </section>
      <section className="panel-section">
        <h3>展示模式</h3>
        <div className="segmented" aria-label="展示模式">
          <button
            onClick={() => setMode("tree")}
            aria-pressed={mode === "tree"}
          >
            <TreePine size={15} /> 圣诞树
          </button>
          <button
            onClick={() => setMode("float")}
            aria-pressed={mode === "float"}
          >
            <Sparkles size={15} /> 星光漂浮
          </button>
        </div>
      </section>
      <section className="panel-section">
        <h3>星光粒子</h3>
        <Range
          label="粒子数量"
          min={1000}
          max={10000}
          step={500}
          value={settings.particles}
          onChange={(value) => set("particles", value)}
        />
        <div className="colors">
          <Color
            label="主色"
            value={settings.primary}
            onChange={(value) => set("primary", value)}
          />
          <Color
            label="点缀色"
            value={settings.accent}
            onChange={(value) => set("accent", value)}
          />
        </div>
      </section>
      <section className="panel-section">
        <h3>礼物盒与彩球</h3>
        <Range
          label="礼物盒数量"
          min={0}
          max={600}
          step={1}
          value={settings.boxes}
          onChange={(value) => set("boxes", value)}
        />
        <Range
          label="彩球数量"
          min={0}
          max={600}
          step={1}
          value={settings.bells}
          onChange={(value) => set("bells", value)}
        />
        <div className="colors">
          <Color
            label="礼盒主色"
            value={settings.box1}
            onChange={(value) => set("box1", value)}
          />
          <Color
            label="礼盒点缀"
            value={settings.box2}
            onChange={(value) => set("box2", value)}
          />
          <Color
            label="彩球主色"
            value={settings.bellColor}
            onChange={(value) => set("bellColor", value)}
          />
        </div>
      </section>
    </>
  );
}

const titles = { settings: "圣诞布置", gallery: "回忆相册", help: "操作指南" };
function Panel({ kind, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);
  return (
    <dialog
      className="panel"
      ref={ref}
      aria-labelledby="panel-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
    >
      <div className="panel-inner">
        <header className="panel-heading">
          <h2 id="panel-title">{titles[kind]}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="关闭面板"
            onClick={close}
          >
            <X size={19} />
          </button>
        </header>
        <div className="panel-content">{children}</div>
      </div>
    </dialog>
  );
}

function Gallery({
  items,
  remove,
  updateCaption,
  autoMode,
  gallerySession,
  toggleAuto,
  notice,
}) {
  return (
    <div className="gallery-panel">
      <button
        type="button"
        className="primary gallery-auto"
        onClick={toggleAuto}
      >
        {autoMode ? <Pause size={16} /> : <Play size={16} />}
        {autoMode
          ? "暂停自动播放"
          : gallerySession
            ? "继续自动播放"
            : "自动播放全部照片"}
      </button>
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <div className="gallery-grid">
        {items.map((item) => (
          <figure className="gallery-tile" key={item.id}>
            <div className="gallery-image">
              <img
                src={item.url}
                alt={item.caption || item.name}
                loading="lazy"
              />
              <button
                type="button"
                className="remove-photo"
                aria-label={"删除 " + item.name}
                onClick={() => remove(item)}
              >
                <Trash2 size={15} />
              </button>
            </div>
            <textarea
              className="caption-field"
              rows={2}
              maxLength={100}
              defaultValue={item.caption || ""}
              readOnly={item.bundled && !import.meta.env.DEV}
              placeholder="为这张照片添加文字…"
              aria-label={item.name + "的说明文字"}
              title={
                item.bundled && !import.meta.env.DEV
                  ? "部署后的内置照片说明为只读"
                  : undefined
              }
              onChange={(event) => updateCaption(item, event.target.value)}
            />
          </figure>
        ))}
      </div>
      {!items.length && <p className="gallery-empty">相册里还没有照片。</p>}
    </div>
  );
}

function Help() {
  return (
    <div className="help-list">
      <p>
        <Mouse size={19} />
        <span>
          <strong>旋转和缩放</strong>拖动画面旋转，滚轮或双指缩放。
        </span>
      </p>
      <p>
        <Sparkles size={19} />
        <span>
          <strong>星光绽放</strong>按住画面让星光散开，松手后回到树上。
        </span>
      </p>
      <p>
        <Images size={19} />
        <span>
          <strong>查看照片</strong>
          悬停或轻点相框可翻转拉近。用拇指和食指捏合可抓住照片，分开手指可放回。
        </span>
      </p>
      <p>
        <Hand size={19} />
        <span>
          <strong>手势控制</strong>
          开启摄像头后，用食指移动光标，张开手掌或捏合绽放星光。
        </span>
      </p>
    </div>
  );
}

function App() {
  const [intro, setIntro] = useState(true);
  const [revealing, setRevealing] = useState(false);
  const [uiReady, setUiReady] = useState(false);
  const [cinemaDone, setCinemaDone] = useState(false);
  const [panel, setPanel] = useState(null);
  const [mode, setMode] = useState("tree");
  const [settings, setSettings] = useState(initialSettings);
  const [tracking, setTracking] = useState(false);
  const [cameraStatus, setCameraStatus] = useState("off");
  const [status, setStatus] = useState("idle");
  const [burstMode, setBurstMode] = useState(false);
  const [error, setError] = useState(false);
  const [defaults, setDefaults] = useState(defaultPhotos);
  const [removed, setRemoved] = useState(() =>
    localRead(storageKeys.removed, []),
  );
  const [uploads, setUploads] = useState([]);
  const [notice, setNotice] = useState("");
  const [autoMode, setAutoMode] = useState(false);
  const [gallerySession, setGallerySession] = useState(false);
  const [giftLetter, setGiftLetter] = useState(false);
  const [giftNote, setGiftNote] = useState(false);
  const view = useRef(null),
    world = useRef(null),
    revealRequested = useRef(false),
    skipRevealRequested = useRef(false),
    hand = useRef(emptyHand),
    audio = useRef(0),
    photoUrls = useRef(new Set()),
    captionWrites = useRef(new Map()),
    captionTimers = useRef(new Map());
  const sound = useSound(audio);
  const photos = [
    ...defaults.filter((item) => !removed.includes(item.id)),
    ...uploads,
  ];
  const sceneSettings = useRef(null);
  sceneSettings.current = { settings, photos, mode };

  useEffect(() => {
    fetch(import.meta.env.BASE_URL + "image/captions.json?t=" + Date.now(), {
      cache: "no-store",
    })
      .then((response) => (response.ok ? response.json() : {}))
      .then((captions) => {
        setDefaults((current) =>
          current.map((photo) => ({
            ...photo,
            caption: captions[photo.name] || "",
          })),
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const flushCaptions = () => {
      for (const [name, caption] of captionWrites.current) {
        navigator.sendBeacon(
          "/__album-caption",
          new Blob([JSON.stringify({ name, caption })], {
            type: "application/json",
          }),
        );
      }
    };
    window.addEventListener("pagehide", flushCaptions);
    return () => window.removeEventListener("pagehide", flushCaptions);
  }, []);

  useEffect(() => {
    let cancelled = false;
    photoStorage("getAll")
      .then((items) => {
        if (cancelled) return;
        setUploads(
          items.map((item) => {
            const url = URL.createObjectURL(item.blob);
            photoUrls.current.add(url);
            return { ...item, url };
          }),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      for (const url of photoUrls.current) URL.revokeObjectURL(url);
      photoUrls.current.clear();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadScene()
      .then(({ createWorld }) => {
        if (cancelled) return;
        const latest = sceneSettings.current;
        world.current = createWorld(view.current, {
          lite,
          config: latest.settings,
          hand,
          audio,
          onStatus: setStatus,
          onRevealSettled: () => setUiReady(true),
          onRevealComplete: () => setCinemaDone(true),
          onGalleryAutoEnd: () => {
            setAutoMode(false);
            setGallerySession(false);
            setGiftLetter(true);
          },
          onGiftClick: () => setGiftNote(true),
        });
        world.current.photos(latest.photos);
        world.current.setMode(latest.mode);
        world.current.setBurst(burstMode);
        if (revealRequested.current) {
          world.current.startReveal();
          if (skipRevealRequested.current) world.current.skipReveal();
        }
      })
      .catch((error) => {
        if (cancelled) return;
        console.error(error);
        setError(true);
      });
    return () => {
      cancelled = true;
      world.current?.dispose();
      world.current = null;
    };
  }, []);
  useEffect(() => {
    world.current?.config(settings);
  }, [settings]);
  useEffect(() => {
    world.current?.setMode(mode);
  }, [mode]);
  useEffect(() => {
    world.current?.setBurst(burstMode);
  }, [burstMode]);
  useEffect(() => {
    world.current?.photos(photos);
  }, [defaults, removed, uploads]);
  useEffect(() => {
    world.current?.setGalleryAuto(autoMode);
  }, [autoMode]);

  async function uploadPhotos(files) {
    const valid = files.filter(
      (file) =>
        ["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
        (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name)),
    );
    if (!valid.length) {
      if (files.length) setNotice("请选择 JPG、PNG 或 WEBP 格式的照片。");
      return;
    }
    const results = await Promise.all(
      valid.map(async (file) => {
        const preview = URL.createObjectURL(file);
        try {
          const image = new Image();
          image.src = preview;
          await image.decode();
        } catch {
          URL.revokeObjectURL(preview);
          return null;
        }
        const record = {
          id:
            crypto.randomUUID?.() ??
            Date.now() + "-" + Math.random().toString(36).slice(2),
          name: file.name,
          caption: "",
          blob: file,
        };
        let persisted = true;
        try {
          await photoStorage("put", record);
        } catch {
          persisted = false;
        }
        photoUrls.current.add(preview);
        return { ...record, url: preview, persisted };
      }),
    );
    const pictures = results.filter(Boolean);
    setUploads((current) => [...current, ...pictures]);
    setNotice(
      pictures.length !== files.length
        ? "部分文件无法作为照片读取。"
        : pictures.some((item) => !item.persisted)
          ? "浏览器未能保存部分照片，刷新后可能丢失。"
          : "",
    );
  }
  async function deletePhoto(item) {
    if (item.default) {
      setRemoved((current) => {
        const next = [...current, item.id];
        localWrite(storageKeys.removed, next);
        return next;
      });
      return;
    }
    if (item.persisted !== false) {
      try {
        await photoStorage("delete", item.id);
      } catch {
        setNotice("照片未能删除，请重试。");
        return;
      }
    }
    setUploads((current) => current.filter((photo) => photo.id !== item.id));
    photoUrls.current.delete(item.url);
    URL.revokeObjectURL(item.url);
  }
  function updatePhotoCaption(item, caption) {
    if (item.bundled) {
      if (!import.meta.env.DEV) return;
      setDefaults((current) =>
        current.map((photo) =>
          photo.id === item.id ? { ...photo, caption } : photo,
        ),
      );
      captionWrites.current.set(item.name, caption);
      clearTimeout(captionTimers.current.get(item.name));
      captionTimers.current.set(
        item.name,
        setTimeout(async () => {
          const pendingCaption = captionWrites.current.get(item.name);
          try {
            const response = await fetch("/__album-caption", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: item.name,
                caption: pendingCaption,
              }),
              keepalive: true,
            });
            if (!response.ok) throw new Error(await response.text());
            if (captionWrites.current.get(item.name) === pendingCaption) {
              captionWrites.current.delete(item.name);
            }
          } catch {
            setNotice("照片说明未能写入 captions.json，请重试。");
          }
        }, 450),
      );
      return;
    }
    setUploads((current) =>
      current.map((photo) =>
        photo.id === item.id ? { ...photo, caption } : photo,
      ),
    );
    if (item.persisted !== false) {
      photoStorage("put", {
        id: item.id,
        name: item.name,
        blob: item.blob,
        caption,
      }).catch(() => {
        setNotice("照片说明未能保存，请重试。");
      });
    }
  }
  function toggleHand() {
    setCameraStatus(tracking ? "off" : "loading");
    setTracking(!tracking);
  }
  function toggleGalleryAuto() {
    const next = !autoMode;
    if (!gallerySession) setGallerySession(true);
    setAutoMode(next);
    if (next) setPanel(null);
  }
  function galleryPrevious() {
    setAutoMode(false);
    world.current?.galleryPrevious();
  }
  function galleryNext() {
    setAutoMode(false);
    world.current?.galleryNext();
  }
  function closeGallerySession() {
    setAutoMode(false);
    setGallerySession(false);
    world.current?.stopGallery();
  }
  function beginReveal(skip = false) {
    revealRequested.current = true;
    skipRevealRequested.current = skip;
    setRevealing(true);
    world.current?.startReveal();
    if (skip) {
      setUiReady(true);
      setCinemaDone(true);
      world.current?.skipReveal();
    }
  }
  function skipCinema() {
    skipRevealRequested.current = true;
    setUiReady(true);
    setCinemaDone(true);
    world.current?.skipReveal();
  }
  return (
    <div
      className="app"
      data-lite={lite}
      data-ui-ready={uiReady}
      onPointerDownCapture={(event) => {
        if (!event.target.closest("[data-sound-toggle]")) sound.unlock();
      }}
    >
      <audio
        ref={sound.element}
        src={defaultTrack}
        autoPlay
        playsInline
        crossOrigin="anonymous"
        preload="auto"
      />
      <div className="world" ref={view} />
      {revealing && (
        <>
          <div className="scene-shade" aria-hidden="true" />
          {!intro && !uiReady && !cinemaDone && (
            <button type="button" className="cinema-skip" onClick={skipCinema}>
              跳过镜头 <ChevronRight size={15} />
            </button>
          )}
          <header className="topbar">
            <div className="header-actions">
              <button
                type="button"
                className="status"
                data-active={burstMode || status !== "idle"}
                aria-live="polite"
                aria-pressed={burstMode}
                onClick={() => setBurstMode((current) => !current)}
                title={burstMode ? "点击返回圣诞树" : "点击保持星光绽放"}
              >
                <span className="status-dot" />
                <span>
                  {burstMode ? "绽放" : mode === "tree" ? "圣诞树" : "星光漂浮"}
                </span>
                {lite && <small>LITE</small>}
              </button>
              <div
                className="music-controls"
                role="group"
                aria-label="音乐播放控制"
              >
                <button
                  type="button"
                  className="icon-button music-toggle"
                  data-sound-toggle
                  aria-label="上一首"
                  title="上一首"
                  onClick={sound.previous}
                >
                  <SkipBack size={15} />
                </button>
                <button
                  type="button"
                  className="icon-button music-toggle"
                  data-sound-toggle
                  aria-label={sound.playing ? "暂停音乐" : "播放音乐"}
                  title={sound.title}
                  onClick={sound.toggle}
                  aria-pressed={sound.playing}
                >
                  {sound.playing ? <Pause size={16} /> : <Play size={16} />}
                </button>
                <button
                  type="button"
                  className="icon-button music-toggle"
                  data-sound-toggle
                  aria-label="下一首"
                  title="下一首"
                  onClick={sound.next}
                >
                  <SkipForward size={15} />
                </button>
              </div>
            </div>
          </header>
          <main className="hero">
            <div className="hero-copy">
              <h1 lang="zh-CN">
                圣诞快乐<em> 林海玲</em>
              </h1>
              <p className="hero-wish">愿我化作星光，陪伴在你身旁。</p>
            </div>
          </main>
          <nav className="dock" aria-label="场景工具">
            <button onClick={() => setPanel("settings")}>
              <Settings2 size={20} />
              <span>圣诞布置</span>
            </button>
            <button onClick={() => setPanel("gallery")}>
              <Images size={20} />
              <span>回忆相册</span>
            </button>
            <button
              onClick={toggleHand}
              aria-pressed={tracking}
              data-camera={cameraStatus}
            >
              <Hand size={20} />
              <span>手势控制</span>
            </button>
          </nav>
          {gallerySession && (
            <div className="gallery-controls" aria-label="相册播放控制">
              <button
                type="button"
                onClick={galleryPrevious}
                aria-label="上一张"
                title="上一张"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                className="gallery-play-toggle"
                onClick={toggleGalleryAuto}
                aria-label={autoMode ? "暂停自动播放" : "继续自动播放"}
                title={autoMode ? "暂停自动播放" : "继续自动播放"}
              >
                {autoMode ? <Pause size={18} /> : <Play size={18} />}
              </button>
              <button
                type="button"
                onClick={galleryNext}
                aria-label="下一张"
                title="下一张"
              >
                <ChevronRight size={20} />
              </button>
              <button
                type="button"
                onClick={closeGallerySession}
                aria-label="关闭相册播放"
                title="关闭相册播放"
              >
                <X size={17} />
              </button>
            </div>
          )}
          {giftLetter && (
            <section
              className="gift-finale"
              role="dialog"
              aria-modal="true"
              aria-label="圣诞礼物信"
            >
              <button
                className="gift-finale-backdrop"
                aria-label="关闭圣诞礼物信"
                onClick={() => setGiftLetter(false)}
              />
              <div className="gift-stage">
                <div className="gift-box" aria-hidden="true">
                  <div className="gift-lid">
                    <span />
                  </div>
                  <div className="gift-body">
                    <span />
                  </div>
                </div>
                <article className="gift-letter">
                  <button
                    type="button"
                    className="gift-letter-close"
                    aria-label="关闭"
                    onClick={() => setGiftLetter(false)}
                  >
                    <X size={18} />
                  </button>
                  <Gift size={25} aria-hidden="true" />
                  <p className="gift-letter-body">
                    亲爱的林海玲 谢谢你看到最后
                    其实从我当初第一次见到你我就觉得你很可爱了
                    第一次加你微信后跟你打招呼后你睡着了没回我我还以为你不想理我呢
                    搞得我特别伤心 想着我有那么差吗 连回都不想回我
                    到后来你约我出去玩 我真的特别开心
                    这是我第一次跟一个女生一起出去玩
                    一直担心我在路上能不能让气氛活跃点
                    不能让我们两都在那尴尬的坐着 在路上我们真的聊了很多
                    从小时候聊到现在
                    这是我第一次感觉有人特别能共情我跟我经历特别像
                    也是我第一次感觉跟女生聊天感觉很舒服 不尴尬
                    或许从这个时候我就有点喜欢上你了吧
                    在动物园里面也跟你逛的特别开心
                    就算回家了也还是在想着跟你在一起的点点滴滴
                    到后来我们又经历了很多 去密室逃脱 天天腻在一起
                    每天陪着你写作业 一起吃好吃的
                    每次你没回我消息的时候我都会想你是不是觉得我烦了 不想理我了
                    可是又忍不住给你发消息 看到你回消息了我又会特别开心
                    从这一刻我就知道我喜欢上你了 再到后来一起去Santa Monica
                    Beach 我发现我好像渐渐的离不开你了
                    在海滩上看着夕阳和你的背影我就想着我不想再以朋友或者暧昧的关系跟你相处了
                    所以就在晚上跟你表白了 虽然你给我拒绝了 真的很伤心
                    回家也哭了很久 后来就想着跟你好好告个别 给你买了束花
                    这也是我第一次给女生送花 想着跟你去round
                    1之后我们就不要再见了 所以在round 1
                    虽然跟你玩的很开心可是我看着你背影的时候却一直在想着晚上的时候要怎么告别
                    到后面你跟我说你决定了要告诉我一些事
                    其实那个时候我就有预感你要说跟我要在一起 可是我快要走了
                    我也不知道到底应不应该要跟你在一起
                    我又想跟你在一起可是又想着跟你在一起之后我就要走了
                    不能好好的照顾你 这样真的好吗 到后面我们真的在一起了
                    对我来说就跟梦一样 回家了还兴奋了很久 你知道吗林海玲
                    我真的特别特别爱你 在这之后我也差不多就离开了LA
                    从那之后我们每天都打电话 跟你打电话的时候即使我们什么都不做
                    每天就打打王者我也特别的开心 然后你就飞过来找我了
                    我真的特别开心 虽然那几天我们什么都没干 每天就吃了睡睡了吃
                    可是跟你在一起不管做什么我都愿意 到后来你回LA了 我想多见见你
                    这样你就不会每天跟我闹脾气了 然后就每个月都回去找你
                    跟你一起去了更多地方吃了更多东西 第一次收到你送我的花
                    第一次收到了你送给我的礼物 第一次带你去disney玩
                    第一次带你见了我爸妈 第一次带你跟我妹出去玩
                    第一次给你过了生日
                    这些点点滴滴真的让我觉得我是世界上最幸福的男人
                    再到后来我过生日回来找你 我带你见了我的朋友
                    我们一起去做了squishy 一起去了Little Tokyo 和The Broad
                    又一起给我过了生日 你知道吗宝宝我真的特别特别感谢你
                    如果没有你的话我想我的生活会特别的无聊吧
                    每天上班下班吃饭刷抖音洗澡睡觉
                    连我的生日我估计也不会回家就在Fremont这边自己一个人过了
                    你真的让我变得开朗了很多 给我的生活带来了很多乐趣和活力
                    我真的特别特别谢谢你宝宝 其实写这些的时候我也很不争气的哭了
                    我也不知道为什么 可能是太幸福了吧
                    希望以后我们能一直一直在一起 一起吃更多好吃的
                    一起去更多好玩的地方 一起留下更多美好的回忆
                    真的特别谢谢你出现在了我的生活也谢谢你读到最后 爱你宝宝
                  </p>
                  <div className="gift-letter-sign">Merry Christmas</div>
                </article>
              </div>
            </section>
          )}
          {giftNote && (
            <section
              className="gift-note-modal"
              role="dialog"
              aria-modal="true"
              aria-label="礼物盒里的信"
            >
              <button
                className="gift-note-backdrop"
                aria-label="关闭礼物盒里的信"
                onClick={() => setGiftNote(false)}
              />
              <article className="gift-note-card">
                <button
                  type="button"
                  className="gift-letter-close"
                  aria-label="关闭"
                  onClick={() => setGiftNote(false)}
                >
                  <X size={18} />
                </button>
                <Gift size={28} aria-hidden="true" />
                <p>
                  礼物不在这里面
                  <br />
                  你个小呆呆
                </p>
              </article>
            </section>
          )}
          <footer className="footer">
            <div className="quick-hints">
              <span>
                <Mouse size={15} />
                <span className="mouse-text">拖动旋转 · 滚轮缩放</span>
                <span className="touch-text">拖动旋转 · 双指缩放</span>
              </span>
              <i />
              <span>
                <Sparkles size={15} />
                按住绽放
              </span>
            </div>
            <button className="help-button" onClick={() => setPanel("help")}>
              <CircleHelp size={17} />
              <span>操作指南</span>
            </button>
          </footer>
          {tracking && (
            <HandController currentHand={hand} onStatus={setCameraStatus} />
          )}
          {error && (
            <div className="world-error" role="alert">
              <Aperture size={21} /> 当前设备无法打开 3D 场景。请检查浏览器的
              WebGL 支持。<a href="?lite">试用轻量模式</a>
            </div>
          )}
          {panel && (
            <Panel key={panel} kind={panel} close={() => setPanel(null)}>
              {panel === "settings" && (
                <Settings
                  settings={settings}
                  setSettings={setSettings}
                  mode={mode}
                  setMode={setMode}
                  sound={sound}
                />
              )}
              {panel === "gallery" && (
                <Gallery
                  items={photos}
                  remove={deletePhoto}
                  updateCaption={updatePhotoCaption}
                  autoMode={autoMode}
                  gallerySession={gallerySession}
                  toggleAuto={toggleGalleryAuto}
                  notice={notice}
                />
              )}
              {panel === "help" && <Help />}
            </Panel>
          )}
        </>
      )}
      {intro && (
        <Intro
          blocked={sound.blocked}
          onUnlock={sound.unlock}
          onReveal={beginReveal}
          onFinish={() => setIntro(false)}
        />
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
