import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Ban, MoreHorizontal, Pencil, Plus, Search, UsersRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatBRL, formatDate } from '@/lib/utils';
import type { Job, NewJobInput } from '@/types/domain';
import { jobStatus, jobTone } from '@/lib/status';
import { Field, FormError, Chip, Empty } from '@/components/common';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { lineList, messageOf } from '@/lib/helpers';

export type JobInput = NewJobInput & { id?: string; status?: Job['status'] };
export type JobSaveResult = { ok: true } | { ok: false; message: string; campos?: Record<string, string> };

function parseSalary(input: string): number | null | undefined {
  const value = input.trim();
  if (!value) return null;

  const isBrazilian = /^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(value);
  const ungroupedDecimal = /^\d+\.\d{1,2}$/;
  if (!isBrazilian && !ungroupedDecimal.test(value)) return undefined;

  const amount = Number(isBrazilian ? value.replaceAll('.', '').replace(',', '.') : value);
  return amount <= 9_999_999_999.99 ? amount : undefined;
}

export function HrJobsPage({ jobs, onCandidates, onSaved, onClosed }: { jobs: Job[]; onCandidates: (id: string) => void; onSaved: (input: JobInput) => Promise<JobSaveResult>; onClosed: (id: string) => Promise<void> }) {
  const [tab, setTab] = useState<Job['status'] | 'all'>('aberta'); const [query, setQuery] = useState('');
  const [editor, setEditor] = useState<Job | null | undefined>(undefined);
  const [closing, setClosing] = useState<Job | null>(null);
  const count = (status: Job['status']) => jobs.filter((job) => job.status === status).length;
  const filtered = jobs.filter((job) => (tab === 'all' || job.status === tab) && job.title.toLowerCase().includes(query.trim().toLowerCase()));
  const tabs: [typeof tab, string, number][] = [['aberta', 'Abertas', count('aberta')], ['rascunho', 'Rascunhos', count('rascunho')], ['encerrada', 'Encerradas', count('encerrada')], ['all', 'Todas', jobs.length]];
  return <section className="hr-page">
    <div className="page-head"><div><h1 className="display">Vagas</h1><p>Crie, edite e encerre as vagas publicadas no portal.</p></div><Button size="lg" onClick={() => setEditor(null)}><Plus />Nova vaga</Button></div>
    <div className="toolbar">
      <div className="segmented status-filter" role="group" aria-label="Filtrar por status">{tabs.map(([value, label, total]) => <button key={value} type="button" aria-pressed={tab === value} onClick={() => setTab(value)}>{label}<span className="count">{total}</span></button>)}</div>
      <label className="search"><span className="sr-only">Buscar vaga</span><Search /><Input type="search" placeholder="Buscar vaga" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    </div>
    <div className="lineup">
      {filtered.length > 0 && <table className="sheet-table">
        <thead><tr><th>Vaga</th><th>Local</th><th>Publicada em</th><th>Status</th><th><span className="sr-only">Ações</span></th></tr></thead>
        <tbody>{filtered.map((job) => <tr key={job.id}>
          <td><button type="button" className="row-link" onClick={() => onCandidates(job.id)}><strong>{job.title}</strong><small>{job.workModel} · {job.contract}{job.salary != null && <> · {formatBRL(job.salary)}</>}</small><small className="mobile-meta">{job.city !== job.workModel ? `${job.city} · ` : ''}Publicada em {formatDate(job.publishedAt)}</small></button></td>
          <td data-label="Local">{job.city !== job.workModel ? job.city : '—'}</td>
          <td data-label="Publicada em" className="tabular">{formatDate(job.publishedAt)}</td>
          <td><Chip tone={jobTone[job.status]}>{jobStatus[job.status]}</Chip></td>
          <td className="actions-cell"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Ações da vaga ${job.title}`}><MoreHorizontal /></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="min-w-48">
            <DropdownMenuItem onClick={() => onCandidates(job.id)}><UsersRound />Ver candidatos</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setEditor(job)}><Pencil />Editar vaga</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={job.status === 'encerrada'} aria-haspopup="dialog" onClick={() => setClosing(job)}><Ban />Encerrar vaga</DropdownMenuItem>
          </DropdownMenuContent></DropdownMenu></td>
        </tr>)}</tbody>
      </table>}
      {filtered.length === 0 && (jobs.length === 0
        ? <Empty title="Nenhuma vaga cadastrada" text="Publique a primeira vaga para os candidatos começarem a se inscrever." action={<Button onClick={() => setEditor(null)}><Plus />Nova vaga</Button>} />
        : <Empty title="Nenhuma vaga neste filtro" text="Troque o status ou a busca para ver outras vagas." />)}
    </div>
    {editor !== undefined && <JobDialog job={editor ?? undefined} onClose={() => setEditor(undefined)} onSave={onSaved} />}
    {closing && <ConfirmDialog onClose={() => setClosing(null)} action={{
      title: 'Encerrar vaga?',
      text: `“${closing.title}” deixa de aceitar inscrições e fica no histórico como encerrada.`,
      confirm: 'Encerrar vaga',
      busyLabel: 'Encerrando vaga…',
      destructive: true,
      onConfirm: () => onClosed(closing.id),
    }} />}
  </section>;
}

function JobDialog({ job, onClose, onSave }: { job?: Job; onClose: () => void; onSave: (input: JobInput) => Promise<JobSaveResult> }) {
  const [form, setForm] = useState({
    title: job?.title ?? '', city: job?.city ?? 'Erechim, RS', workModel: job?.workModel ?? 'Híbrido', contract: job?.contract ?? 'CLT',
    salary: job?.salary?.toFixed(2).replace('.', ',') ?? '',
    closesAt: job?.closesAt ?? '', description: job?.description ?? '',
    required: job?.requirements.required.join('\n') ?? '', desirable: job?.requirements.desirable.join('\n') ?? '', differential: job?.requirements.differential.join('\n') ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<JobInput | null>(null);
  const [campos, setCampos] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const savingEdit = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const salaryRef = useRef<HTMLInputElement>(null);
  const publishButton = useRef<HTMLButtonElement>(null);
  const returningToEditor = useRef(false);
  const isDraft = job?.status === 'rascunho';

  useLayoutEffect(() => {
    if (pending || !returningToEditor.current) return;
    returningToEditor.current = false;
    const invalidField = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalidField ?? publishButton.current)?.focus();
  }, [pending]);

  const returnToEditor = () => {
    returningToEditor.current = true;
    setPending(null);
  };

  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (savingEdit.current || pending) return;
    setCampos({});
    setError(null);
    const salary = parseSalary(form.salary);
    if (salary === undefined) {
      setCampos({ salario: 'Informe um valor de R$ 0,00 a R$ 9.999.999.999,99, com até duas casas decimais.' });
      salaryRef.current?.focus();
      return;
    }
    const publish = !job || (isDraft && (event.nativeEvent as SubmitEvent).submitter === publishButton.current);
    const input: JobInput = {
      id: job?.id,
      status: publish ? 'aberta' : job?.status,
      title: form.title,
      city: form.city,
      workModel: form.workModel as Job['workModel'],
      contract: form.contract as Job['contract'],
      salary,
      closesAt: form.closesAt || undefined,
      description: form.description,
      requirements: { required: lineList(form.required), desirable: lineList(form.desirable), differential: lineList(form.differential) },
    };
    if (publish) {
      setPending(input);
      return;
    }
    savingEdit.current = true;
    setSaving(true);
    try {
      const result = await onSave(input);
      if (result.ok) onClose();
      else {
        setCampos(result.campos ?? {});
        setError(result.message);
      }
    } catch (problem) {
      setError(messageOf(problem, 'Não conseguimos salvar a vaga agora. Tente novamente.'));
    } finally {
      savingEdit.current = false;
      setSaving(false);
    }
  };
  return <ConfirmDialog onClose={onClose} onCancel={pending ? returnToEditor : onClose} cancelLabel="Voltar à edição" saving={saving} action={pending ? {
    title: 'Publicar vaga?',
    text: `“${pending.title.trim()}” ficará visível no portal e passará a receber candidaturas.${pending.closesAt ? ` Inscrições até ${formatDate(pending.closesAt)}.` : ''}`,
    confirm: 'Publicar vaga',
    busyLabel: 'Publicando vaga…',
    onConfirm: async () => {
      const result = await onSave(pending);
      if (result.ok) return;
      if (!result.campos) throw new Error(result.message);
      setCampos(result.campos);
      setError(result.message);
      returnToEditor();
      return false;
    },
  } : undefined}>
    <DialogHeader><DialogTitle>{job ? 'Editar vaga' : 'Nova vaga'}</DialogTitle><DialogDescription>
      {isDraft ? 'Atualize o rascunho ou revise os dados para publicar.' : job ? 'Atualize os dados da vaga.' : 'Preencha os dados da vaga para revisar a publicação.'}
    </DialogDescription></DialogHeader>
    <form ref={formRef} onSubmit={submit} className="dialog-form">
      <fieldset disabled={saving}>
        {error && <FormError title="Não foi possível salvar a vaga" text={error} />}
        <Field label="Título da vaga" error={campos.titulo}><Input required aria-invalid={!!campos.titulo || undefined} value={form.title} onChange={(event) => update('title', event.target.value)} /></Field>
        <div className="field-row">
          <Field label="Cidade" error={campos.local}><Input required aria-invalid={!!campos.local || undefined} value={form.city} onChange={(event) => update('city', event.target.value)} /></Field>
          <Field label="Inscrições até" hint="Opcional" error={campos.prazo}><Input type="date" aria-invalid={!!campos.prazo || undefined} value={form.closesAt} onChange={(event) => update('closesAt', event.target.value)} /></Field>
          <Field label="Modalidade"><Select value={form.workModel} onValueChange={(value) => update('workModel', value)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="Presencial">Presencial</SelectItem><SelectItem value="Híbrido">Híbrido</SelectItem><SelectItem value="Remoto">Remoto</SelectItem></SelectContent></Select></Field>
          <Field label="Contrato"><Select value={form.contract} onValueChange={(value) => update('contract', value)}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="CLT">CLT</SelectItem><SelectItem value="Estágio">Estágio</SelectItem><SelectItem value="PJ">PJ</SelectItem><SelectItem value="Temporário">Temporário</SelectItem></SelectContent></Select></Field>
        </div>
        <Field label="Salário (R$)" hint="Opcional" error={campos.salario}><Input ref={salaryRef} inputMode="decimal" placeholder="Ex.: 3.500,00" aria-invalid={!!campos.salario || undefined} value={form.salary} onChange={(event) => update('salary', event.target.value)} /></Field>
        <Field label="Descrição" error={campos.descricao}><Textarea required aria-invalid={!!campos.descricao || undefined} value={form.description} onChange={(event) => update('description', event.target.value)} /></Field>
        <div className="note"><strong>A classificação dos requisitos importa.</strong>Ela influencia a triagem por IA, e os requisitos obrigatórios pesam mais.</div>
        <Field label="Requisitos obrigatórios" hint="Um requisito por linha" error={campos.requisitosObrigatorios}><Textarea aria-invalid={!!campos.requisitosObrigatorios || undefined} value={form.required} onChange={(event) => update('required', event.target.value)} aria-describedby="req-obrigatorios" /><small id="req-obrigatorios">Indispensável para a função, como experiência, formação e competências exigidas.</small></Field>
        <Field label="Requisitos desejáveis" hint="Um requisito por linha" error={campos.requisitosDesejaveis}><Textarea aria-invalid={!!campos.requisitosDesejaveis || undefined} value={form.desirable} onChange={(event) => update('desirable', event.target.value)} aria-describedby="req-desejaveis" /><small id="req-desejaveis">Bom ter, dá para aprender na prática.</small></Field>
        <Field label="Requisitos diferenciais" hint="Um requisito por linha" error={campos.requisitosDiferenciais}><Textarea aria-invalid={!!campos.requisitosDiferenciais || undefined} value={form.differential} onChange={(event) => update('differential', event.target.value)} aria-describedby="req-diferenciais" /><small id="req-diferenciais">Não é necessário, mas soma se o candidato tiver.</small></Field>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
        {job && <Button type="submit" variant={isDraft ? 'outline' : 'default'} disabled={saving}>{saving ? 'Salvando…' : isDraft ? 'Salvar rascunho' : 'Salvar alterações'}</Button>}
        {(!job || isDraft) && <Button ref={publishButton} type="submit" disabled={saving}>Revisar publicação</Button>}
      </DialogFooter>
    </form>
  </ConfirmDialog>;
}
