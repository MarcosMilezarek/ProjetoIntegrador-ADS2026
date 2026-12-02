package com.rh.recrutamento.backend.integracao;

import com.rh.recrutamento.backend.auth.dto.UsuarioLogado;
import com.rh.recrutamento.backend.auth.service.TokenService;
import com.rh.recrutamento.backend.curriculo.repository.CurriculoRepository;
import com.rh.recrutamento.backend.curriculo.service.CurriculoService;
import com.rh.recrutamento.backend.usuario.entity.Usuario;
import com.rh.recrutamento.backend.usuario.repository.UsuarioRepository;
import com.rh.recrutamento.backend.vaga.entity.Vaga;
import com.rh.recrutamento.backend.vaga.repository.VagaRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Fluxo real de cadastro de curriculo, sem mocks (repositorios e banco de verdade).
 * Regressao: antes o primeiro curriculo de um candidato quebrava com 500
 * (AssertionFailure "null identifier" ao salvar a entidade Candidato via merge).
 */
@SpringBootTest
@AutoConfigureMockMvc
class CurriculoIntegracaoTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private CurriculoRepository curriculoRepository;

    @Autowired
    private TokenService tokenService;

    @Autowired
    private CurriculoService curriculoService;

    @Autowired
    private VagaRepository vagaRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Value("${app.upload.dir}")
    private String uploadDir;

    @Test
    void deveCriarPrimeiroCurriculoDoCandidatoEDevolverDadosCompletos() throws Exception {
        Long usuarioId = novoCandidato("ana.integracao@teste.com");

        String corpo = """
            {
             "dataNascimento":"1998-04-12","sexo":"feminino","cidade":"Campinas","uf":"SP",
             "numeroContato":"19999990000","perfilLinkedin":"https://linkedin.com/in/ana",
             "competencias":"Java, SQL","certificacoes":"AWS Cloud Practitioner","resumo":"Resumo",
             "formacoes":[{"curso":"ADS","instituicao":"Fatec","dataInicio":"2020-02-01","dataTermino":"2023-12-15"}],
             "experiencias":[{"cargo":"Dev","empresa":"Acme","dataContratacao":"2023-01-10",
                              "dataDemissao":"2024-05-30","trabalhoAtual":true,"descricaoAtividades":"APIs"}]}
            """;

        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId)).contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.usuarioId").value(usuarioId))
            .andExpect(jsonPath("$.idade").isNumber())
            .andExpect(jsonPath("$.formacoes[0].instituicao").value("Fatec"))
            // trabalhoAtual = true: a data de demissao enviada e descartada
            .andExpect(jsonPath("$.experiencias[0].dataDemissao").doesNotExist());

        mockMvc.perform(get("/curriculos/usuario/" + usuarioId).header("Authorization", tokenDe(usuarioId)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.cidade").value("Campinas"))
            .andExpect(jsonPath("$.experiencias[0].trabalhoAtual").value(true));
    }

    @Test
    void deveRecusarSegundoCurriculoDoMesmoCandidato() throws Exception {
        Long usuarioId = novoCandidato("bruno.integracao@teste.com");
        String corpo = """
            {"resumo":"Primeiro"}
            """;

        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId)).contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isCreated());

        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId)).contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isConflict());
    }

    @Test
    void deveAnexarEBaixarOPdfDoCurriculo() throws Exception {
        Long usuarioId = novoCandidato("carla.integracao@teste.com");
        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {"resumo":"Com anexo"}
                    """))
            .andExpect(status().isCreated());
        Long id = idDoCurriculoDe(usuarioId);

        mockMvc.perform(multipart("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId))
                .file(new MockMultipartFile("arquivo", "carla.pdf", "application/pdf", "%PDF-1.4 conteudo".getBytes())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.arquivo.nomeOriginal").value("carla.pdf"));

        mockMvc.perform(get("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId)))
            .andExpect(status().isOk())
            .andExpect(content().bytes("%PDF-1.4 conteudo".getBytes()));
    }

    /** Regressao: substituir o PDF violava uk_arquivo_curriculo (insert antes do delete) e virava 500. */
    @Test
    void deveSubstituirOPdfJaAnexadoAoCurriculo() throws Exception {
        Long usuarioId = novoCandidato("elisa.integracao@teste.com");
        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {}
                    """))
            .andExpect(status().isCreated());
        Long id = idDoCurriculoDe(usuarioId);

        mockMvc.perform(multipart("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId))
                .file(new MockMultipartFile("arquivo", "v1.pdf", "application/pdf", "%PDF-1.4 versao 1".getBytes())))
            .andExpect(status().isOk());

        mockMvc.perform(multipart("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId))
                .file(new MockMultipartFile("arquivo", "v2.pdf", "application/pdf", "%PDF-1.4 versao 2".getBytes())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.arquivo.nomeOriginal").value("v2.pdf"));

        mockMvc.perform(get("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId)))
            .andExpect(status().isOk())
            .andExpect(content().bytes("%PDF-1.4 versao 2".getBytes()));
    }

    /** Regressao: rota inexistente caia no handler generico e respondia 500 em vez de 404. */
    @Test
    void deveResponder404ParaRotaInexistente() throws Exception {
        Long usuarioId = novoCandidato("fabio.integracao@teste.com");
        mockMvc.perform(get("/rota-que-nao-existe").header("Authorization", tokenDe(usuarioId)))
            .andExpect(status().isNotFound());
    }

    @Test
    void deveRecusarArquivoQueNaoEhPdf() throws Exception {
        Long usuarioId = novoCandidato("diego.integracao@teste.com");
        mockMvc.perform(post("/curriculos").header("Authorization", tokenDe(usuarioId))
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                    {}
                    """))
            .andExpect(status().isCreated());
        Long id = idDoCurriculoDe(usuarioId);

        mockMvc.perform(multipart("/curriculos/" + id + "/arquivo").header("Authorization", tokenDe(usuarioId))
                .file(new MockMultipartFile("arquivo", "foto.png", "image/png", "png".getBytes())))
            .andExpect(status().isBadRequest());
    }

    @Test
    void removeAnexoSemApagarCurriculoNemCandidaturaEPermiteNovoEnvio() throws Exception {
        Long usuarioId = novoCandidato("remocao.curriculo@teste.com");
        Long outroId = novoCandidato("outro.curriculo@teste.com");
        Usuario rh = usuarioRepository.save(new Usuario(
            "RH Teste", "rh.curriculo@teste.com", "hash", Usuario.Perfil.rh, Usuario.Status.ativo));
        Vaga vaga = abrirVaga(rh, "Primeira vaga");
        Vaga outraVaga = abrirVaga(rh, "Segunda vaga");
        String token = tokenDe(usuarioId);

        candidatar(vaga, token, 409);
        mockMvc.perform(post("/curriculos").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"resumo\":\"Experiência em Java\"}"))
            .andExpect(status().isCreated());
        Long id = idDoCurriculoDe(usuarioId);
        String rota = "/curriculos/" + id + "/arquivo";
        enviarPdf(rota, token, "original.pdf");
        candidatar(vaga, token, 201);
        Path arquivo = caminhoDoAnexo(usuarioId);
        assertThat(arquivo).exists();

        mockMvc.perform(get(rota).header("Authorization", tokenDe(rh.getId()))).andExpect(status().isOk());
        mockMvc.perform(delete(rota)).andExpect(status().isUnauthorized());
        mockMvc.perform(delete(rota).header("Authorization", tokenDe(outroId))).andExpect(status().isForbidden());
        mockMvc.perform(delete(rota).header("Authorization", tokenDe(rh.getId()))).andExpect(status().isForbidden());
        assertThat(arquivo).exists();

        mockMvc.perform(delete(rota).header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.arquivo").value(nullValue()))
            .andExpect(jsonPath("$.resumo").value("Experiência em Java"));
        assertThat(arquivo).doesNotExist();
        mockMvc.perform(delete(rota).header("Authorization", token)).andExpect(status().isOk());
        mockMvc.perform(get(rota).header("Authorization", token)).andExpect(status().isNotFound());
        mockMvc.perform(get("/curriculos/" + id).header("Authorization", tokenDe(rh.getId())))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.arquivo").value(nullValue()));
        mockMvc.perform(get("/candidaturas/minhas").header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].vagaId").value(vaga.getId()));

        candidatar(outraVaga, token, 201);
        enviarPdf(rota, token, "reenviado.pdf");
        mockMvc.perform(get(rota).header("Authorization", token))
            .andExpect(status().isOk()).andExpect(content().contentType(MediaType.APPLICATION_PDF));
    }

    @Test
    void rollbackDaRemocaoMantemPdfDisponivel() throws Exception {
        Long usuarioId = novoCandidato("rollback.curriculo@teste.com");
        String token = tokenDe(usuarioId);
        mockMvc.perform(post("/curriculos").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isCreated());
        Long id = idDoCurriculoDe(usuarioId);
        String rota = "/curriculos/" + id + "/arquivo";
        enviarPdf(rota, token, "rollback.pdf");
        Path arquivo = caminhoDoAnexo(usuarioId);

        new TransactionTemplate(transactionManager).executeWithoutResult(transacao -> {
            curriculoService.removerArquivo(id, new UsuarioLogado(usuarioId, Usuario.Perfil.candidato));
            curriculoRepository.flush();
            transacao.setRollbackOnly();
        });

        assertThat(arquivo).exists();
        mockMvc.perform(get(rota).header("Authorization", token)).andExpect(status().isOk());
    }

    private void enviarPdf(String rota, String token, String nome) throws Exception {
        mockMvc.perform(multipart(rota).file(new MockMultipartFile(
                "arquivo", nome, "application/pdf", "%PDF-1.4 teste".getBytes())).header("Authorization", token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.arquivo.nomeOriginal").value(nome));
    }

    private Path caminhoDoAnexo(Long usuarioId) {
        return new TransactionTemplate(transactionManager).execute(transacao -> {
            var curriculo = curriculoRepository.findByUsuario_Id(usuarioId).orElseThrow();
            return Path.of(uploadDir, "curriculo", curriculo.getArquivo().getNomeArmazenado());
        });
    }

    private Vaga abrirVaga(Usuario rh, String titulo) {
        return vagaRepository.save(new Vaga(rh, titulo, "Descrição", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
    }

    private void candidatar(Vaga vaga, String token, int codigo) throws Exception {
        mockMvc.perform(post("/candidaturas").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"vagaId\":" + vaga.getId() + "}"))
            .andExpect(status().is(codigo));
    }

    private String tokenDe(Long usuarioId) {
        return "Bearer " + tokenService.gerar(usuarioRepository.findById(usuarioId).orElseThrow());
    }

    private Long idDoCurriculoDe(Long usuarioId) {
        return curriculoRepository.findByUsuario_Id(usuarioId).orElseThrow().getId();
    }

    private Long novoCandidato(String email) {
        return usuarioRepository.save(new Usuario(
            "Candidato Teste", email, "hash", Usuario.Perfil.candidato, Usuario.Status.ativo)).getId();
    }
}
