import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';
import { legalDocumentFromSearch, legalTitles } from '@/components/legal-links';
import { LegalPage } from '@/pages/legal';

const legalDocument = legalDocumentFromSearch(window.location.search);
if (legalDocument) document.title = `${legalTitles[legalDocument]} | TeamUp`;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {legalDocument ? <LegalPage document={legalDocument} /> : <App />}
  </StrictMode>,
);
