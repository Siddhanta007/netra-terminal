import type { ReactNode } from 'react';

/** Every market tool fills the same frame; only its navigation and content change. */
export default function ToolEditorLayout({navigation,navigationLabel,heading,children,footer,contentId,contentLabel}: {
  navigation:ReactNode;navigationLabel:string;heading:ReactNode;children:ReactNode;footer:ReactNode;contentId:string;contentLabel:string;
}) {
  return <div className="pm-dimension-editor pm-toolbox-layout">
    <div className="pm-dimension-body">
      <nav className="pm-dimension-list" aria-label={navigationLabel}>{navigation}</nav>
      <div className="pm-editor pm-dimension-content">
        {heading}
        <div className="pm-dimension-scroll" id={contentId} role="region" aria-label={contentLabel}>{children}</div>
        <div className="pm-object-footer">{footer}</div>
      </div>
    </div>
  </div>;
}
