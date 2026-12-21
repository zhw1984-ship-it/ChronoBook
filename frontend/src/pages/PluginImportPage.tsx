import { useCallback, useRef, useState, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, pluginImportApi } from "../api";
import { useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { Icon } from "../components/ui";
import type {
  PluginImportCommitResult,
  PluginImportPreview,
  PluginRecordPreview,
} from "../types";
import { assetUrl, formatDateTime, formatMoney, formatSignedMoney } from "../utils";

export const MATCH_LABELS: Record<string, string> = {
  matched: "已匹配在线角色",
  matched_by_name: "按角色名匹配",
  to_create: "将自动创建",
  cannot_create: "无法匹配",
};

export const MATCH_BADGE_CLASSES: Record<string, string> = {
  matched: "badge badge-income",
  matched_by_name: "badge badge-gold",
  to_create: "badge badge-system",
  cannot_create: "badge badge-expense",
};

export const RECORD_STATUS_LABELS: Record<string, string> = {
  valid: "有效",
  duplicate: "重复跳过",
  error: "错误",
};

export const RECORD_STATUS_BADGE_CLASSES: Record<string, string> = {
  valid: "badge badge-income",
  duplicate: "badge badge-muted",
  error: "badge badge-expense",
};

export function recordClassNames(record: PluginRecordPreview): string {
  if (record.status === "error") return "plugin-row-error";
  if (record.status === "duplicate") return "plugin-row-duplicate";
  return "";
}

export function PluginImportPage() {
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

  const runPreview = useCallback(async (raw: string, autoCreate: boolean) => {
    if (!raw.trim()) {
      setError("请先上传插件导出的加密文件（.cbx），或粘贴加密导出文本");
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
  }, []);

  const handlePreview = () => {
    void runPreview(text, createMissing);
  };

  const handleToggleCreate = (checked: boolean) => {
    setCreateMissing(checked);
    if (preview && text.trim()) {
      void runPreview(text, checked);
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
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADDON SYNC · 插件同步</div>
          <h1>时光服插件同步</h1>
          <p>游戏内插件读取角色并记录金币流水，导出加密文件到桌面后上传到这里即可更新在线数据。</p>
        </div>
        <div className="heading-actions">
          <a
            className="btn btn-ghost"
            href={assetUrl("downloads/ChronoBook-Addon.zip")}
            download="ChronoBook-Addon.zip"
          >
            <Icon name="folder" size={16} />
            下载插件包
          </a>
        </div>
      </div>

      <div className="plugin-grid">
        <section className="panel plugin-guide">
          <div className="panel-title-row">
            <h3>第一步 · 安装插件并导出加密文件</h3>
            <span className="muted">插件包已附带桌面导出助手</span>
          </div>
          <ol className="plugin-steps-list">
            <li>
              <strong>下载并安装插件</strong>
              ：点击右上角「下载插件包」并解压，将 <code>ChronoBook</code>{" "}
              文件夹放入魔兽世界客户端的 <code>Interface/AddOns/</code>{" "}
              目录（路径因客户端版本略有差异，例如 <code>_classic_/Interface/AddOns</code>）。
            </li>
            <li>
              <strong>游戏内记录角色与流水</strong>
              ：登录时光服角色后输入 <code>/cb</code> 或 <code>/chronobook</code>{" "}
              打开窗口。插件会自动读取当前角色信息，并监听金币变动按交易、邮件、拍卖行、商人、修理、交通、任务等场景归类，也可点击「记一笔」手动补录。
            </li>
            <li>
              <strong>导出加密文件到桌面</strong>
              ：在插件「导出加密」页点击「导出当前角色」或「导出全部角色」，退出游戏或输入{" "}
              <code>/reload</code> 后，运行插件包内 <code>ChronoBookSync</code>{" "}
              目录的导出助手（Windows 双击 <code>一键导出.bat</code>，macOS 双击{" "}
              <code>一键导出.command</code>），会自动在桌面生成 <code>.cbx</code> 加密导出文件。
            </li>
            <li>
              <strong>上传加密文件导入</strong>
              ：在右侧上传桌面生成的 <code>.cbx</code> 文件，解析预览后确认即可更新在线数据。
            </li>
          </ol>
          <div className="plugin-tip">
            云端已有同名角色时会自动匹配已创建的角色（多个同名角色时匹配最早创建的角色），未匹配的角色默认自动创建；重复导入会按记录唯一标识自动去重。导出文件已加密，不含账号密码信息。
          </div>
        </section>

        <section className="panel plugin-input-panel">
          <div className="panel-title-row">
            <h3>第二步 · 上传加密导出文件</h3>
            <span className="muted">支持插件导出的 .cbx 加密文件</span>
          </div>
          <textarea
            className="input textarea plugin-json-input"
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError("");
            }}
            placeholder="点击下方「选择加密文件」上传桌面生成的 .cbx 文件，或在此粘贴加密导出文本"
            spellCheck={false}
          />
          <div className="plugin-input-actions">
            <div className="plugin-input-left">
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
                  onChange={(event) => handleToggleCreate(event.target.checked)}
                />
                自动创建未匹配的角色
              </label>
            </div>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost"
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
                className="btn btn-primary"
                onClick={handlePreview}
                disabled={previewing || committing || !text.trim()}
              >
                {previewing ? "正在解析…" : "解析预览"}
              </button>
            </div>
          </div>
          {error && <div className="form-error">{error}</div>}
        </section>
      </div>

      {preview && (
        <section className="panel plugin-preview">
          <div className="panel-title-row">
            <h3>解析结果预览</h3>
            <span className="muted">
              {preview.exported_at ? `导出时间：${formatDateTime(preview.exported_at)}` : "未提供导出时间"}
            </span>
          </div>

          <div className="plugin-summary-grid">
            <div className="plugin-summary-item">
              <span className="muted">角色数量</span>
              <strong>{preview.characters.length}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">有效流水</span>
              <strong className="income-text">{preview.valid_count}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">重复跳过</span>
              <strong>{preview.duplicate_count}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">错误记录</span>
              <strong className={preview.error_count > 0 ? "expense-text" : ""}>
                {preview.error_count}
              </strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">待导入收入</span>
              <strong className="income-text">{formatMoney(preview.income_total_copper)}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">待导入支出</span>
              <strong className="expense-text">{formatMoney(preview.expense_total_copper)}</strong>
            </div>
          </div>

          <div className="plugin-section-title">角色匹配</div>
          <div className="plugin-table-scroll">
            <table className="data-table plugin-table">
              <thead>
                <tr>
                  <th>角色名</th>
                  <th>服务器</th>
                  <th>阵营</th>
                  <th>职业</th>
                  <th>等级</th>
                  <th>匹配结果</th>
                </tr>
              </thead>
              <tbody>
                {preview.characters.map((character) => (
                  <tr key={character.source_key}>
                    <td>{character.name || "—"}</td>
                    <td>{character.server || "—"}</td>
                    <td>{character.faction_name ?? "—"}</td>
                    <td>{character.class_name ?? "—"}</td>
                    <td>{character.level ?? "—"}</td>
                    <td>
                      <span
                        className={
                          MATCH_BADGE_CLASSES[character.match_type] ?? "badge badge-muted"
                        }
                      >
                        {MATCH_LABELS[character.match_type] ?? character.match_type}
                      </span>
                      {character.message && (
                        <div className="plugin-row-msg">{character.message}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="plugin-section-title">流水明细（共 {preview.total_count} 条）</div>
          {preview.records.length === 0 ? (
            <div className="plugin-empty">本次导出数据中没有流水记录，仅同步角色信息。</div>
          ) : (
            <div className="plugin-table-scroll plugin-records-scroll">
              <table className="data-table plugin-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>角色</th>
                    <th>发生时间</th>
                    <th>类型</th>
                    <th>分类</th>
                    <th>物品</th>
                    <th className="num">金额</th>
                    <th>状态</th>
                    <th>备注 / 说明</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.records.map((record) => (
                    <tr key={record.index} className={recordClassNames(record)}>
                      <td>{record.index}</td>
                      <td>{record.character_name || "—"}</td>
                      <td>{record.occurred_at ? formatDateTime(record.occurred_at) : "—"}</td>
                      <td>
                        {record.type === 1 ? (
                          <span className="badge badge-income">收入</span>
                        ) : record.type === 2 ? (
                          <span className="badge badge-expense">支出</span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {record.mapped_category_name ?? "—"}
                        {record.category_fallback && (
                          <div className="plugin-row-msg">
                            原分类：{record.category_name ?? "未填写"}
                          </div>
                        )}
                      </td>
                      <td className="item-cell" title={record.item_name ?? ""}>
                        {record.item_name || "—"}
                      </td>
                      <td
                        className={`num ${
                          record.type === 2
                            ? "expense-text"
                            : record.type === 1
                              ? "income-text"
                              : ""
                        }`}
                      >
                        {record.amount_copper > 0
                          ? formatSignedMoney(record.amount_copper, record.type)
                          : "—"}
                      </td>
                      <td>
                        <span
                          className={
                            RECORD_STATUS_BADGE_CLASSES[record.status] ?? "badge badge-muted"
                          }
                        >
                          {RECORD_STATUS_LABELS[record.status] ?? record.status}
                        </span>
                      </td>
                      <td>
                        <div>{record.note || "—"}</div>
                        {record.mapped_raid_instance_name && (
                          <div className="plugin-row-msg">
                            副本：{record.mapped_raid_instance_name}
                          </div>
                        )}
                        {record.message && (
                          <div
                            className={`plugin-row-msg ${
                              record.status === "error" ? "expense-text" : ""
                            }`}
                          >
                            {record.message}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="plugin-preview-actions">
            <span className="muted">
              确认后将写入 {preview.valid_count} 条流水
              {toCreateCount > 0 ? `，并自动创建 ${toCreateCount} 个角色` : ""}
              ，重复和错误记录会自动跳过。
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPreview(null)}
                disabled={committing}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleCommit()}
                disabled={committing || !canCommit}
              >
                {committing ? "正在同步…" : "确认同步到在线版"}
              </button>
            </div>
          </div>
        </section>
      )}

      {result && (
        <section className="panel plugin-result">
          <div className="panel-title-row">
            <h3>同步完成</h3>
            <span className="muted">数据已写入在线版账本</span>
          </div>
          <div className="plugin-summary-grid">
            <div className="plugin-summary-item">
              <span className="muted">新增流水</span>
              <strong className="income-text">{result.imported_count}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">跳过重复</span>
              <strong>{result.duplicate_count}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">错误记录</span>
              <strong className={result.error_count > 0 ? "expense-text" : ""}>
                {result.error_count}
              </strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">新建角色</span>
              <strong>{result.created_character_count}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">同步收入</span>
              <strong className="income-text">{formatMoney(result.income_total_copper)}</strong>
            </div>
            <div className="plugin-summary-item">
              <span className="muted">同步支出</span>
              <strong className="expense-text">{formatMoney(result.expense_total_copper)}</strong>
            </div>
          </div>

          {result.created_characters.length > 0 && (
            <div className="plugin-created-list">
              <span className="muted">本次新建角色：</span>
              {result.created_characters.join("、")}
            </div>
          )}

          {result.errors.length > 0 && (
            <>
              <div className="plugin-section-title">未导入的错误记录</div>
              <div className="plugin-table-scroll">
                <table className="data-table plugin-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>角色</th>
                      <th>externalId</th>
                      <th>原因</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.errors.map((item) => (
                      <tr key={`${item.index}-${item.external_id ?? "none"}`}>
                        <td>{item.index}</td>
                        <td>{item.character_name ?? "—"}</td>
                        <td>{item.external_id ?? "—"}</td>
                        <td className="expense-text">{item.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <div className="plugin-preview-actions">
            <span className="muted">
              可前往账本查看已同步的流水（来源显示为「插件导入」），或到角色页确认角色信息。
            </span>
            <div className="row-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => navigate("/characters")}
              >
                查看角色
              </button>
              <button type="button" className="btn btn-primary" onClick={() => navigate("/")}>
                查看账本
              </button>
            </div>
          </div>
        </section>
      )}
    </DesktopShell>
  );
}
