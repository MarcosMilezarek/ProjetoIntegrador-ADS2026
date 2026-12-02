package com.rh.recrutamento.backend.documento.service;

import com.rh.recrutamento.backend.auth.dto.UsuarioLogado;
import com.rh.recrutamento.backend.candidatura.entity.Candidatura;
import com.rh.recrutamento.backend.candidatura.repository.CandidaturaRepository;
import com.rh.recrutamento.backend.comum.exception.AcessoNegadoException;
import com.rh.recrutamento.backend.comum.exception.ArquivoInvalidoException;
import com.rh.recrutamento.backend.comum.exception.RecursoNaoEncontradoException;
import com.rh.recrutamento.backend.comum.service.ArquivoStorage;
import com.rh.recrutamento.backend.documento.dto.response.DocumentoResponse;
import com.rh.recrutamento.backend.documento.dto.response.DocumentosDaCandidaturaResponse;
import com.rh.recrutamento.backend.documento.dto.response.TipoDocumentoResponse;
import com.rh.recrutamento.backend.documento.entity.Documento;
import com.rh.recrutamento.backend.documento.exception.DocumentoNaoPermitidoException;
import com.rh.recrutamento.backend.documento.mapper.DocumentoMapper;
import com.rh.recrutamento.backend.documento.repository.DocumentoRepository;
import com.rh.recrutamento.backend.notificacao.entity.Notificacao;
import com.rh.recrutamento.backend.notificacao.service.NotificacaoService;
import com.rh.recrutamento.backend.vaga.entity.Vaga.TipoContrato;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Documentos de contratacao (RF09), separados por candidato: o candidato ve so os seus (RN06);
 * o RH ve os dos candidatos das suas vagas (RN07); o administrador ve todos.
 */
@Service
@Transactional(readOnly = true)
public class DocumentoService {

    private static final String PASTA_ARQUIVOS = "documento";
    private static final String DOCUMENTOS_CANCELADOS = "Os documentos de uma candidatura cancelada ficam disponíveis apenas para consulta.";

    private final DocumentoRepository documentoRepository;
    private final CandidaturaRepository candidaturaRepository;
    private final DocumentoMapper documentoMapper;
    private final ArquivoStorage arquivoStorage;
    private final NotificacaoService notificacaoService;
    private final CatalogoDocumentos catalogoDocumentos;

    public DocumentoService(DocumentoRepository documentoRepository, CandidaturaRepository candidaturaRepository,
                            DocumentoMapper documentoMapper, ArquivoStorage arquivoStorage,
                            NotificacaoService notificacaoService, CatalogoDocumentos catalogoDocumentos) {
        this.documentoRepository = documentoRepository;
        this.candidaturaRepository = candidaturaRepository;
        this.documentoMapper = documentoMapper;
        this.arquivoStorage = arquivoStorage;
        this.notificacaoService = notificacaoService;
        this.catalogoDocumentos = catalogoDocumentos;
    }

    /** Tipos aceitos para o regime, na ordem de exibicao. */
    public List<TipoDocumentoResponse> listarTipos(TipoContrato regime) {
        return catalogoDocumentos.paraRegime(regime).stream().map(TipoDocumentoResponse::de).toList();
    }

