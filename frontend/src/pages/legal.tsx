import { Brand, Glow } from '@/components/common';
import { LegalFooter, LegalLink, legalTitles } from '@/components/legal-links';
import type { LegalDocument } from '@/components/legal-links';
import { ThemeSwitch } from '@/components/theme';

const lgpd = 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm';
const marcoCivil = 'https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm';
const leiAntidiscriminacao = 'https://www.planalto.gov.br/ccivil_03/leis/l9029.htm';
const direitosAnpd = 'https://www.gov.br/anpd/pt-br/assuntos/titular-de-dados/direito-dos-titulares';
const agentesAnpd = 'https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-publica-guia-orientativo-sobre-agentes-de-tratamento-e-encarregado';
const legitimoInteresseAnpd = 'https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse';

function TermsContent() {
  return <>
    <section>
      <h2>O que o TeamUp oferece</h2>
      <p>O TeamUp é um projeto acadêmico de recrutamento digital. O portal reúne vagas, currículos, candidaturas e documentos de contratação. O painel permite que o RH publique vagas, avalie candidaturas, organize entrevistas e registre a contratação. A organização responsável pela vaga decide sobre a seleção e a eventual contratação.</p>
    </section>
    <section>
      <h2>Conta e responsabilidades do candidato</h2>
      <p>Use seus próprios dados, mantenha o currículo atualizado e guarde a senha em sigilo. Envie somente informações pertinentes à vaga e arquivos que você tenha autorização para compartilhar. Acompanhe suas candidaturas e envie documentos de contratação pela área indicada quando essa etapa estiver disponível.</p>
    </section>
    <section>
      <h2>Responsabilidades do RH</h2>
      <p>Publique informações fiéis sobre a vaga e o regime de contratação. Aplique critérios relacionados à função e conduza a seleção sem discriminação. Use os dados e documentos acessíveis no painel para as finalidades de recrutamento e contratação que justificam o acesso. Solicite somente a documentação necessária à etapa e ao regime. <a href={leiAntidiscriminacao}>Lei nº 9.029/1995</a>.</p>
    </section>
    <section>
      <h2>Uso da plataforma e decisões de seleção</h2>
      <p>Use a plataforma com a conta e as permissões atribuídas a você. São vedados a falsificação de dados, o acesso indevido a contas ou arquivos de terceiros e o uso de dados de candidatos para fins alheios ao processo seletivo. Quando habilitada, a análise automatizada do currículo auxilia a triagem. O RH decide se a candidatura avança e registra as mudanças de etapa. <a href={marcoCivil}>Marco Civil da Internet</a>.</p>
    </section>
    <section>
      <h2>Termos de Uso e privacidade</h2>
      <p>A confirmação solicitada no cadastro diz respeito às condições de uso do TeamUp. As finalidades, os acessos e as bases legais para tratamento de dados são tratados na <LegalLink document="politica-de-privacidade" />.</p>
    </section>
    <section className="legal-pending">
      <h2>Pendências antes da publicação</h2>
      <ul>
        <li>Identificar a pessoa ou organização responsável pelo TeamUp e informar um canal oficial de suporte.</li>
        <li>Definir o público elegível, incluindo o eventual acesso de adolescentes, a versão dos Termos e a data de vigência.</li>
        <li>Definir como comunicar atualizações e confirmar se o cadastro exigirá comprovante versionado de aceite. A confirmação atual é validada na tela, sem registro na API.</li>
      </ul>
    </section>
  </>;
}

