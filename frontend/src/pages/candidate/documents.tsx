import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, Eye, FileText, RefreshCw, Send, Trash2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { portalService } from '@/services/portal-service';
import type { Application, CandidateDocument, DocumentBoard } from '@/types/domain';
import { formatBytes, messageOf } from '@/lib/helpers';
import { checkDocumentFile, DocumentBoardView } from '@/components/documents';
import { Chip, Empty, FormError } from '@/components/common';

type UploadDocument = (applicationId: string, typeCode: string, file: File) => Promise<string | null>;

/** Um documento a enviar: tipo ainda não enviado ou enviado e recusado pelo RH. */
type Slot = { code: string; name: string; required: boolean; note?: string };

export function DocumentsPage({ applications, reloadKey, onBack, onUpload, onDownload }: {
  applications: Application[]; reloadKey: number; onBack: () => void;
  /** Devolve a mensagem de erro, ou null quando o documento foi aceito. */
  onUpload: UploadDocument;
  onDownload: (doc: CandidateDocument) => Promise<void>;
}) {
  // O backend só aceita documentos em candidaturas aprovadas ou contratadas.
  const eligible = applications.filter((app) => app.status === 'approved' || app.status === 'hired');
  const available = [...eligible, ...applications.filter((app) => app.status === 'cancelled')];
  // Sobe a cada envio aceito: os quadros recarregam e o item passa de pendente para enviado.
  const [version, setVersion] = useState(0);
  const [applicationId, setApplicationId] = useState(available[0]?.id ?? '');
  const selected = available.find((app) => app.id === applicationId) ?? available[0];
  const readOnly = selected?.status === 'cancelled';
  const upload: UploadDocument = async (id, typeCode, file) => {
    const problem = await onUpload(id, typeCode, file);
    if (!problem) setVersion((current) => current + 1);
    return problem;
  };
  const board = selected ? `${version}.${reloadKey}` : '';
  return <main className="page">
    <button type="button" className="back-link" onClick={onBack}><ChevronLeft />Candidaturas</button>
    <div className="page-head"><div><h1 className="display">Documentos</h1><p>{readOnly ? 'Consulte os documentos enviados nesta candidatura cancelada.' : 'Envie os documentos de contratação, um de cada vez, e confira tudo antes de enviar.'}</p></div>
      {available.length > 1 && <Select value={selected?.id} onValueChange={setApplicationId}><SelectTrigger className="job-picker" aria-label="Vaga"><SelectValue /></SelectTrigger><SelectContent>{available.map((app) => <SelectItem key={app.id} value={app.id}>{app.jobTitle}{app.status === 'cancelled' ? ' · Cancelada' : ''}</SelectItem>)}</SelectContent></Select>}
    </div>
    {!selected
      ? <div className="lineup"><Empty title="Documentos ainda não liberados" text="Os documentos de contratação são liberados quando você for aprovado em uma vaga. Acompanhe suas candidaturas para saber quando isso acontecer." /></div>
      : <>
          {!readOnly && <UploadFlow key={selected.id} application={selected} reloadKey={board} onUpload={upload} />}
          <h2 className="steps-title">Situação dos documentos</h2>
          <div className="stack"><DocumentBoardView applicationId={selected.id} reloadKey={board} onDownload={onDownload} onReplace={readOnly ? undefined : (typeCode, file) => upload(selected.id, typeCode, file)} /></div>
        </>}
  </main>;
}

/**
 * Envio linear: um tipo de documento por passo, com prévia ao lado. Os arquivos escolhidos ficam só na tela
 * até a revisão final, onde dá para trocar, remover ou voltar a um passo antes de enviar tudo de uma vez.
 */