    /**
     * Envia o documento de um tipo da lista. Se a candidatura ja tem um documento desse tipo,
     * o arquivo novo substitui o anterior (um por tipo).
     */
    @Transactional
    public DocumentoResponse enviar(Long candidaturaId, String tipo, MultipartFile arquivo, UsuarioLogado logado) {
        Candidatura candidatura = candidaturaRepository.buscarParaAlteracao(candidaturaId)
            .orElseThrow(() -> new RecursoNaoEncontradoException("Candidatura " + candidaturaId + " não encontrada."));
        if (!candidatura.getCandidato().getId().equals(logado.id())) {
            throw new AcessoNegadoException("Você só pode enviar documentos das suas próprias candidaturas.");
        }
        exigirDocumentosEditaveis(candidatura);
        if (candidatura.getStatus() != Candidatura.Status.aprovado
                && candidatura.getStatus() != Candidatura.Status.contratado) {
            throw new DocumentoNaoPermitidoException();
        }
        Documento.Tipo tipoDocumento = catalogoDocumentos.paraRegime(candidatura.getVaga().getTipoContrato()).stream()
            .filter(t -> t.name().equalsIgnoreCase(tipo == null ? "" : tipo.trim()))
            .findFirst()
            .orElseThrow(() -> new ArquivoInvalidoException(
                "Tipo de documento indisponível para esta candidatura. Atualize a página e confira a lista de envio."));
        Documento.Formato formato = Arrays.stream(Documento.Formato.values())
            .filter(f -> f.getContentType().equalsIgnoreCase(arquivo.getContentType()))
            .findFirst()
            .orElseThrow(() -> new ArquivoInvalidoException(
                "Aceitamos arquivos em PDF ou DOCX. Salve o seu documento em um desses formatos e envie novamente."));

        String nomeArmazenado = arquivoStorage.salvar(PASTA_ARQUIVOS, arquivo, formato.name());
        Optional<Documento> anterior = documentoRepository.findByCandidatura_IdAndTipo(candidaturaId, tipoDocumento);
        Documento documento;
        if (anterior.isPresent()) {
            documento = anterior.get();
            String arquivoAnterior = documento.getArquivoUrl();
            documento.substituirArquivo(formato, nomeArmazenado, arquivo.getSize());
            arquivoStorage.remover(PASTA_ARQUIVOS, arquivoAnterior);
        } else {
            documento = documentoRepository.save(
                new Documento(candidatura, tipoDocumento, formato, nomeArmazenado, arquivo.getSize()));
        }
        notificacaoService.notificar(candidatura.getVaga().getRh(), Notificacao.Tipo.candidatura, candidatura.getId(),
            "Documento recebido",
            candidatura.getCandidato().getNome() + " enviou " + tipoDocumento.getNome()
                + " para a vaga " + candidatura.getVaga().getTitulo() + ".");
        return documentoMapper.toResponse(documento);
    }

    /**
     * O RH aprova ou recusa um documento enviado (so o responsavel pela vaga, ou o administrador).
     * O candidato e avisado uma unica vez, quando a situacao realmente muda.
     */
    @Transactional
    public DocumentoResponse avaliar(Long id, Documento.Status resultado, UsuarioLogado logado) {
        Candidatura candidatura = candidaturaRepository.buscarParaRevisaoDeDocumento(id)
            .orElseThrow(() -> new RecursoNaoEncontradoException("Documento " + id + " não encontrado."));
        if (!logado.gerencia(candidatura.getVaga())) {
            throw new AcessoNegadoException("Esta vaga está sob responsabilidade de outro RH.");
        }
        exigirDocumentosEditaveis(candidatura);
        Documento documento = documentoRepository.findById(id)
            .orElseThrow(() -> new RecursoNaoEncontradoException("Documento " + id + " não encontrado."));
        if (documento.getStatus() != resultado) {
            documento.alterarStatus(resultado);
            String descricao = documento.nomeDoTipo() + " da vaga " + candidatura.getVaga().getTitulo();
            if (resultado == Documento.Status.aprovado) {
                notificacaoService.notificar(candidatura.getCandidato(), Notificacao.Tipo.candidatura, candidatura.getId(),
                    "Documento aprovado", "Seu documento " + descricao + " foi aprovado. Obrigado pelo envio!");
            } else {
                boolean aceitaReenvio = documento.getTipo() != null
                    && catalogoDocumentos.paraRegime(candidatura.getVaga().getTipoContrato()).contains(documento.getTipo());
                String titulo = aceitaReenvio ? "Precisamos de um novo envio" : "Documento recusado";
                String mensagem = "Não conseguimos aprovar o documento " + descricao + ".";
                if (aceitaReenvio) {
                    mensagem += " Envie uma nova versão na tela de Documentos para o RH analisar novamente.";
                }
                notificacaoService.notificar(candidatura.getCandidato(), Notificacao.Tipo.candidatura, candidatura.getId(),
                    titulo, mensagem);
            }
        }
        return documentoMapper.toResponse(documento);
    }

    /** Nomes dos documentos obrigatorios que ainda nao foram aprovados pelo RH (vazio = pode contratar). */
    public List<String> obrigatoriosNaoAprovados(Candidatura candidatura) {
        Set<Documento.Tipo> aprovados = documentoRepository.findByCandidatura_IdOrderByDataEnvioDesc(candidatura.getId()).stream()
            .filter(d -> d.getStatus() == Documento.Status.aprovado)
            .map(Documento::getTipo)
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
        return catalogoDocumentos.paraRegime(candidatura.getVaga().getTipoContrato()).stream()
            .filter(Documento.Tipo::isObrigatorio)
            .filter(t -> !aprovados.contains(t))
            .map(Documento.Tipo::getNome)
            .toList();
    }

