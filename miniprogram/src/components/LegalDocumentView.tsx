import { Text, View } from "@tarojs/components";
import type { LegalDocument } from "../legalContent";

export function LegalDocumentView({ doc }: { doc: LegalDocument }) {
  return (
    <View className="legal-page">
      <View className="legal-doc">
        <Text className="legal-doc-title">{doc.title}</Text>
        <Text className="legal-doc-meta">更新及生效日期：{doc.updatedAt}</Text>
        <Text className="legal-doc-lead">{doc.lead}</Text>
        {doc.sections.map((section, sectionIndex) => (
          <View key={section.heading} className="legal-section">
            <Text className="legal-section-title">
              {sectionIndex + 1}. {section.heading}
            </Text>
            {section.paragraphs?.map((text, index) => (
              <Text key={`p-${index}`} className="legal-paragraph">
                {text}
              </Text>
            ))}
            {section.bullets?.map((item, index) => (
              <View key={`li-${index}`} className="legal-bullet-row">
                <Text className="legal-bullet-dot">•</Text>
                <Text className="legal-bullet-text">{item}</Text>
              </View>
            ))}
            {section.afterParagraphs?.map((text, index) => (
              <Text key={`ap-${index}`} className="legal-paragraph">
                {text}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
