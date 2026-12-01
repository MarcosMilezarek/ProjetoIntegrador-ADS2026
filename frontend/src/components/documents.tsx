import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { Check, Download, FileText, SkipForward, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { portalService } from '@/services/portal-service';
import { formatDate } from '@/lib/utils';
import type { CandidateDocument, DocumentBoard } from '@/types/domain';
import { documentStatus, documentTone } from '@/lib/status';
import { maxUploadBytes, formatBytes, messageOf } from '@/lib/helpers';
import { Chip, Empty } from '@/components/common';

/** Valida o arquivo de um documento no cliente: o backend aceita PDF e DOCX de até 5 MB. */
export function checkDocumentFile(file: File): string | null {
  if (!/\.(pdf|docx)$/i.test(file.name)) return 'Só aceitamos arquivos PDF ou DOCX. Converta o documento e envie de novo.';
  if (file.size > maxUploadBytes) return 'O arquivo passa de 5 MB. Envie uma versão menor.';
  return null;
}

/**
 * Quadro de documentos de uma candidatura: enviados, pendentes e quantos obrigatórios já foram.
 * O candidato e o RH veem o mesmo quadro; só o candidato recebe `onReplace` e pode trocar arquivos,
 * e só o RH recebe `onReview`: com ele, os enviados aparecem no fluxo de revisão (um por vez).
 */
export function DocumentBoardView({ applicationId, reloadKey, title, onDownload, onReplace, onReview }: {
  applicationId: string; reloadKey: string | number;
  title?: string;
  onDownload: (doc: CandidateDocument) => Promise<void>;
  onReplace?: (typeCode: string, file: File) => Promise<string | null>;
  onReview?: ReviewDocument;
}) {
  const [board, setBoard] = useState<DocumentBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Sobe a cada revisão aceita: o quadro recarrega com o status novo.
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let current = true;
    portalService.getDocumentBoard(applicationId)
      .then((next) => { if (current) { setBoard(next); setError(null); } })
      .catch((problem) => { if (current) setError(messageOf(problem, 'Não conseguimos carregar os documentos agora. Tente novamente em instantes.')); });
    return () => { current = false; };
  }, [applicationId, reloadKey, version]);
  const review: ReviewDocument | undefined = onReview && (async (doc, approve) => {
    const ok = await onReview(doc, approve);
    if (ok) setVersion((current) => current + 1);
    return ok;
  });
  if (error && !board) return <div className="lineup"><Empty title="Não foi possível carregar os documentos" text={error} /></div>;
  if (!board) return <div className="lineup"><p className="empty muted">Carregando documentos…</p></div>;
  const allowedCodes = !board.readOnly && board.allowedTypes ? new Set(board.allowedTypes.map((type) => type.code)) : undefined;
  return <section className="lineup doc-group" aria-label={title ?? `Documentos de ${board.jobTitle}`}>
    <div className="doc-group-head">
      <strong>{title ?? board.jobTitle}</strong>
      {board.readOnly ? <Chip tone="dashed">Somente consulta</Chip> : <Chip tone={board.sentRequired >= board.totalRequired ? 'green' : 'yellow'}>{board.sentRequired} de {board.totalRequired} obrigatórios enviados</Chip>}
    </div>
    {error && <p className="doc-none" role="alert">{error}</p>}
    <h3 className="doc-subhead">Enviados <span>{board.sent.length}</span></h3>
    {board.sent.length === 0
      ? <p className="doc-none">Nenhum documento enviado ainda.</p>
      : review && !board.readOnly
        ? <DocumentReview documents={board.sent} allowedCodes={allowedCodes} onDownload={onDownload} onReview={review} />
        : board.sent.map((doc) => {
            const outsideChecklist = !!doc.typeCode && allowedCodes?.has(doc.typeCode) === false;
            return <DocumentRow key={doc.id} doc={doc} onDownload={onDownload} onReplace={outsideChecklist || board.readOnly ? undefined : onReplace} outsideChecklist={outsideChecklist} />;
          })}
    {!board.readOnly && <>
      <h3 className="doc-subhead">Pendentes <span>{board.pending.length}</span></h3>
      {board.pending.length > 0
        ? board.pending.map((item) => <div className="doc-row" key={item.code}>
            <span className="doc-icon"><FileText /></span>
            <div><strong>{item.name}</strong>{item.condition && <small>{item.condition}</small>}</div>
            <div className="doc-side">{item.condition && <Chip tone="yellow">Condicional</Chip>}</div>
          </div>)
        : <p className="doc-none">Nenhum documento pendente.</p>}
    </>}
  </section>;
}