function UploadFlow({ application, reloadKey, onUpload }: { application: Application; reloadKey: string; onUpload: UploadDocument }) {
  const [board, setBoard] = useState<DocumentBoard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [staged, setStaged] = useState<Record<string, File>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const pickFor = useRef<string>('');

  useEffect(() => {
    let current = true;
    portalService.getDocumentBoard(application.id)
      .then((next) => { if (current) { setBoard(next); setLoadError(null); } })
      .catch((problem) => { if (current) setLoadError(messageOf(problem, 'Não conseguimos carregar os documentos agora. Tente novamente em instantes.')); });
    return () => { current = false; };
  }, [application.id, reloadKey]);

  const slots = useMemo<Slot[]>(() => {
    if (!board) return [];
    const allowed = board.allowedTypes && new Map(board.allowedTypes.map((type) => [type.code, type]));
    const refused: Slot[] = [];
    for (const doc of board.sent) {
      if (doc.status !== 'recusado' || !doc.typeCode) continue;
      const type = allowed?.get(doc.typeCode);
      if (allowed && !type) continue;
      refused.push({
        code: doc.typeCode,
        name: doc.type,
        required: type?.required ?? true,
        note: 'O RH não aceitou o envio anterior. Envie uma nova versão.',
      });
    }
    return [
      ...refused,
      ...board.pending.map((item) => ({ code: item.code, name: item.name, required: item.required, note: item.condition ?? undefined })),
    ];
  }, [board]);

  if (loadError && !board) return <div className="lineup"><Empty title="Não foi possível carregar os documentos" text={loadError} /></div>;
  if (!board) return <div className="lineup"><p className="empty muted">Carregando documentos…</p></div>;
  if (board.readOnly) return <div className="lineup"><p className="empty muted">Esta candidatura foi cancelada.</p></div>;
  if (slots.length === 0) return <div className="lineup"><Empty title="Todos os documentos foram enviados" text="Não há nada pendente. Acompanhe abaixo a análise do RH." /></div>;

  const step = Math.min(index, slots.length - 1);
  const slot = slots[step];
  const stagedSlots = slots.filter((item) => staged[item.code]);
  const shownCode = reviewing ? (previewCode && staged[previewCode] ? previewCode : stagedSlots[0]?.code) : slot.code;
  const shownSlot = slots.find((item) => item.code === shownCode);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    const code = pickFor.current;
    if (!file || !code) return;
    const problem = checkDocumentFile(file);
    setErrors((current) => { const next = { ...current }; if (problem) next[code] = problem; else delete next[code]; return next; });
    if (!problem) { setStaged((current) => ({ ...current, [code]: file })); setPreviewCode(code); }
  };
  const openPicker = (code: string) => { pickFor.current = code; fileInput.current?.click(); };
  const remove = (code: string) => { setStaged((current) => { const next = { ...current }; delete next[code]; return next; }); setErrors((current) => { const next = { ...current }; delete next[code]; return next; }); };
  const goTo = (code: string) => { setIndex(slots.findIndex((item) => item.code === code)); setReviewing(false); };

  const send = async () => {
    setSending(true);
    const failed: Record<string, string> = {};
    const left = { ...staged };
    for (const item of stagedSlots) {
      const problem = await onUpload(application.id, item.code, staged[item.code]);
      if (problem) failed[item.code] = problem; else delete left[item.code];
    }
    setStaged(left); setErrors(failed); setSending(false);
    if (Object.keys(failed).length === 0) { setReviewing(false); setIndex(0); }
  };

  const picker = <input ref={fileInput} type="file" accept=".pdf,.docx" hidden aria-label="Arquivo do documento" onChange={choose} />;

  if (reviewing) {
    const skipped = slots.filter((item) => !staged[item.code]);
    return <div className="upload-flow">
      {picker}
      <section className="panel upload-panel" aria-label="Revisão dos documentos">
        <div className="panel-head"><div><h2>Revise antes de enviar</h2><p>{stagedSlots.length === 0 ? 'Nenhum arquivo escolhido ainda.' : `${stagedSlots.length} ${stagedSlots.length === 1 ? 'documento pronto' : 'documentos prontos'} para enviar.`}</p></div></div>
        {stagedSlots.length > 0 && <div className="upload-list">{stagedSlots.map((item) => {
          const file = staged[item.code];
          return <div className="upload-item" data-active={item.code === shownCode || undefined} key={item.code}>
            <span className="doc-icon"><FileText /></span>
            <div><strong>{item.name}</strong><small>{file.name} · {formatBytes(file.size)}</small>{errors[item.code] && <small className="field-error" role="alert">{errors[item.code]}</small>}</div>
            <div className="upload-item-actions">
              <Button variant="ghost" size="sm" disabled={sending} onClick={() => setPreviewCode(item.code)}><Eye />Prévia<span className="sr-only"> de {item.name}</span></Button>
              <Button variant="ghost" size="sm" disabled={sending} onClick={() => openPicker(item.code)}><RefreshCw />Trocar<span className="sr-only"> {item.name}</span></Button>
              <Button variant="ghost" size="sm" disabled={sending} onClick={() => remove(item.code)}><Trash2 />Remover<span className="sr-only"> {item.name}</span></Button>
            </div>
          </div>;
        })}</div>}
        {skipped.length > 0 && <div className="upload-skipped">
          <h3>Sem arquivo ({skipped.length})</h3>
          <p>Você pode enviar estes depois.</p>
          <div className="tags">{skipped.map((item) => <button type="button" className="tag" key={item.code} onClick={() => goTo(item.code)}>{item.name}{!item.required && ' (condicional)'}</button>)}</div>
        </div>}
        {Object.keys(errors).length > 0 && !sending && <FormError title="Alguns documentos não foram enviados" text="Os que falharam continuam na lista. Troque o arquivo ou tente de novo." />}
        <div className="upload-nav">
          <Button variant="outline" disabled={sending} onClick={() => setReviewing(false)}><ArrowLeft />Voltar aos passos</Button>
          <Button disabled={stagedSlots.length === 0 || sending} onClick={() => void send()}><Send />{sending ? 'Enviando…' : `Enviar ${stagedSlots.length} ${stagedSlots.length === 1 ? 'documento' : 'documentos'}`}</Button>
        </div>
      </section>
      <PreviewPane file={shownCode ? staged[shownCode] : undefined} title={shownSlot?.name} />
    </div>;
  }

  const file = staged[slot.code];
  const last = step === slots.length - 1;
  return <div className="upload-flow">
    {picker}
    <section className="panel upload-panel" aria-label="Documento em envio">
      <div className="review-progress">
        <span>Documento {step + 1} de {slots.length}{stagedSlots.length > 0 && ` · ${stagedSlots.length} escolhido${stagedSlots.length > 1 ? 's' : ''}`}</span>
        <progress value={step + 1} max={slots.length} aria-label="Progresso do envio" />
      </div>
      <div>
        <h2>{slot.name} {!slot.required && <Chip tone="yellow">Condicional</Chip>}</h2>
        {slot.note && <p className="muted">{slot.note}</p>}
        <p className="muted">PDF ou DOCX, até 5 MB.</p>
      </div>
      {file
        ? <div className="file-card"><span className="doc-icon"><FileText /></span><div><strong>{file.name}</strong><small>{formatBytes(file.size)}</small></div><div className="upload-item-actions"><Button type="button" variant="outline" size="sm" onClick={() => openPicker(slot.code)}><RefreshCw />Trocar</Button><Button type="button" variant="ghost" size="sm" onClick={() => remove(slot.code)}><Trash2 />Remover</Button></div></div>
        : <Button type="button" variant="outline" className="upload-pick" onClick={() => openPicker(slot.code)}><Upload />Escolher arquivo</Button>}
      {errors[slot.code] && <small className="field-error" role="alert">{errors[slot.code]}</small>}
      <div className="upload-nav">
        <Button variant="outline" disabled={step === 0} onClick={() => setIndex(step - 1)}><ArrowLeft />Voltar</Button>
        {last
          ? <Button onClick={() => { setPreviewCode(null); setReviewing(true); }}><Check />Revisar e enviar</Button>
          : <Button onClick={() => setIndex(step + 1)}>{file ? 'Próximo' : 'Pular'}<ArrowRight /></Button>}
      </div>
      {stagedSlots.length > 0 && !last && <Button variant="link" className="upload-skip" onClick={() => { setPreviewCode(null); setReviewing(true); }}>Ir direto para a revisão</Button>}
    </section>
    <PreviewPane file={file} title={slot.name} />
  </div>;
}

/** Prévia do arquivo escolhido. PDF abre no leitor do navegador; DOCX não tem prévia, então mostra só os dados do arquivo. */
function PreviewPane({ file, title }: { file?: File; title?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  const pdf = file && /\.pdf$/i.test(file.name);
  return <aside className="panel preview-pane" aria-label="Prévia do documento">
    {file && url && pdf
      ? <iframe src={url} title={`Prévia de ${title ?? file.name}`} />
      : <div className="preview-empty"><span className="empty-icon"><FileText /></span>
          {file ? <><strong>{file.name}</strong><p>Este formato não tem prévia aqui. O arquivo será enviado normalmente.</p></> : <><strong>Prévia do documento</strong><p>Escolha um arquivo para vê-lo aqui antes de enviar.</p></>}
        </div>}
  </aside>;
}