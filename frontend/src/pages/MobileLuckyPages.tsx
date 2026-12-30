import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError, charactersApi, luckyApi } from "../api";
import { ClassEmblem } from "../components/ClassEmblem";
import { LuckyShareModal } from "../components/LuckyShareModal";
import { MobileShell } from "../components/Shell";
import { EmptyState, LoadingBlock } from "../components/ui";
import { drawLuckyResult, type LuckyDrawResult } from "../luckyDraw";
import type { Character, LuckyQuota } from "../types";
import { assetUrl } from "../utils";

const SELECTED_KEY = "cb_lucky_character";
const RESULT_KEY = "cb_lucky_result";

interface StoredResult {
  character: Character;
  result: LuckyDrawResult;
}

function readStoredCharacter(): Character | null {
  try {
    const raw = sessionStorage.getItem(SELECTED_KEY);
    return raw ? (JSON.parse(raw) as Character) : null;
  } catch {
    return null;
  }
}

function readStoredResult(): StoredResult | null {
  try {
    const raw = sessionStorage.getItem(RESULT_KEY);
    return raw ? (JSON.parse(raw) as StoredResult) : null;
  } catch {
    return null;
  }
}

function CharacterChip({ character }: { character: Character }) {
  return (
    <div className="m-lucky-char-chip">
      <ClassEmblem className={character.class_name} small />
      <div className="m-lucky-char-chip-meta">
        <strong>{character.name}</strong>
        <span>
          {character.class_name} · {character.server}
        </span>
      </div>
    </div>
  );
}

