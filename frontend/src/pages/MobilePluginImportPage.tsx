import { useRef, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, pluginImportApi } from "../api";
import { useToast } from "../auth";
import { MobileShell } from "../components/Shell";
import { Icon } from "../components/ui";
import {
  MATCH_BADGE_CLASSES,
  MATCH_LABELS,
  RECORD_STATUS_BADGE_CLASSES,
  RECORD_STATUS_LABELS,
} from "./PluginImportPage";
import type { PluginImportCommitResult, PluginImportPreview } from "../types";
import { assetUrl, formatDateTime, formatMoney, formatSignedMoney } from "../utils";

export function MobilePluginImportPage() {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [createMissing, setCreateMissing] = useState(true);
  const [preview, setPreview] = useState<PluginImportPreview | null>(null);
  const [result, setResult] = useState<PluginImportCommitResult | null>(null);
  const [error, setError] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [committing, setCommitting] = useState(false);

  const runPreview = async (raw: string, autoCreate: boolean) => {
    if (!raw.trim()) {
      setError("请先上传插件导出的加密文件（.cbx）");
      return;
    }
    setError("");
    setPreviewing(true);
    setResult(null);
    try {
      const data = await pluginImportApi.preview({
        payload: raw,
        create_missing_characters: autoCreate,
      });
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(err instanceof ApiError ? err.message : "解析失败，请稍后重试");
    } finally {
      setPreviewing(false);
    }
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError("插件导出文件不能超过 10 MB");
      return;
    }
    try {
      const content = await file.text();
      setText(content);
      setPreview(null);
      setResult(null);
      setError("");
      showToast(`已读取文件 ${file.name}`, "success");
    } catch {
      showToast("文件读取失败，请重试", "error");
    }
  };

  const handleCommit = async () => {
    if (!text.trim()) return;
    setError("");
    setCommitting(true);
    try {
      const data = await pluginImportApi.commit({
        payload: text,
        create_missing_characters: createMissing,
      });
      setResult(data);
      setPreview(null);
      showToast(`同步完成，新增 ${data.imported_count} 条流水`, "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "同步失败，请稍后重试");
    } finally {
      setCommitting(false);
    }
  };

  const toCreateCount = preview
    ? preview.characters.filter((item) => item.match_type === "to_create").length
    : 0;
  const canCommit = preview !== null && (preview.valid_count > 0 || toCreateCount > 0);

  return (
    <MobileShell title="插件同步" backTo="/m/me" showNav={false}>
      <div className="m-section-head">
        <div>
          <h2>时光服插件同步</h2>
          <span className="m-sub">上传游戏内导出的加密文件，更新在线数据</span>
        </div>
      </div>

      <div className="panel plugin-m-card">
        <div className="plugin-m-title">第一步 · 安装插件并导出加密文件</div>
        <p className="plugin-m-text">
          下载插件包并解压，将 ChronoBook 文件夹放入客户端 Interface/AddOns/
          目录。登录角色后在游戏内输入 /cb 打开窗口，插件会自动读取角色并记录金币流水。
          在「导出加密」页点击「导出当前角色」或「导出全部角色」，退出游戏或输入 /reload
          后，在电脑上运行插件包内 ChronoBookSync 目录的导出助手，会在桌面生成加密文件（.cbx）。
        </p>
        <a
          className="btn btn-ghost btn-block btn-sm"
          href={assetUrl("downloads/ChronoBook-Addon.zip")}
          download="ChronoBook-Addon.zip"
        >
          <Icon name="folder" size={14} />
          下载插件包
        </a>
      </div>

      <div className="panel plugin-m-card">
        <div className="plugin-m-title">第二步 · 上传加密导出文件</div>
        <textarea
          className="input textarea plugin-m-json-input"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setError("");
          }}
          placeholder="点击下方「选择加密文件」上传桌面生成的 .cbx 文件"
          spellCheck={false}
        />
        <div className="plugin-m-row">
          <input
            ref={fileInputRef}
            type="file"
            accept=".cbx,.json,.txt,text/plain"
            className="plugin-file-hidden"
            onChange={(event) => void handleFile(event)}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            选择加密文件
          </button>
          <label className="plugin-checkbox">
            <input
              type="checkbox"
              checked={createMissing}
              onChange={(event) => {
                const checked = event.target.checked;
                setCreateMissing(checked);
                if (preview && text.trim()) void runPreview(text, checked);
              }}
            />
            自动创建未匹配角色
          </label>
        </div>
        {error && <div className="form-error">{error}</div>}
        <div className="plugin-m-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setText("");
              setPreview(null);
              setResult(null);
              setError("");
            }}
            disabled={previewing || committing}
          >
            清空
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => void runPreview(text, createMissing)}
            disabled={previewing || committing || !text.trim()}
          >
            {previewing ? "正在解析…" : "解析预览"}
          </button>
        </div>
      </div>

      {preview && (
        <div className="panel plugin-m-card">
          <div className="plugin-m-title">解析预览</div>
          <div className="plugin-m-summary">
            <div>
              <span>角色</span>
              <strong>{preview.characters.length}</strong>
            </div>
            <div>
              <span>有效流水</span>
              <strong className="income-text">{preview.valid_count}</strong>
            </div>
            <div>
              <span>重复跳过</span>
              <strong>{preview.duplicate_count}</strong>
            </div>
            <div>
              <span>错误</span>
              <strong className={preview.error_count > 0 ? "expense-text" : ""}>
                {preview.error_count}
              </strong>
            </div>
            <div>
              <span>待导入收入</span>
              <strong className="income-text">{formatMoney(preview.income_total_copper)}</strong>
            </div>
            <div>
              <span>待导入支出</span>
              <strong className="expense-text">{formatMoney(preview.expense_total_copper)}</strong>
            </div>
          </div>

          <div className="plugin-m-subtitle">角色匹配</div>
          {preview.characters.map((character) => (
            <div key={character.source_key} className="plugin-m-char-row">
              <div className="plugin-m-char-main">
                <strong>{character.name || "—"}</strong>
                <span className="m-sub">
                  {character.server || "—"} · {character.class_name ?? "未知职业"} ·{" "}
                  {character.faction_name ?? "未知阵营"}
                </span>
                {character.message && <span className="plugin-m-msg">{character.message}</span>}
              </div>
              <span
                className={MATCH_BADGE_CLASSES[character.match_type] ?? "badge badge-muted"}
              >
                {MATCH_LABELS[character.match_type] ?? character.match_type}
              </span>
            </div>
          ))}

          <div className="plugin-m-subtitle">流水明细（共 {preview.total_count} 条）</div>
          {preview.records.length === 0 ? (
            <div className="plugin-m-empty">本次数据没有流水记录，仅同步角色信息。</div>
          ) : (
            <div className="plugin-m-scroll">
              {preview.records.map((record) => (
                <div
                  key={record.index}
                  className={`plugin-m-record ${
                    record.status === "error" ? "is-error" : ""
                  } ${record.status === "duplicate" ? "is-duplicate" : ""}`}
                >
                  <div className="plugin-m-record-head">
                    <span>
                      #{record.index} {record.character_name || "—"}
                    </span>
                    <span
                      className={
                        RECORD_STATUS_BADGE_CLASSES[record.status] ?? "badge badge-muted"
                      }
                    >
                      {RECORD_STATUS_LABELS[record.status] ?? record.status}
                    </span>
                  </div>
                  <div className="plugin-m-record-line">
                    <span>
                      {record.type === 1 ? "收入" : record.type === 2 ? "支出" : "未知"} ·{" "}
                      {record.mapped_category_name ?? "—"}
                      {record.category_fallback && `（原分类：${record.category_name ?? "未填写"}）`}
                    </span>
                    <strong
                      className={record.type === 2 ? "expense-text" : "income-text"}
                    >
                      {record.amount_copper > 0
                        ? formatSignedMoney(record.amount_copper, record.type)
                        : "—"}
                    </strong>
                  </div>
                  <div className="plugin-m-msg">
                    {record.occurred_at ? formatDateTime(record.occurred_at) : "时间无效"}
                    {record.note ? ` · ${record.note}` : ""}
                  </div>
                  {record.mapped_raid_instance_name && (
                    <div className="plugin-m-msg">副本：{record.mapped_raid_instance_name}</div>
                  )}
                  {record.message && (
                    <div className={`plugin-m-msg ${record.status === "error" ? "expense-text" : ""}`}>
                      {record.message}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <div className="plugin-m-actions">
            <span className="m-sub">
              将写入 {preview.valid_count} 条流水
              {toCreateCount > 0 ? `，新建 ${toCreateCount} 个角色` : ""}
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setPreview(null)}
                disabled={committing}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void handleCommit()}
                disabled={committing || !canCommit}
              >
                {committing ? "正在同步…" : "确认同步"}
              </button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="panel plugin-m-card">
          <div className="plugin-m-title">同步完成</div>
          <div className="plugin-m-summary">
            <div>
              <span>新增流水</span>
              <strong className="income-text">{result.imported_count}</strong>
            </div>
            <div>
              <span>跳过重复</span>
              <strong>{result.duplicate_count}</strong>
            </div>
            <div>
              <span>错误记录</span>
              <strong className={result.error_count > 0 ? "expense-text" : ""}>
                {result.error_count}
              </strong>
            </div>
            <div>
              <span>新建角色</span>
              <strong>{result.created_character_count}</strong>
            </div>
            <div>
              <span>同步收入</span>
              <strong className="income-text">{formatMoney(result.income_total_copper)}</strong>
            </div>
            <div>
              <span>同步支出</span>
              <strong className="expense-text">{formatMoney(result.expense_total_copper)}</strong>
            </div>
          </div>
          {result.created_characters.length > 0 && (
            <div className="plugin-m-msg">
              新建角色：{result.created_characters.join("、")}
            </div>
          )}
          {result.errors.length > 0 && (
            <>
              <div className="plugin-m-subtitle">未导入的错误记录</div>
              <div className="plugin-m-scroll plugin-m-scroll-short">
                {result.errors.map((item) => (
                  <div key={`${item.index}-${item.external_id ?? "none"}`} className="plugin-m-record is-error">
                    <div className="plugin-m-record-head">
                      <span>
                        #{item.index} {item.character_name ?? "—"}
                      </span>
                    </div>
                    <div className="plugin-m-msg expense-text">{item.message}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          <div className="plugin-m-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => navigate("/m/characters")}
            >
              查看角色
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => navigate("/m")}
            >
              查看账本
            </button>
          </div>
        </div>
      )}
    </MobileShell>
  );
}
