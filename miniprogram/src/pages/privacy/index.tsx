import { LegalDocumentView } from "../../components/LegalDocumentView";
import { PRIVACY_DOC } from "../../legalContent";

export default function PrivacyPage() {
  return <LegalDocumentView doc={PRIVACY_DOC} />;
}