export function MobileLuckyPage() {
  const navigate = useNavigate();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [quota, setQuota] = useState<LuckyQuota | null>(null);
  const [quotaError, setQuotaError] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let active = true;
    luckyApi
      .getQuota()
      .then((data) => {
        if (!active) return;
        setQuota(data);
        setQuotaError("");
      })
      .catch((err) => {
        if (active) setQuotaError(err instanceof ApiError ? err.message : "抽签次数加载失败");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    charactersApi
      .list()
      .then((data) => {
        if (!active) return;
        setCharacters(data);
        const preferred = data.find((item) => item.is_default === 1) ?? data[0];
        if (preferred) setSelectedId(preferred.id);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "角色加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = characters.find((item) => item.id === selectedId) ?? null;
  const canDraw = !!selected && !!quota && quota.remaining_chances > 0 && !drawing;

  const startDraw = async () => {
    if (!selected || drawing) return;
    setDrawing(true);
    setActionError("");
    try {
      const updated = await luckyApi.draw();
      setQuota(updated);
      setQuotaError("");
      sessionStorage.setItem(SELECTED_KEY, JSON.stringify(selected));
      sessionStorage.removeItem(RESULT_KEY);
      navigate("/m/lucky/drawing", { state: { character: selected } });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "抽签失败，请稍后重试");
      try {
        setQuota(await luckyApi.getQuota());
      } catch {
        // 忽略刷新失败，保留当前次数展示
      }
    } finally {
      setDrawing(false);
    }
  };

  return (
    <MobileShell title="抽一签" backTo="/m" showNav={false}>
      <section className="m-lucky-hero">
        <div className="m-lucky-hero-glow" />
        <img
          className="m-lucky-hero-panda"
          src={assetUrl("lucky/panda-incense.jpg")}
          alt="熊猫烧香"
        />
        <div className="m-lucky-hero-text">
          <span className="m-lucky-hero-tag">2027 · 游戏运抽签</span>
          <h1>抽一签，看看 2027 年的游戏运</h1>
          <p>选一个角色上香祈福，揭晓一件属于你的时光服本命装备，再领一段橙装寄语。</p>
        </div>
      </section>

      <section className="m-lucky-quota">
        <div className="m-lucky-quota-top">
          <div className="m-lucky-quota-main">
            <span className="m-lucky-quota-label">今日剩余抽签机会</span>
            <strong className="m-lucky-quota-num">
              {quota ? quota.remaining_chances : "--"}
              <em>次</em>
            </strong>
          </div>
          <div className="m-lucky-quota-detail">
            <span>每日赠送 {quota?.base_chances ?? 3} 次</span>
            <span>今日记账奖励 +{quota?.bonus_chances ?? 0} 次</span>
            <span>今日已抽 {quota?.used_chances ?? 0} 次</span>
          </div>
        </div>
        {quotaError && <div className="m-lucky-quota-error">{quotaError}</div>}
        {quota && quota.remaining_chances <= 0 && (
          <div className="m-lucky-quota-empty">
            <span>今日次数已用完，每记一笔账可 +1 次机会</span>
            <button type="button" onClick={() => navigate("/m/new")}>
              去记一笔
            </button>
          </div>
        )}
      </section>

      <section className="m-lucky-section">
        <div className="m-lucky-section-head">
          <h2>选择角色</h2>
          <span>{characters.length > 0 ? `共 ${characters.length} 个角色` : ""}</span>
        </div>

        {error && <div className="form-error">{error}</div>}

        {loading ? (
          <div className="panel m-lucky-panel">
            <LoadingBlock text="正在读取角色列表…" />
          </div>
        ) : characters.length === 0 ? (
          <div className="panel m-lucky-panel">
            <EmptyState
              title="还没有角色"
              description="先创建一个角色，才能为 TA 抽 2027 年的游戏运。"
              action={
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate("/m/characters")}
                >
                  去创建角色
                </button>
              }
            />
          </div>
        ) : (
          <div className="m-lucky-char-list">
            {characters.map((character) => {
              const active = character.id === selectedId;
              return (
                <button
                  key={character.id}
                  type="button"
                  className={`m-lucky-char-card ${active ? "active" : ""}`}
                  onClick={() => setSelectedId(character.id)}
                >
                  <ClassEmblem className={character.class_name} />
                  <div className="m-lucky-char-meta">
                    <div className="m-lucky-char-name">
                      <strong>{character.name}</strong>
                      {character.is_default === 1 && <span className="m-lucky-default">默认</span>}
                    </div>
                    <span>
                      {character.class_name} · {character.server}
                    </span>
                  </div>
                  <span className="m-lucky-char-radio">{active ? "✓" : ""}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="m-lucky-actions">
        {actionError && <div className="form-error">{actionError}</div>}
        <button
          type="button"
          className="m-lucky-draw-btn"
          disabled={!canDraw}
          onClick={startDraw}
        >
          {drawing
            ? "抽签中…"
            : quota
              ? `抽一签（可抽 ${quota.remaining_chances} 次）`
              : "抽一签"}
        </button>
      </div>
    </MobileShell>
  );
}

const LOADING_STEPS = [
  { until: 0.2, text: "点燃三炷香，青烟袅袅升起…" },
  { until: 0.42, text: "熊猫正在烧香，替你向 2027 年讨个彩头…" },
  { until: 0.64, text: "香灰落定，时光服的掉落表正在翻页…" },
  { until: 0.84, text: "欧气汇聚中，本命装备即将显形…" },
  { until: 1.01, text: "签文已成，正在揭晓…" },
];

export function MobileLuckyDrawingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const stateCharacter = (location.state as { character?: Character } | null)?.character ?? null;
  const [character] = useState<Character | null>(() => stateCharacter ?? readStoredCharacter());
  const [progress, setProgress] = useState(0);
  const finishedRef = useRef(false);
  const startRef = useRef<number>(0);

  useEffect(() => {
    if (!character) {
      navigate("/m/lucky", { replace: true });
      return;
    }
    startRef.current = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      if (finishedRef.current) return;
      const ratio = Math.min(1, (now - startRef.current) / 5000);
      setProgress(ratio);
      if (ratio >= 1) {
        finishedRef.current = true;
        const result = drawLuckyResult(character.class_name);
        const payload: StoredResult = { character, result };
        sessionStorage.setItem(RESULT_KEY, JSON.stringify(payload));
        navigate("/m/lucky/result", { replace: true, state: payload });
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [character, navigate]);

  if (!character) return null;

  const percent = Math.min(100, Math.round(progress * 100));
  const step = LOADING_STEPS.find((item) => progress < item.until) ?? LOADING_STEPS[LOADING_STEPS.length - 1];

  return (
    <MobileShell title="上香祈福中" backTo="/m/lucky" showNav={false}>
      <div className="m-lucky-loading">
        <div className="m-lucky-loading-stage">
          <div className="m-lucky-loading-ring" />
          <img
            className="m-lucky-loading-panda"
            src={assetUrl("lucky/panda-incense.jpg")}
            alt="熊猫烧香"
          />
        </div>
        <div className="m-lucky-loading-title">熊猫烧香 · 欧气加载中</div>
        <div className="m-lucky-loading-step">{step.text}</div>

        <CharacterChip character={character} />

        <div className="m-lucky-progress">
          <div className="m-lucky-progress-track">
            <div className="m-lucky-progress-bar" style={{ width: `${percent}%` }} />
          </div>
          <div className="m-lucky-progress-meta">
            <span>上香进度</span>
            <strong>{percent}%</strong>
          </div>
        </div>

        <p className="m-lucky-tip">香烧满 5 秒，签文自动揭晓</p>
      </div>
    </MobileShell>
  );
}

export function MobileLuckyResultPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const stateResult = (location.state as StoredResult | null) ?? null;
  const data = stateResult ?? readStoredResult();
  const [result] = useState<StoredResult | null>(data);
  const [quota, setQuota] = useState<LuckyQuota | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    luckyApi
      .getQuota()
      .then((data) => {
        if (active) setQuota(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!result) {
    return <Navigate to="/m/lucky" replace />;
  }

  const noChance = !!quota && quota.remaining_chances <= 0;

  const { character, result: draw } = result;
  const legendary = draw.gear.quality === "传说";

  return (
    <MobileShell title="2027 游戏运签" backTo="/m/lucky" showNav={false}>
      <div className="m-lucky-result-head">
        <span className="m-lucky-sign">{draw.sign}</span>
        <h1>2027 年游戏运签</h1>
        <p>熊猫已替你烧完三炷香，签文如下</p>
        <CharacterChip character={character} />
      </div>

      <section className={`m-lucky-gear-card ${legendary ? "legendary" : "epic"}`}>
        <div className="m-lucky-gear-label">
          <span>本命装备</span>
          <em>{draw.gear.quality}</em>
        </div>
        <div className="m-lucky-gear-main">
          <div className="m-lucky-gear-icon">
            <img
              src={assetUrl(`lucky/icons/${draw.gear.icon}.jpg`)}
              alt={draw.gear.name}
              draggable={false}
            />
          </div>
          <div className="m-lucky-gear-info">
            <h2>{draw.gear.name}</h2>
            <div className="m-lucky-gear-tags">
              <span>{draw.gear.slot}</span>
              <span>{draw.gear.raid}</span>
            </div>
          </div>
        </div>
        <p className="m-lucky-gear-blurb">{draw.gear.blurb}</p>
      </section>

      <section className="m-lucky-fortune-card">
        <div className="m-lucky-fortune-head">
          <span className="m-lucky-fortune-badge">橙装寄语</span>
          <strong>「{draw.fortune.relic}」</strong>
        </div>
        <p>“{draw.fortune.text}”</p>
      </section>

      <div className="m-lucky-actions">
        <button
          type="button"
          className="m-lucky-share-btn"
          onClick={() => setShareOpen(true)}
        >
          分享抽奖结果给微信好友
        </button>
        <button
          type="button"
          className="m-lucky-draw-btn"
          disabled={!quota || noChance}
          onClick={() => navigate("/m/lucky", { replace: true })}
        >
          {quota ? `再抽一签（可抽 ${quota.remaining_chances} 次）` : "再抽一签"}
        </button>
        {noChance && (
          <div className="m-lucky-result-empty">
            <span>今日次数已用完，每记一笔账可 +1 次机会</span>
            <button type="button" onClick={() => navigate("/m/new")}>
              去记一笔
            </button>
          </div>
        )}
        <button
          type="button"
          className="m-lucky-back-btn"
          onClick={() => navigate("/m", { replace: true })}
        >
          返回账本
        </button>
      </div>

      <LuckyShareModal
        open={shareOpen}
        character={character}
        result={draw}
        onClose={() => setShareOpen(false)}
      />
    </MobileShell>
  );
}
