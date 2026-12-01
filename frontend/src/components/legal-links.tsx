import type { ComponentProps } from 'react';

const legalDocuments = ['termos-de-uso', 'politica-de-privacidade'] as const;
export type LegalDocument = (typeof legalDocuments)[number];

export const legalTitles: Record<LegalDocument, string> = {
  'termos-de-uso': 'Termos de Uso',
  'politica-de-privacidade': 'Política de Privacidade',
};

export function legalDocumentFromSearch(search: string) {
  const document = new URLSearchParams(search).get('documento');
  return legalDocuments.find((item) => item === document);
}

export function LegalLink({ document, newTab, ...props }: ComponentProps<'a'> & {
  document: LegalDocument;
  newTab?: boolean;
}) {
  return <a {...props} href={`${import.meta.env.BASE_URL}?documento=${document}`} target={newTab ? '_blank' : undefined} rel={newTab ? 'noopener' : undefined}>
    {legalTitles[document]}{newTab && <span className="sr-only"> (abre em nova aba)</span>}
  </a>;
}

export function LegalFooter({ current, newTab }: { current?: LegalDocument; newTab?: boolean }) {
  return <footer className="auth-foot legal-footer">
    <span>© 2026 Projeto Integrador III · TeamUp</span>
    <nav aria-label="Documentos legais">
      {legalDocuments.map((document) => <LegalLink key={document} document={document} newTab={newTab} aria-current={document === current ? 'page' : undefined} />)}
    </nav>
  </footer>;
}
