package com.rh.recrutamento.backend.integracao;

import com.rh.recrutamento.backend.auth.service.TokenService;
import com.rh.recrutamento.backend.candidatura.entity.Candidatura;
import com.rh.recrutamento.backend.candidatura.repository.CandidaturaRepository;
import com.rh.recrutamento.backend.usuario.entity.Usuario;
import com.rh.recrutamento.backend.usuario.repository.UsuarioRepository;
import com.rh.recrutamento.backend.vaga.entity.Vaga;
import com.rh.recrutamento.backend.vaga.repository.VagaRepository;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Documentos separados por candidato, com upload e download reais em disco. */
@SpringBootTest(properties = "TEAMUP_DOCUMENTOS_POR_REGIME=true")
@AutoConfigureMockMvc
class DocumentoIntegracaoTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private VagaRepository vagaRepository;

    @Autowired
    private CandidaturaRepository candidaturaRepository;

    @Autowired
    private TokenService tokenService;

    @Test
    void cadaCandidatoVeSoOsSeusEORhVeOsDasSuasVagas() throws Exception {
        Usuario rita = usuario("rita@documento.test", Usuario.Perfil.rh);
        Usuario paulo = usuario("paulo@documento.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@documento.test", Usuario.Perfil.candidato);
        Usuario bruno = usuario("bruno@documento.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rita, "Backend Java", "Descricao", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
        Candidatura daAna = candidatura(ana, vaga, Candidatura.Status.aprovado);
        Candidatura doBruno = candidatura(bruno, vaga, Candidatura.Status.entrevista);
        MockMultipartFile pdf = new MockMultipartFile("arquivo", "rg.pdf", "application/pdf", "%PDF-1.4 rg".getBytes());

        // RN03: so depois da aprovacao
        mockMvc.perform(multipart("/candidaturas/" + doBruno.getId() + "/documentos").file(pdf).param("tipo", "RG")
                .header("Authorization", token(bruno)))
            .andExpect(status().isConflict());
        // nao envia na candidatura de outra pessoa; RH nao envia
        mockMvc.perform(multipart("/candidaturas/" + daAna.getId() + "/documentos").file(pdf).param("tipo", "RG")
                .header("Authorization", token(bruno)))
            .andExpect(status().isForbidden());
        mockMvc.perform(multipart("/candidaturas/" + daAna.getId() + "/documentos").file(pdf).param("tipo", "RG")
                .header("Authorization", token(rita)))
            .andExpect(status().isForbidden());
        // sem o campo tipo: 400, nao 500
        mockMvc.perform(multipart("/candidaturas/" + daAna.getId() + "/documentos").file(pdf)
                .header("Authorization", token(ana)))
            .andExpect(status().isBadRequest());

        String enviado = mockMvc.perform(multipart("/candidaturas/" + daAna.getId() + "/documentos").file(pdf)
                .param("tipo", "RG").header("Authorization", token(ana)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.candidatoId").value(ana.getId()))
            .andReturn().getResponse().getContentAsString();
        Integer documentoId = JsonPath.read(enviado, "$.id");

        // candidato: so os proprios
        mockMvc.perform(get("/documentos").header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].tipo").value("RG"));
        mockMvc.perform(get("/documentos").header("Authorization", token(bruno)))
            .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/documentos").param("candidatoId", ana.getId().toString()).header("Authorization", token(bruno)))
            .andExpect(status().isForbidden());

        // RH: os documentos dos candidatos das suas vagas, por candidato
        mockMvc.perform(get("/documentos").param("candidatoId", ana.getId().toString()).header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].candidatoNome").value(ana.getNome()));
        mockMvc.perform(get("/documentos").header("Authorization", token(paulo)))
            .andExpect(jsonPath("$.length()").value(0));

        // download: dono e RH da vaga; outro candidato e outro RH nao
        mockMvc.perform(get("/documentos/" + documentoId + "/arquivo").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(content().bytes("%PDF-1.4 rg".getBytes()));
        mockMvc.perform(get("/documentos/" + documentoId + "/arquivo").header("Authorization", token(ana)))
            .andExpect(status().isOk());
        mockMvc.perform(get("/documentos/" + documentoId + "/arquivo").header("Authorization", token(bruno)))
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/documentos/" + documentoId + "/arquivo").header("Authorization", token(paulo)))
            .andExpect(status().isForbidden());
    }

    @Test
    void cancelamentoPreservaArquivoEPermissoesEInterrompeEnvioERevisao() throws Exception {
        Usuario rh = usuario("rh@documento-cancelado.test", Usuario.Perfil.rh);
        Usuario outroRh = usuario("outro-rh@documento-cancelado.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@documento-cancelado.test", Usuario.Perfil.candidato);
        Usuario bruno = usuario("bruno@documento-cancelado.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rh, "Backend Java", "Descricao", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
        Long id = candidatura(ana, vaga, Candidatura.Status.aprovado).getId();
        String rota = "/candidaturas/" + id;
        byte[] bytes = "%PDF-1.4 documento".getBytes();
        var pdf = new MockMultipartFile("arquivo", "rg.pdf", "application/pdf", bytes);
        String enviado = mockMvc.perform(multipart(rota + "/documentos").file(pdf).param("tipo", "RG")
                .header("Authorization", token(ana)))
            .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        Integer documentoId = JsonPath.read(enviado, "$.id");
        String documento = "/documentos/" + documentoId;

        mockMvc.perform(put(rota + "/cancelamento").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"statusEsperado\":\"aprovado\"}"))
            .andExpect(status().isOk());
        mockMvc.perform(multipart(rota + "/documentos").file(pdf).param("tipo", "RG")
                .header("Authorization", token(ana)))
            .andExpect(status().isConflict());
        mockMvc.perform(put(documento + "/aprovar").header("Authorization", token(rh)))
            .andExpect(status().isConflict());
        mockMvc.perform(post(rota + "/contratar").header("Authorization", token(rh)))
            .andExpect(status().isConflict());

        mockMvc.perform(get(rota + "/documentos").header("Authorization", token(ana)))
            .andExpect(jsonPath("$.somenteLeitura").value(true))
            .andExpect(jsonPath("$.pendentes.length()").value(0))
            .andExpect(jsonPath("$.totalExigidos").value(0))
            .andExpect(jsonPath("$.enviados[0].status").value("pendente"));
        for (Usuario permitido : new Usuario[]{ana, rh}) {
            mockMvc.perform(get(documento + "/arquivo").header("Authorization", token(permitido)))
                .andExpect(status().isOk()).andExpect(content().bytes(bytes));
        }
        for (Usuario proibido : new Usuario[]{bruno, outroRh}) {
            mockMvc.perform(get(documento + "/arquivo").header("Authorization", token(proibido)))
                .andExpect(status().isForbidden());
        }
    }

    @Test
    void tipoVemDaListaEOQuadroDeEnviadosEPendentesEOMesmoParaCandidatoERh() throws Exception {
        Usuario rita = usuario("rita@quadro.test", Usuario.Perfil.rh);
        Usuario paulo = usuario("paulo@quadro.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@quadro.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rita, "Backend Java", "Descricao", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
        Candidatura daAna = candidatura(ana, vaga, Candidatura.Status.aprovado);
        String envio = "/candidaturas/" + daAna.getId() + "/documentos";
        MockMultipartFile primeiro = new MockMultipartFile("arquivo", "cpf.pdf", "application/pdf", "%PDF-1.4 v1".getBytes());
        MockMultipartFile segundo = new MockMultipartFile("arquivo", "cpf.pdf", "application/pdf", "%PDF-1.4 v2".getBytes());

        mockMvc.perform(get("/documentos/tipos").header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].codigo").value("rg"))
            .andExpect(jsonPath("$[?(@.codigo == 'certificado_reservista')].obrigatorio").value(false));

        // texto livre fora da lista: 400
        mockMvc.perform(multipart(envio).file(primeiro).param("tipo", "Documento qualquer")
                .header("Authorization", token(ana)))
            .andExpect(status().isBadRequest());

        // antes de enviar: tudo pendente
        mockMvc.perform(get(envio).header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enviados.length()").value(0))
            .andExpect(jsonPath("$.enviadosExigidos").value(0))
            .andExpect(jsonPath("$.totalExigidos").value(10));

        mockMvc.perform(multipart(envio).file(primeiro).param("tipo", "cpf").header("Authorization", token(ana)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.tipo").value("CPF"))
            .andExpect(jsonPath("$.tipoCodigo").value("cpf"));
        // reenviar o mesmo tipo substitui: continua um so, com o arquivo novo
        String reenvio = mockMvc.perform(multipart(envio).file(segundo).param("tipo", "cpf")
                .header("Authorization", token(ana)))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        Integer documentoId = JsonPath.read(reenvio, "$.id");

        // o candidato e o RH da vaga veem o mesmo quadro
        for (Usuario quem : new Usuario[] {ana, rita}) {
            mockMvc.perform(get(envio).header("Authorization", token(quem)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enviados.length()").value(1))
                .andExpect(jsonPath("$.enviados[0].tipoCodigo").value("cpf"))
                .andExpect(jsonPath("$.enviadosExigidos").value(1))
                .andExpect(jsonPath("$.pendentes[?(@.codigo == 'cpf')]").isEmpty())
                .andExpect(jsonPath("$.pendentes.length()").value(10));
        }
        mockMvc.perform(get("/documentos/" + documentoId + "/arquivo").header("Authorization", token(rita)))
            .andExpect(content().bytes("%PDF-1.4 v2".getBytes()));
        // outro RH nao ve o quadro
        mockMvc.perform(get(envio).header("Authorization", token(paulo)))
            .andExpect(status().isForbidden());
    }

    @Test
    void mudarRegimePreservaArquivoEValidaEnvioEContratacaoPeloNovoRegime() throws Exception {
        Usuario rita = usuario("rita@regime.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@regime.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rita, "Vaga teste", "Descrição", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
        Candidatura inscricao = candidatura(ana, vaga, Candidatura.Status.aprovado);
        String raiz = "/candidaturas/" + inscricao.getId();
        String quadro = raiz + "/documentos";
        MockMultipartFile pdf = new MockMultipartFile("arquivo", "documento.pdf", "application/pdf", "%PDF-1.4 teste".getBytes());
        Integer ctpsId = enviar(quadro, "ctps", pdf, ana);
        aprovar(ctpsId, rita);

        vaga.atualizarDados(vaga.getTitulo(), vaga.getDescricao(), null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.pj, Vaga.Status.aberta, null);
        vagaRepository.save(vaga);

        mockMvc.perform(get(quadro).header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalExigidos").value(5))
            .andExpect(jsonPath("$.enviadosExigidos").value(0))
            .andExpect(jsonPath("$.enviados[0].tipoCodigo").value("ctps"))
            .andExpect(jsonPath("$.enviados[0].status").value("aprovado"))
            .andExpect(jsonPath("$.pendentes[?(@.codigo == 'ctps')]").isEmpty())
            .andExpect(jsonPath("$.tiposPermitidos[?(@.codigo == 'comprovante_cnpj')].obrigatorio").value(true));
        mockMvc.perform(multipart(quadro).file(pdf).param("tipo", "ctps").header("Authorization", token(ana)))
            .andExpect(status().isBadRequest());
        mockMvc.perform(get("/documentos/" + ctpsId + "/arquivo").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(content().bytes(pdf.getBytes()));

        for (String tipo : new String[] {"rg", "cpf", "comprovante_cnpj", "ato_constitutivo"}) {
            aprovar(enviar(quadro, tipo, pdf, ana), rita);
        }
        Integer dadosBancariosId = enviar(quadro, "dados_bancarios", pdf, ana);
        mockMvc.perform(post(raiz + "/contratar").header("Authorization", token(rita)))
            .andExpect(status().isConflict());
        aprovar(dadosBancariosId, rita);
        mockMvc.perform(post(raiz + "/contratar").header("Authorization", token(rita)))
            .andExpect(status().isCreated());
    }

    @Test
    void navegacaoPorVagaIncluiContratadosEIsolaDocumentosDaMesmaPessoa() throws Exception {
        Usuario rita = usuario("rita@navegacao-documentos.test", Usuario.Perfil.rh);
        Usuario paulo = usuario("paulo@navegacao-documentos.test", Usuario.Perfil.rh);
        Usuario admin = usuario("admin@navegacao-documentos.test", Usuario.Perfil.administrador);
        Usuario ana = usuario("ana@navegacao-documentos.test", Usuario.Perfil.candidato);
        Usuario bruno = usuario("bruno@navegacao-documentos.test", Usuario.Perfil.candidato);
        Vaga pj = vagaRepository.save(new Vaga(rita, "Analista", "Descrição", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.pj, Vaga.Status.encerrada, null));
        Vaga estagio = vagaRepository.save(new Vaga(paulo, "Analista", "Descrição", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.estagio, Vaga.Status.aberta, null));
        Candidatura anaPj = candidatura(ana, pj, Candidatura.Status.contratado);
        Candidatura brunoPj = candidatura(bruno, pj, Candidatura.Status.inscrito);
        Candidatura anaEstagio = candidatura(ana, estagio, Candidatura.Status.aprovado);
        String quadroPj = "/candidaturas/" + anaPj.getId() + "/documentos";
        String quadroEstagio = "/candidaturas/" + anaEstagio.getId() + "/documentos";
        MockMultipartFile pdf = new MockMultipartFile("arquivo", "documento.pdf", "application/pdf", "%PDF-1.4 teste".getBytes());
        Integer cnpj = enviar(quadroPj, "comprovante_cnpj", pdf, ana);
        Integer matricula = enviar(quadroEstagio, "declaracao_matricula", pdf, ana);

        String listaPj = "/vagas/" + pj.getId() + "/documentos/candidaturas";
        for (Usuario quem : new Usuario[] {rita, admin}) {
            mockMvc.perform(get(listaPj).header("Authorization", token(quem)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(anaPj.getId())).value("contratado"))
                .andExpect(jsonPath("$[?(@.id == %d)].status".formatted(brunoPj.getId())).value("inscrito"));
        }
        for (Usuario quem : new Usuario[] {paulo, ana}) {
            mockMvc.perform(get(listaPj).header("Authorization", token(quem))).andExpect(status().isForbidden());
        }
        mockMvc.perform(get("/vagas/" + pj.getId() + "/candidaturas").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].id").value(brunoPj.getId()));

        mockMvc.perform(get(quadroPj).header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enviados.length()").value(1))
            .andExpect(jsonPath("$.enviados[0].id").value(cnpj))
            .andExpect(jsonPath("$.totalExigidos").value(5));
        mockMvc.perform(get(quadroEstagio).header("Authorization", token(admin)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.enviados.length()").value(1))
            .andExpect(jsonPath("$.enviados[0].id").value(matricula))
            .andExpect(jsonPath("$.totalExigidos").value(6));
        mockMvc.perform(get(quadroEstagio).header("Authorization", token(rita))).andExpect(status().isForbidden());
        mockMvc.perform(get("/documentos/" + matricula + "/arquivo").header("Authorization", token(rita)))
            .andExpect(status().isForbidden());
        mockMvc.perform(put("/documentos/" + matricula + "/aprovar").header("Authorization", token(rita)))
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/documentos/" + cnpj + "/arquivo").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(content().bytes(pdf.getBytes()));
    }

    @Test
    void listaDeEstagioIncluiMatriculaETermoERejeitaTipoDePj() throws Exception {
        Usuario rita = usuario("rita@estagio.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@estagio.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rita, "Estágio", "Descrição", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.estagio, Vaga.Status.aberta, null));
        String quadro = "/candidaturas/" + candidatura(ana, vaga, Candidatura.Status.aprovado).getId() + "/documentos";
        MockMultipartFile pdf = new MockMultipartFile("arquivo", "documento.pdf", "application/pdf", "%PDF-1.4 teste".getBytes());

        mockMvc.perform(get("/documentos/tipos").param("tipoContrato", "estagio").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(6))
            .andExpect(jsonPath("$[?(@.codigo == 'termo_compromisso_estagio')].obrigatorio").value(true));
        mockMvc.perform(get(quadro).header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.pendentes[?(@.codigo == 'declaracao_matricula')].obrigatorio").value(true));
        mockMvc.perform(multipart(quadro).file(pdf).param("tipo", "comprovante_cnpj").header("Authorization", token(ana)))
            .andExpect(status().isBadRequest());
        enviar(quadro, "termo_compromisso_estagio", pdf, ana);
    }

    private Integer enviar(String quadro, String tipo, MockMultipartFile pdf, Usuario candidato) throws Exception {
        String resposta = mockMvc.perform(multipart(quadro).file(pdf).param("tipo", tipo)
                .header("Authorization", token(candidato)))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getContentAsString();
        return JsonPath.read(resposta, "$.id");
    }

    private void aprovar(Integer documentoId, Usuario rh) throws Exception {
        mockMvc.perform(put("/documentos/" + documentoId + "/aprovar").header("Authorization", token(rh)))
            .andExpect(status().isOk());
    }

    private Candidatura candidatura(Usuario candidato, Vaga vaga, Candidatura.Status status) {
        Candidatura candidatura = new Candidatura(candidato, vaga);
        candidatura.alterarStatus(status);
        return candidaturaRepository.save(candidatura);
    }

    private Usuario usuario(String email, Usuario.Perfil perfil) {
        return usuarioRepository.save(new Usuario(email.substring(0, email.indexOf('@')), email, "hash", perfil,
            Usuario.Status.ativo));
    }

    private String token(Usuario usuario) {
        return "Bearer " + tokenService.gerar(usuario);
    }
}