/** Aprova ou recusa um documento; devolve se a revisão foi aceita. */
export type ReviewDocument = (doc: CandidateDocument, approve: boolean) => Promise<boolean>;

/**
 * Revisão do RH em duas etapas:
 * 1. fluxo linear: um documento pendente por vez (baixar, aprovar, recusar ou pular), com progresso;
 * 2. ao zerar a fila, a lista do que já foi decidido, com seleção manual para alterar a decisão.
 * Não há rota para devolver um documento a "pendente": quem muda de ideia aprova ou recusa de novo.
 */
function DocumentReview({ documents, allowedCodes, onDownload, onReview }: {
  documents: CandidateDocument[];
  allowedCodes?: Set<string>;
  onDownload: (doc: CandidateDocument) => Promise<void>;
  onReview: ReviewDocument;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const [busy, setBusy] = useState<'download' | 'approve' | 'refuse' | 'bulk' | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const pending = documents.filter((doc) => doc.status === 'pendente');
  // Pulados vão para o fim da fila, sem sair dela.
  const queue = [...pending.filter((doc) => !skipped.includes(doc.id)), ...pending.filter((doc) => skipped.includes(doc.id))];
  const current = queue[0];
  const approved = documents.filter((doc) => doc.status === 'aprovado');
  const refused = documents.filter((doc) => doc.status === 'recusado');
  const decided = documents.length - pending.length;
  const chosen = approved.filter((doc) => selected.includes(doc.id));
  const fileDetails = (doc: CandidateDocument) => {
    const outsideChecklist = doc.typeCode === null || allowedCodes?.has(doc.typeCode) === false;
    return `${doc.format.toUpperCase()} · ${formatBytes(doc.sizeBytes)} · enviado em ${formatDate(doc.sentAt)}${outsideChecklist ? ' · Fora da lista atual' : ''}`;
  };

  const decide = async (doc: CandidateDocument, approve: boolean) => {
    setBusy(approve ? 'approve' : 'refuse');
    await onReview(doc, approve);
    setSkipped((ids) => ids.filter((id) => id !== doc.id));
    setBusy(null);
  };
  const download = async (doc: CandidateDocument) => { setBusy('download'); await onDownload(doc); setBusy(null); };
  const toggle = (id: string, on: boolean) => setSelected((ids) => on ? [...ids, id] : ids.filter((item) => item !== id));
  const refuseSelected = async () => {
    setBusy('bulk');
    for (const doc of chosen) await onReview(doc, false);
    setSelected([]);
    setBusy(null);
  };

  return <div className="doc-review">
    {current
      ? <section className="review-step" aria-label="Documento em revisão">
          <div className="review-progress">
            <span>Documento {decided + 1} de {documents.length}</span>
            <progress value={decided} max={documents.length} aria-label="Progresso da revisão" />
          </div>
          <div className="review-current">
            <span className="doc-icon"><FileText /></span>
            <div><strong>{current.type}</strong><small>{fileDetails(current)}</small></div>
            <Button variant="outline" disabled={busy !== null} onClick={() => void download(current)}><Download />{busy === 'download' ? 'Baixando…' : 'Baixar para conferir'}</Button>
          </div>
          <div className="review-actions">
            <Button disabled={busy !== null} onClick={() => void decide(current, true)}><Check />{busy === 'approve' ? 'Aprovando…' : 'Aprovar'}</Button>
            <Button variant="outline" disabled={busy !== null} onClick={() => void decide(current, false)}><X />{busy === 'refuse' ? 'Recusando…' : 'Recusar'}</Button>
            {queue.length > 1 && <Button variant="ghost" disabled={busy !== null} onClick={() => setSkipped((ids) => [...ids.filter((id) => id !== current.id), current.id])}><SkipForward />Pular por enquanto</Button>}
          </div>
          <p className="review-hint">{queue.length === 1 ? 'Este é o último documento para analisar.' : `Faltam ${queue.length - 1} depois deste.`}</p>
        </section>
      : documents.length > 0 && <div className="review-done"><span className="done-mark"><Check /></span><div><strong>Revisão concluída</strong><small>{approved.length} {approved.length === 1 ? 'aprovado' : 'aprovados'}{refused.length > 0 && ` · ${refused.length} ${refused.length === 1 ? 'recusado' : 'recusados'}`}. Confira a lista abaixo e altere o que for preciso.</small></div></div>}

    {approved.length > 0 && <section className="review-list" aria-label="Documentos aprovados">
      <h4 className="doc-subhead">Aprovados <span>{approved.length}</span></h4>
      {approved.map((doc) => <div className="review-item" key={doc.id}>
        <label className="review-check"><Checkbox checked={selected.includes(doc.id)} disabled={busy !== null} onCheckedChange={(value) => toggle(doc.id, value === true)} aria-label={`Selecionar ${doc.type}`} />
          <span><strong>{doc.type}</strong><small>{fileDetails(doc)}</small></span>
        </label>
        <Chip tone={documentTone[doc.status]}>{documentStatus[doc.status]}</Chip>
        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void download(doc)}><Download />Baixar<span className="sr-only"> {doc.type}</span></Button>
      </div>)}
      <div className="review-bulk">
        <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => setSelected(selected.length === approved.length ? [] : approved.map((doc) => doc.id))}>{selected.length === approved.length ? 'Limpar seleção' : 'Selecionar todos'}</Button>
        <Button variant="destructive" size="sm" disabled={chosen.length === 0 || busy !== null} onClick={() => void refuseSelected()}><X />{busy === 'bulk' ? 'Recusando…' : chosen.length > 0 ? `Recusar ${chosen.length} selecionado${chosen.length > 1 ? 's' : ''}` : 'Recusar selecionados'}</Button>
      </div>
    </section>}

    {refused.length > 0 && <section className="review-list" aria-label="Documentos recusados">
      <h4 className="doc-subhead">Recusados <span>{refused.length}</span></h4>
      {refused.map((doc) => <div className="review-item" key={doc.id}>
        <span className="review-check"><span><strong>{doc.type}</strong><small>{fileDetails(doc)}</small></span></span>
        <Chip tone={documentTone[doc.status]}>{documentStatus[doc.status]}</Chip>
        <div className="review-actions">
          <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => void download(doc)}><Download />Baixar<span className="sr-only"> {doc.type}</span></Button>
          <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void decide(doc, true)}><Check />Aprovar<span className="sr-only"> {doc.type}</span></Button>
        </div>
      </div>)}
    </section>}
  </div>;
}

