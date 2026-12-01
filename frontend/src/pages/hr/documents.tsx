import { useEffect, useState } from 'react';
import { Briefcase, ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Chip, Empty } from '@/components/common';
import { DocumentBoardView } from '@/components/documents';
import type { ReviewDocument } from '@/components/documents';
import { initials, messageOf } from '@/lib/helpers';
import type { HrDocumentsPath } from '@/lib/routes';
import { appStatus, appTone, jobStatus, jobTone } from '@/lib/status';
import { ResumeDialog } from '@/pages/hr/candidates';
import { portalService } from '@/services/portal-service';
import type { Candidate, CandidateDocument, Job } from '@/types/domain';

type DocumentActions = {
  reloadKey: number;
  onDownload: (doc: CandidateDocument) => Promise<void>;
  onReview: ReviewDocument;
};

export function HrDocumentsPage({ jobs, path, onNavigate, ...actions }: DocumentActions & {
  jobs: Job[];
  path: HrDocumentsPath;
  onNavigate: (path: HrDocumentsPath) => void;
}) {
  const openJobs = () => onNavigate({ jobId: '', applicationId: '' });
  const job = jobs.find((item) => item.id === path.jobId);

  if (job) return <JobDocuments key={job.id} job={job} applicationId={path.applicationId} onBack={openJobs}
    onSelect={(applicationId) => onNavigate({ jobId: job.id, applicationId })} {...actions} />;

  return <section className="hr-page">
    <div className="page-head"><div><h1 className="display">Documentos</h1><p>Selecione a vaga para consultar os documentos dos candidatos.</p></div></div>
    <div className="lineup">
      {path.jobId
        ? <Empty title="Vaga indisponível" text="Esta vaga não está na sua lista de vagas." action={<Button onClick={openJobs}>Voltar para vagas</Button>} />
        : jobs.length === 0
          ? <Empty title="Nenhuma vaga disponível" text="As vagas sob sua gestão aparecem aqui." />
          : jobs.map((item) => <button key={item.id} type="button" className="lineup-row" onClick={() => onNavigate({ jobId: item.id, applicationId: '' })}>
              <span className="person">
                <span className="doc-icon"><Briefcase aria-hidden="true" /></span>
                <span className="candidate-identity"><strong>{item.title}</strong><small>{[item.contract, item.city].filter(Boolean).join(' · ')}</small></span>
              </span>
              <span className="doc-candidate-meta items-center"><Chip tone={jobTone[item.status]}>{jobStatus[item.status]}</Chip><ChevronRight size={18} aria-hidden="true" /></span>
            </button>)}
    </div>
  </section>;
}

function JobDocuments({ job, applicationId, onBack, onSelect, reloadKey, ...actions }: DocumentActions & {
  job: Job;
  applicationId: string;
  onBack: () => void;
  onSelect: (applicationId: string) => void;
}) {
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    portalService.getCandidatesForDocuments(job.id)
      .then((items) => {
        if (current) {
          setCandidates(items);
          setError(null);
        }
      })
      .catch((problem) => { if (current) setError(messageOf(problem, 'Não foi possível carregar os candidatos desta vaga.')); });
    return () => { current = false; };
  }, [job.id, reloadKey, attempt]);

  const candidate = candidates?.find((item) => item.applicationId === applicationId);
  if (candidate && !error) return <CandidateDocuments key={candidate.applicationId} candidate={candidate} job={job}
    onBack={() => onSelect('')} reloadKey={reloadKey} {...actions} />;

  const retry = () => { setError(null); setCandidates(null); setAttempt((value) => value + 1); };
  let content;
  if (error) {
    content = <Empty title="Não foi possível carregar os candidatos" text={error} action={<Button variant="outline" onClick={retry}>Tentar novamente</Button>} />;
  } else if (candidates === null) {
    content = <p className="empty muted" role="status">Carregando candidatos…</p>;
  } else if (applicationId) {
    content = <Empty title="Candidatura indisponível" text="A candidatura solicitada não está vinculada a esta vaga." action={<Button variant="outline" onClick={() => onSelect('')}>Ver candidatos da vaga</Button>} />;
  } else if (candidates.length === 0) {
    content = <Empty title="Nenhum candidato vinculado" text="As pessoas inscritas nesta vaga aparecem aqui." />;
  } else {
    content = candidates.map((item) => <button key={item.applicationId} type="button" className="lineup-row" onClick={() => onSelect(item.applicationId)}>
      <span className="person">
        <span className="initials" aria-hidden="true">{initials(item.name)}</span>
        <span className="candidate-identity"><strong>{item.name}</strong><small>{item.email}</small></span>
      </span>
      <span className="doc-candidate-meta items-center"><Chip tone={appTone[item.status]}>{appStatus[item.status]}</Chip><ChevronRight size={18} aria-hidden="true" /></span>
    </button>);
  }
  return <section className="hr-page">
    <button type="button" className="back-link" onClick={onBack}><ChevronLeft />Vagas</button>
    <div className="page-head"><div><h1 className="display">{job.title}</h1><p>Candidatos da vaga{job.contract && ` · ${job.contract}`}</p></div></div>
    <div className="lineup">{content}</div>
  </section>;
}

function CandidateDocuments({ candidate, job, onBack, reloadKey, onDownload, onReview }: DocumentActions & {
  candidate: Candidate;
  job: Job;
  onBack: () => void;
}) {
  const [viewingResume, setViewingResume] = useState(false);

  return <section className="hr-page">
    <button type="button" className="back-link" onClick={onBack}><ChevronLeft />Candidatos da vaga</button>
    <div className="page-head">
      <div><h1 className="display">{candidate.name}</h1><p>{job.title}{job.contract && ` · ${job.contract}`}</p></div>
      <Chip tone={appTone[candidate.status]}>{appStatus[candidate.status]}</Chip>
    </div>
    <div className="stack">
      <section className="lineup" aria-label="Currículo geral do candidato">
        <div className="doc-row">
          <span className="doc-icon"><FileText aria-hidden="true" /></span>
          <div><strong>Currículo geral</strong><small>Currículo cadastrado no perfil do candidato.</small></div>
          <div className="doc-side"><Button variant="outline" onClick={() => setViewingResume(true)}>Ver currículo</Button></div>
        </div>
      </section>
      <DocumentBoardView applicationId={candidate.applicationId} reloadKey={reloadKey} title="Documentos de admissão" onDownload={onDownload} onReview={onReview} />
    </div>
    {viewingResume && <ResumeDialog candidate={candidate} onClose={() => setViewingResume(false)} />}
  </section>;
}