    /** Enviados e pendentes de uma candidatura. Ve o dono, o RH da vaga e o administrador. */
    public DocumentosDaCandidaturaResponse situacao(Long candidaturaId, UsuarioLogado logado) {
        Candidatura candidatura = obterCandidatura(candidaturaId);
        verificarAcesso(candidatura, logado);

        List<Documento> enviados = documentoRepository.findByCandidatura_IdOrderByDataEnvioDesc(candidaturaId);
        Set<Documento.Tipo> tiposEnviados = enviados.stream()
            .map(Documento::getTipo)
            .filter(Objects::nonNull)
            .collect(Collectors.toSet());
        boolean somenteLeitura = candidatura.getStatus() == Candidatura.Status.cancelado;
        List<Documento.Tipo> permitidos = somenteLeitura ? List.of()
            : catalogoDocumentos.paraRegime(candidatura.getVaga().getTipoContrato());
        List<TipoDocumentoResponse> pendentes = permitidos.stream()
            .filter(t -> !tiposEnviados.contains(t))
            .map(TipoDocumentoResponse::de)
            .toList();
        List<Documento.Tipo> exigidos = permitidos.stream().filter(Documento.Tipo::isObrigatorio).toList();
        long enviadosExigidos = exigidos.stream().filter(tiposEnviados::contains).count();

        return new DocumentosDaCandidaturaResponse(candidatura.getId(), candidatura.getCandidato().getId(),
            candidatura.getCandidato().getNome(), candidatura.getVaga().getId(), candidatura.getVaga().getTitulo(),
            enviadosExigidos, exigidos.size(), enviados.stream().map(documentoMapper::toResponse).toList(),
            pendentes, permitidos.stream().map(TipoDocumentoResponse::de).toList(), somenteLeitura);
    }

    /** Lista conforme o papel; candidatoId (opcional) filtra os documentos de um candidato. */
    public List<DocumentoResponse> listar(Long candidatoId, UsuarioLogado logado) {
        if (logado.ehCandidato() && candidatoId != null && !candidatoId.equals(logado.id())) {
            throw new AcessoNegadoException("Você só pode ver os seus próprios documentos.");
        }
        List<Documento> documentos = switch (logado.perfil()) {
            case candidato -> documentoRepository.findByCandidatura_Candidato_IdOrderByDataEnvioDesc(logado.id());
            case rh -> documentoRepository.findByCandidatura_Vaga_Rh_IdOrderByDataEnvioDesc(logado.id());
            case administrador -> documentoRepository.findAllByOrderByDataEnvioDesc();
        };
        return documentos.stream()
            .filter(d -> candidatoId == null || d.getCandidatura().getCandidato().getId().equals(candidatoId))
            .map(documentoMapper::toResponse)
            .toList();
    }

    public DocumentoBaixado baixar(Long id, UsuarioLogado logado) {
        Documento documento = documentoRepository.findById(id)
            .orElseThrow(() -> new RecursoNaoEncontradoException("Documento " + id + " não encontrado."));
        verificarAcesso(documento.getCandidatura(), logado);
        return new DocumentoBaixado(
            documento.nomeDoTipo() + "." + documento.getFormato().name(),
            documento.getFormato().getContentType(),
            arquivoStorage.ler(PASTA_ARQUIVOS, documento.getArquivoUrl()));
    }

    private void exigirDocumentosEditaveis(Candidatura candidatura) {
        if (candidatura.getStatus() == Candidatura.Status.cancelado) {
            throw new DocumentoNaoPermitidoException(DOCUMENTOS_CANCELADOS);
        }
    }

    /** O dono da candidatura, o RH responsavel pela vaga ou o administrador. */
    private void verificarAcesso(Candidatura candidatura, UsuarioLogado logado) {
        if (!candidatura.getCandidato().getId().equals(logado.id()) && !logado.gerencia(candidatura.getVaga())) {
            throw new AcessoNegadoException("Você não tem acesso aos documentos desta candidatura.");
        }
    }

    private Candidatura obterCandidatura(Long id) {
        return candidaturaRepository.findById(id)
            .orElseThrow(() -> new RecursoNaoEncontradoException("Candidatura " + id + " não encontrada."));
    }

    /** Arquivo pronto para resposta HTTP. */
    public record DocumentoBaixado(String nome, String contentType, byte[] conteudo) {}
}