function PrivacyContent() {
  return <>
    <section>
      <h2>Dados usados e suas finalidades</h2>
      <ul>
        <li><strong>Conta e autenticação.</strong> Nome, e-mail, senha, perfil e situação da conta são usados para identificar o usuário e controlar o acesso. A senha é armazenada no banco na forma de hash BCrypt.</li>
        <li><strong>Currículo e contato.</strong> O candidato pode informar data de nascimento, sexo, cidade, UF, telefone e perfil do LinkedIn, além de resumo, formação, experiências, competências e certificações. Também pode anexar um currículo em PDF. Essas informações compõem o perfil apresentado ao recrutador e permitem o contato no processo seletivo.</li>
        <li><strong>Candidatura e acompanhamento.</strong> São registrados a vaga, a data de inscrição, o status e seu histórico, os dados de agendamento e de presença na entrevista e as notificações do portal. A contratação, quando registrada no painel, gera um registro de funcionário.</li>
        <li><strong>Documentos de contratação.</strong> Na etapa de contratação, a plataforma recebe arquivos PDF ou DOCX e registra tipo, envio e resultado da conferência. A lista padrão inclui documentos de identificação, comprovantes e dados bancários. A instalação pode habilitar uma prévia em que a lista varia entre CLT, PJ e estágio, incluindo documentos empresariais ou acadêmicos conforme o regime. O catálogo e a necessidade de cada item estão pendentes de validação para publicação.</li>
        <li><strong>Localização.</strong> O currículo usa a cidade e a UF declaradas pelo candidato. A vaga exibe o local informado pelo RH. Nesta versão, esses locais são exibidos como texto, sem coleta de coordenadas pelo navegador nem cálculo de distância.</li>
      </ul>
    </section>
    <section>
      <h2>Quem usa os dados</h2>
      <p>O candidato consulta os próprios dados, atualiza o currículo, acompanha suas candidaturas e envia seus documentos. O RH responsável pela vaga pode consultar os dados de contato e o currículo dos inscritos em suas vagas, inclusive o PDF, e acessar os documentos de contratação vinculados à vaga. O perfil administrador tem acesso mais amplo na API e pode gerenciar contas.</p>
      <p>O TeamUp fornece os meios técnicos para manter a conta e operar os fluxos de recrutamento. A organização recrutadora decide como conduzir a seleção e a contratação. A identificação de quem exerce o papel de controlador ou operador em cada tratamento depende das decisões e responsabilidades efetivas de cada organização e está pendente de confirmação. <a href={agentesAnpd}>Orientação da ANPD sobre agentes de tratamento</a>.</p>
    </section>
    <section>
      <h2>Triagem de currículos</h2>
      <p>Quando a integração está configurada, o backend envia os requisitos e outros dados da vaga e os campos profissionais do currículo à API da OpenRouter, para obter uma nota de aderência e observações para o RH. O PDF e os campos específicos de identificação e contato ficam fora do envio. Informações pessoais inseridas em campos de texto livre podem acompanhar o conteúdo. O resultado é registrado para consulta no painel do RH, que decide sobre o andamento da seleção.</p>
    </section>
    <section>
      <h2>Armazenamento</h2>
      <p>Na integração com a API, os registros e metadados ficam no banco MySQL. Os arquivos ficam no diretório de uploads do servidor e são acessados por meio da API com verificação de permissões. O navegador guarda localmente o token e os dados básicos da sessão, além de preferências de tema, acessibilidade e visualização de vagas.</p>
      <p>Quando o portal é configurado em modo de demonstração, os dados simulados de suas telas ficam no armazenamento local do navegador. O PDF de demonstração fica disponível apenas na memória da página. O login e o cadastro continuam usando a API configurada.</p>
    </section>
    <section>
      <h2>Bases legais</h2>
      <p>A confirmação dos Termos diz respeito ao uso da plataforma. A Política de Privacidade informa como os dados são tratados. Os responsáveis devem confirmar a base legal aplicável a cada finalidade antes da publicação.</p>
      <ul>
        <li>Para conta e candidatura, a execução de contrato ou de procedimentos preliminares a pedido do titular pode se aplicar ao tratamento necessário para atender à solicitação (art. 7º, V).</li>
        <li>Para documentos exigidos por lei na contratação, é preciso identificar a obrigação legal ou regulatória e a quais documentos ela se aplica (art. 7º, II). Se houver tratamento de dados sensíveis, é necessário avaliar uma hipótese específica do art. 11.</li>
        <li>A triagem externa precisa de avaliação própria. Se for proposto legítimo interesse para dados não sensíveis, devem ser avaliados a finalidade, a necessidade, o impacto sobre o candidato e as salvaguardas (arts. 7º, IX, e 10). <a href={legitimoInteresseAnpd}>Guia da ANPD sobre legítimo interesse</a>.</li>
      </ul>
      <p><a href={lgpd}>Lei Geral de Proteção de Dados Pessoais (LGPD)</a>.</p>
    </section>
    <section>
      <h2>Direitos do titular</h2>
      <p>Você pode pedir ao controlador confirmação do tratamento, acesso, correção e informações sobre compartilhamento. Também pode pedir anonimização, bloqueio ou eliminação de dados excessivos ou tratados em desconformidade, além de exercer direitos como portabilidade e oposição nas hipóteses aplicáveis. Quando houver tratamento baseado em consentimento, você pode revogá-lo e solicitar a eliminação dos dados, observadas as exceções legais.</p>
      <p>O canal para solicitações deve ser definido antes da publicação. A ANPD orienta sobre os direitos e sobre como encaminhar uma petição após procurar o controlador. <a href={direitosAnpd}>Direitos dos titulares na ANPD</a>.</p>
    </section>
    <section className="legal-pending">
      <h2>Pendências antes da publicação</h2>
      <ul>
        <li>Identificar o controlador da plataforma e os papéis das organizações recrutadoras. Informar o canal de privacidade e o contato do encarregado, quando aplicável.</li>
        <li>Confirmar as bases legais por finalidade, a necessidade de cada dado e documento, os acessos administrativos e as regras aplicáveis caso haja usuários adolescentes.</li>
        <li>Definir prazos e critérios de retenção, descarte e atendimento de direitos, inclusive para candidaturas canceladas, arquivos, backups e registros técnicos.</li>
        <li>Confirmar hospedagem, fornecedores, destinatários da triagem, modelo em uso, eventuais transferências internacionais, medidas de proteção e a data de vigência.</li>
      </ul>
    </section>
  </>;
}

export function LegalPage({ document }: { document: LegalDocument }) {
  return <div className="auth-page">
    <Glow />
    <header className="glass-nav auth-nav"><Brand /><ThemeSwitch /></header>
    <main className="legal-main">
      <a className="legal-back" href={import.meta.env.BASE_URL}>Voltar ao TeamUp</a>
      <article className="glass-card legal-document" aria-labelledby="legal-title">
        <header>
          <h1 id="legal-title" className="display">{legalTitles[document]}</h1>
          <p>Minuta para revisão antes da publicação.</p>
        </header>
        {document === 'termos-de-uso' ? <TermsContent /> : <PrivacyContent />}
      </article>
    </main>
    <LegalFooter current={document} />
  </div>;
}
