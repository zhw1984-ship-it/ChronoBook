import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { PRIVACY_DOC, TERMS_DOC, type LegalDocument } from "../legalContent";
import { isMobilePath } from "../utils";

function DocumentBody({ doc }: { doc: LegalDocument }) {
  return (
    <article className="legal-doc">
      <h1>{doc.title}</h1>
      <div className="legal-doc-meta">更新及生效日期：{doc.updatedAt}</div>
      <p className="legal-doc-lead">{doc.lead}</p>
      {doc.sections.map((section, sectionIndex) => (
        <section key={section.heading} className="legal-section">
          <h2>
            {sectionIndex + 1}. {section.heading}
          </h2>
          {section.paragraphs?.map((text, index) => (
            <p key={`p-${index}`}>{text}</p>
          ))}
          {section.bullets && (
            <ul>
              {section.bullets.map((item, index) => (
                <li key={`li-${index}`}>{item}</li>
              ))}
            </ul>
          )}
          {section.afterParagraphs?.map((text, index) => (
            <p key={`ap-${index}`}>{text}</p>
          ))}
        </section>
      ))}
    </article>
  );
}

function LegalPage({ doc }: { doc: LegalDocument }) {
  const location = useLocation();
  const mobile = isMobilePath(location.pathname);

  useEffect(() => {
    if (!mobile) return;
    document.body.classList.add("cb-mobile-route");
    return () => document.body.classList.remove("cb-mobile-route");
  }, [mobile]);

  if (mobile) {
    return (
      <div className="mobile-stage legal-mobile-stage">
        <div className="phone-frame">
          <div className="phone-island" />
          <div className="phone-screen">
            <div className="mobile-shell legal-mobile-shell">
              <div className="legal-mobile-topbar">
                <Link to="/m/register" className="legal-mobile-back">
                  ‹ 返回注册
                </Link>
                <span className="legal-mobile-title">{doc.title}</span>
              </div>
              <div className="legal-mobile-content">
                <div className="legal-doc-card">
                  <DocumentBody doc={doc} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="desktop-root legal-desktop-root">
      <div className="legal-desktop-window">
        <div className="legal-desktop-topbar">
          <Link to="/register" className="legal-back-link">
            ‹ 返回注册
          </Link>
          <span className="legal-desktop-brand">时光手帐 · {doc.title}</span>
          <span className="legal-desktop-updated">更新日期：{doc.updatedAt}</span>
        </div>
        <div className="legal-desktop-scroll">
          <div className="legal-doc-card">
            <DocumentBody doc={doc} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function UserAgreementPage() {
  return <LegalPage doc={TERMS_DOC} />;
}

export function PrivacyPolicyPage() {
  return <LegalPage doc={PRIVACY_DOC} />;
}
