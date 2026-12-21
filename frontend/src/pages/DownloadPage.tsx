import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { DesktopShell } from "../components/Shell";
import { Icon } from "../components/ui";
import { assetUrl } from "../utils";

export function DownloadPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const content = (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADDON DOWNLOAD · 插件下载</div>
          <h1>时光手帐插件</h1>
          <p>
            魔兽世界时光服专用插件，自动读取角色与金币流水并保存在本地，可导出加密文件到桌面，再上传到在线版更新数据。
          </p>
        </div>
      </div>

      <section className="download-hero">
        <div className="download-hero-info">
          <div className="download-badge">v1.2.0 · 含桌面加密导出助手</div>
          <h2>ChronoBook 时光服插件包</h2>
          <p>
            压缩包内含：游戏内插件 <code>ChronoBook</code> 与配套桌面导出助手{" "}
            <code>ChronoBookSync</code>（支持 Windows 与 macOS）。
          </p>
          <ul className="download-meta">
            <li>支持平台：Windows / macOS</li>
            <li>安装方式：解压后放入客户端 Interface/AddOns 目录</li>
            <li>数据存储：本地插件配置，导出加密文件到桌面后上传在线版</li>
          </ul>
        </div>
        <div className="download-hero-cta">
          <a
            className="btn btn-primary download-btn"
            href={assetUrl("downloads/ChronoBook-Addon.zip")}
            download="ChronoBook-Addon.zip"
          >
            <Icon name="download" size={18} />
            下载插件包
          </a>
          <span className="muted">文件大小约 2.6 MB</span>
        </div>
      </section>

      <section className="panel download-section">
        <div className="panel-title-row">
          <h3>使用方法</h3>
          <span className="muted">四步完成安装与导入</span>
        </div>
        <div className="download-steps">
          <article className="download-step">
            <div className="download-step-num">01</div>
            <div>
              <h4>解压并安装插件</h4>
              <p>
                解压下载的压缩包后，将 <code>ChronoBook</code> 文件夹放入魔兽世界客户端的{" "}
                <code>Interface/AddOns/</code> 目录。时光服客户端目录通常为{" "}
                <code>_classic_titan_/Interface/AddOns</code>，最终应确保存在{" "}
                <code>AddOns/ChronoBook/ChronoBook.toc</code>（不要把外层压缩包文件夹一起放进去）；{" "}
                <code>ChronoBookSync</code> 文件夹保留在任意位置，用于后续导出加密文件到桌面。
              </p>
              <p className="download-note">
                安装后重启游戏，在角色选择界面的「插件」列表中勾选「时光手帐 ChronoBook」。若提示插件版本过期，请勾选「加载过期插件」。
              </p>
            </div>
          </article>
          <article className="download-step">
            <div className="download-step-num">02</div>
            <div>
              <h4>在游戏内记录角色与流水</h4>
              <p>
                登录时光服角色后，在聊天框输入 <code>/cb</code> 或 <code>/chronobook</code>{" "}
                打开插件窗口。插件会自动读取当前角色的名字、服务器、职业、阵营与等级，并监听金币变动，按玩家交易、邮件、拍卖行、商人、修理、交通、任务等场景自动归类为收入或支出。
              </p>
              <p className="download-note">
                也可以点击「记一笔」手动补录，或删除不需要的本地记录；所有数据仅保存在本机插件配置中。
              </p>
            </div>
          </article>
          <article className="download-step">
            <div className="download-step-num">03</div>
            <div>
              <h4>导出加密文件到桌面</h4>
              <p>
                在插件窗口切换到「导出加密」页，点击「导出当前角色」或「导出全部角色」。退出游戏或输入{" "}
                <code>/reload</code> 保存本地数据后，运行 <code>ChronoBookSync</code>{" "}
                目录下的桌面导出助手：
              </p>
              <ul className="download-sublist">
                <li>
                  <strong>Windows</strong>：双击 <code>一键导出.bat</code> 或{" "}
                  <code>ChronoBookSync.exe</code>
                </li>
                <li>
                  <strong>macOS</strong>：双击 <code>一键导出.command</code>
                  （首次如被系统拦截，请右键选择「打开」）
                </li>
              </ul>
              <p className="download-note">
                助手会读取本机插件数据，并在桌面生成 <code>.cbx</code> 加密导出文件；插件内不再保存账号密码，也不直接联网上传。
              </p>
            </div>
          </article>
          <article className="download-step">
            <div className="download-step-num">04</div>
            <div>
              <h4>上传加密文件更新数据</h4>
              <p>
                打开在线版{" "}
                <Link to="/import">插件同步页面</Link> 上传桌面生成的 <code>.cbx</code>{" "}
                文件，解析预览后确认即可更新数据。云端已有同名角色时会自动匹配已创建的角色（存在多个同名角色时匹配最早创建的角色），未匹配的角色自动创建，重复流水自动跳过。
              </p>
            </div>
          </article>
        </div>
      </section>

      <section className="download-grid">
        <div className="panel download-faq">
          <div className="panel-title-row">
            <h3>常见问题</h3>
            <span className="muted">FAQ</span>
          </div>
          <dl>
            <dt>为什么需要一个桌面导出助手？</dt>
            <dd>
              魔兽世界插件运行在游戏沙箱中，没有联网和写文件接口，无法直接把文件写到桌面。桌面导出助手会读取本机插件保存的加密数据，并在桌面生成 <code>.cbx</code> 加密导出文件。
            </dd>
            <dt>助手提示找不到 ChronoBook.lua 怎么办？</dt>
            <dd>
              请先确认已退出游戏或在游戏内执行过 <code>/reload</code>
              。也可以在助手窗口提示时把 <code>ChronoBook.lua</code>{" "}
              文件拖入窗口后按回车，或使用命令行 <code>-file</code> 参数指定文件路径。
            </dd>
            <dt>为什么 WTF/SavedVariables 里没有 ChronoBook.lua？</dt>
            <dd>
              插件数据不在顶层的 <code>WTF/SavedVariables</code>，而是在{" "}
              <code>WTF/Account/&lt;账号&gt;/SavedVariables/ChronoBook.lua</code>
              （时光服客户端为 <code>_classic_titan_/WTF/Account/&lt;账号&gt;/SavedVariables</code>
              ）。若该位置仍没有文件，请确认插件已放入{" "}
              <code>_classic_titan_/Interface/AddOns/ChronoBook</code>、已在「插件」列表中启用并登录过角色、执行过{" "}
              <code>/reload</code> 或正常退出游戏。
            </dd>
            <dt>导出文件安全吗？插件会保存账号密码吗？</dt>
            <dd>
              不会。插件已移除云同步功能，不再保存账号密码或直接联网；导出的 <code>.cbx</code> 文件为加密数据，只有上传到在线版后由服务端解密导入。
            </dd>
            <dt>导入后角色会重复吗？</dt>
            <dd>
              不会。上传导入时会优先按角色名自动匹配云端已创建的角色；只有云端完全不存在该角色名时才会自动创建新角色。相同流水也会按唯一标识自动去重。
            </dd>
          </dl>
        </div>
        <div className="panel download-faq download-tips">
          <div className="panel-title-row">
            <h3>同步说明</h3>
            <span className="muted">小贴士</span>
          </div>
          <ul className="download-tips-list">
            <li>
              每次退出游戏或执行 <code>/reload</code> 后，插件会自动把最新角色与流水写入本地文件。
            </li>
            <li>桌面导出助手可以重复运行，每次都会在桌面生成新的加密导出文件。</li>
            <li>未匹配到在线版角色时会自动创建，无需提前在网页手动创建角色。</li>
            <li>如果更换电脑或重装游戏，重新解压插件包并按步骤安装即可，云端数据不受影响。</li>
            <li>上传的加密文件导入时会自动解密并去重，已导入过的流水不会重复记账。</li>
          </ul>
          <div className="download-bottom-cta">
            <a
              className="btn btn-primary"
              href={assetUrl("downloads/ChronoBook-Addon.zip")}
              download="ChronoBook-Addon.zip"
            >
              <Icon name="download" size={16} />
              下载插件包
            </a>
            {user && (
              <Link className="btn btn-ghost" to="/import">
                前往插件同步
              </Link>
            )}
          </div>
        </div>
      </section>
    </>
  );

  if (user) {
    return <DesktopShell>{content}</DesktopShell>;
  }

  return (
    <div className="desktop-root">
      <header className="desktop-header">
        <div className="desktop-header-inner download-public-header">
          <div className="brand" onClick={() => navigate("/login")} role="button" tabIndex={0}>
            <img src={assetUrl("book.png")} alt="时光手帐" className="brand-icon" />
            <div>
              <div className="brand-title">时光手帐</div>
              <div className="brand-sub">魔兽世界时光服 · 打团收支手帐</div>
            </div>
          </div>
          <div className="download-public-actions">
            <Link className="btn btn-ghost" to="/login">
              登录
            </Link>
            <Link className="btn btn-primary" to="/register">
              注册账号
            </Link>
          </div>
        </div>
      </header>
      <main className="desktop-main">{content}</main>
    </div>
  );
}