export function DocumentRow({ doc, onDownload, onReplace, outsideChecklist }: {
  doc: CandidateDocument; onDownload: (doc: CandidateDocument) => Promise<void>;
  outsideChecklist?: boolean;
  /** Só aparece em envios com tipo da lista: trocar o arquivo é reenviar o mesmo tipo. */
  onReplace?: (typeCode: string, file: File) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState<'download' | 'replace' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const replace = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file || !onReplace || !doc.typeCode) return;
    const problem = checkDocumentFile(file);
    if (problem) { setError(problem); return; }
    setError(null); setBusy('replace');
    setError(await onReplace(doc.typeCode, file));
    setBusy(null);
  };
  return <div className="doc-row">
    <span className="doc-icon"><FileText /></span>
    <div><strong>{doc.type}</strong><small>{doc.jobTitle} · {doc.format.toUpperCase()} · {formatBytes(doc.sizeBytes)} · enviado em {formatDate(doc.sentAt)}</small>{onReplace && doc.status === 'recusado' && <small>Este arquivo não foi aceito. Substitua por uma nova versão para o RH analisar de novo.</small>}{error && <small className="field-error" role="alert">{error}</small>}</div>
    <div className="doc-side">
      <Chip tone={documentTone[doc.status]}>{documentStatus[doc.status]}</Chip>
      {doc.typeCode === null && <Chip tone="dashed">tipo antigo</Chip>}
      {outsideChecklist && <Chip tone="dashed">Fora da lista atual</Chip>}
      {onReplace && doc.typeCode && <>
        <input ref={fileInput} type="file" accept=".pdf,.docx" hidden aria-label={`Novo arquivo de ${doc.type}`} onChange={replace} />
        <Button variant="outline" disabled={busy !== null} onClick={() => fileInput.current?.click()}><Upload />{busy === 'replace' ? 'Enviando…' : 'Substituir'}<span className="sr-only"> {doc.type}</span></Button>
      </>}
      <Button variant="outline" disabled={busy !== null} onClick={async () => { setBusy('download'); await onDownload(doc); setBusy(null); }}><Download />{busy === 'download' ? 'Baixando…' : 'Baixar'}<span className="sr-only"> {doc.type}</span></Button>
    </div>
  </div>;
}
