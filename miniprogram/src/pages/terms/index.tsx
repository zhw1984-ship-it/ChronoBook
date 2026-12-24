import { LegalDocumentView } from "../../components/LegalDocumentView";
import { TERMS_DOC } from "../../legalContent";

export default function TermsPage() {
  return <LegalDocumentView doc={TERMS_DOC} />;
}
