package com.rh.recrutamento.backend.integracao;

import com.rh.recrutamento.backend.auth.service.TokenService;
import com.rh.recrutamento.backend.candidatura.entity.Candidatura;
import com.rh.recrutamento.backend.candidatura.entity.HistoricoStatus;
import com.rh.recrutamento.backend.candidatura.repository.CandidaturaRepository;
import com.rh.recrutamento.backend.candidatura.repository.HistoricoStatusRepository;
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
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Instant;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Painel do RH ponta a ponta: candidato se inscreve, RH ve inscritos, muda a etapa e le o curriculo. */
@SpringBootTest
@AutoConfigureMockMvc
class PainelRhIntegracaoTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Autowired
    private VagaRepository vagaRepository;

    @Autowired
    private CandidaturaRepository candidaturaRepository;

    @Autowired
    private HistoricoStatusRepository historicoRepository;

    @Autowired
    private TokenService tokenService;

    @Test
    void fluxoDoProcessoSeletivo() throws Exception {
        Usuario rita = usuario("rita@painel.test", Usuario.Perfil.rh);
        Usuario paulo = usuario("paulo@painel.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@painel.test", Usuario.Perfil.candidato);
        Usuario bruno = usuario("bruno@painel.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaRepository.save(new Vaga(rita, "Backend Java", "Descricao", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));

        // sem curriculo nao se candidata (UC04)
        mockMvc.perform(post("/candidaturas").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"vagaId\":" + vaga.getId() + "}"))
            .andExpect(status().isConflict());

        mockMvc.perform(post("/curriculos").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"resumo\":\"Ana\"}"))
            .andExpect(status().isCreated());
        String inscricao = mockMvc.perform(post("/candidaturas").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"vagaId\":" + vaga.getId() + "}"))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.status").value("inscrito"))
            .andReturn().getResponse().getContentAsString();
        Integer candidaturaId = JsonPath.read(inscricao, "$.id");

        // RN01: segunda inscricao na mesma vaga
        mockMvc.perform(post("/candidaturas").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"vagaId\":" + vaga.getId() + "}"))
            .andExpect(status().isConflict());

        // inscritos: so a responsavel pela vaga
        mockMvc.perform(get("/vagas/" + vaga.getId() + "/candidaturas").header("Authorization", token(rita)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].candidatoNome").value(ana.getNome()));
        mockMvc.perform(get("/vagas/" + vaga.getId() + "/candidaturas").header("Authorization", token(paulo)))
            .andExpect(status().isForbidden());

        // curriculo do inscrito: a responsavel le; outro RH e outro candidato nao
        mockMvc.perform(get("/curriculos/usuario/" + ana.getId()).header("Authorization", token(rita)))
            .andExpect(status().isOk());
        mockMvc.perform(get("/curriculos/usuario/" + ana.getId()).header("Authorization", token(paulo)))
            .andExpect(status().isForbidden());
        mockMvc.perform(get("/curriculos/usuario/" + ana.getId()).header("Authorization", token(bruno)))
            .andExpect(status().isForbidden());

        // mudanca de etapa: outro RH nao consegue; a responsavel sim, e fica no historico
        String entrevista = "{\"status\":\"entrevista\",\"observacao\":\"Entrevista tecnica\"}";
        mockMvc.perform(put("/candidaturas/" + candidaturaId + "/status").header("Authorization", token(paulo))
                .contentType(MediaType.APPLICATION_JSON).content(entrevista))
            .andExpect(status().isForbidden());
        mockMvc.perform(put("/candidaturas/" + candidaturaId + "/status").header("Authorization", token(rita))
                .contentType(MediaType.APPLICATION_JSON).content(entrevista))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("entrevista"));

        assertThat(historicoRepository.findAll())
            .filteredOn(h -> h.getCandidatura().getId().equals(candidaturaId.longValue()))
            .extracting(HistoricoStatus::getStatusNovo)
            .containsExactly(Candidatura.Status.inscrito, Candidatura.Status.entrevista);

        // o candidato acompanha a propria candidatura; o outro candidato nao a ve
        mockMvc.perform(get("/candidaturas/minhas").header("Authorization", token(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].status").value("entrevista"));
        mockMvc.perform(get("/candidaturas/minhas").header("Authorization", token(bruno)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void cancelamentoExigeTitularEEtapaConfirmadaERetiraEntrevistaDaAgenda() throws Exception {
        Usuario rh = usuario("rh@cancelamento.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@cancelamento.test", Usuario.Perfil.candidato);
        Usuario bruno = usuario("bruno@cancelamento.test", Usuario.Perfil.candidato);
        Vaga vaga = vagaParaCancelamento(rh);
        Long id = candidaturaRepository.save(new Candidatura(ana, vaga)).getId();
        String rota = "/candidaturas/" + id;

        mockMvc.perform(put(rota + "/cancelamento")).andExpect(status().isUnauthorized());
        mockMvc.perform(cancelar(rh, id, "inscrito")).andExpect(status().isForbidden());
        mockMvc.perform(cancelar(bruno, id, "inscrito")).andExpect(status().isForbidden());
        mockMvc.perform(put(rota + "/cancelamento").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{}"))
            .andExpect(status().isBadRequest());

        mockMvc.perform(put(rota + "/entrevista").header("Authorization", token(rh))
                .contentType(MediaType.APPLICATION_JSON).content("""
                    {"dataHora":"%s"}
                    """.formatted(Instant.now().plusSeconds(86400))))
            .andExpect(status().isOk());
        mockMvc.perform(get("/agenda").header("Authorization", token(rh)))
            .andExpect(jsonPath("$[0].id").value(id));

        mockMvc.perform(cancelar(ana, id, "inscrito")).andExpect(status().isConflict());
        mockMvc.perform(cancelar(ana, id, "entrevista"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("cancelado"));
        mockMvc.perform(get("/agenda").header("Authorization", token(rh)))
            .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/candidaturas/minhas").header("Authorization", token(ana)))
            .andExpect(jsonPath("$[0].status").value("cancelado"));
        mockMvc.perform(get("/vagas/" + vaga.getId() + "/candidaturas").header("Authorization", token(rh)))
            .andExpect(jsonPath("$[0].status").value("cancelado"));

        mockMvc.perform(put(rota + "/status").header("Authorization", token(rh))
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"aprovado\"}"))
            .andExpect(status().isConflict());
        mockMvc.perform(put(rota + "/entrevista/presenca").header("Authorization", token(ana)))
            .andExpect(status().isConflict());
        mockMvc.perform(post("/curriculos").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"resumo\":\"Ana\"}"))
            .andExpect(status().isCreated());
        mockMvc.perform(post("/candidaturas").header("Authorization", token(ana))
                .contentType(MediaType.APPLICATION_JSON).content("{\"vagaId\":" + vaga.getId() + "}"))
            .andExpect(status().isConflict());

        assertThat(historicoRepository.findAll())
            .filteredOn(h -> h.getCandidatura().getId().equals(id) && h.getStatusNovo() == Candidatura.Status.cancelado)
            .singleElement().satisfies(h -> {
                assertThat(h.getUsuario().getId()).isEqualTo(ana.getId());
                assertThat(h.getStatusAnterior()).isEqualTo(Candidatura.Status.entrevista);
            });
    }

    @Test
    void cancelamentosConcorrentesGeramUmaMudancaEUmAvisoAoRh() throws Exception {
        Usuario rh = usuario("rh@cancelamento-concorrente.test", Usuario.Perfil.rh);
        Usuario ana = usuario("ana@cancelamento-concorrente.test", Usuario.Perfil.candidato);
        Long id = candidaturaRepository.save(new Candidatura(ana, vagaParaCancelamento(rh))).getId();
        var largada = new CountDownLatch(1);
        try (var threads = Executors.newFixedThreadPool(2)) {
            var primeiro = threads.submit(() -> cancelarAposLargada(ana, id, largada));
            var segundo = threads.submit(() -> cancelarAposLargada(ana, id, largada));
            largada.countDown();
            assertThat(primeiro.get(10, TimeUnit.SECONDS)).isEqualTo(200);
            assertThat(segundo.get(10, TimeUnit.SECONDS)).isEqualTo(200);
        }
        assertThat(historicoRepository.findAll())
            .filteredOn(h -> h.getCandidatura().getId().equals(id))
            .singleElement().satisfies(h -> assertThat(h.getStatusNovo()).isEqualTo(Candidatura.Status.cancelado));
        mockMvc.perform(get("/notificacoes").header("Authorization", token(rh)))
            .andExpect(jsonPath("$.length()").value(1))
            .andExpect(jsonPath("$[0].titulo").value("Candidatura cancelada"));
    }

    private int cancelarAposLargada(Usuario ana, Long id, CountDownLatch largada) throws Exception {
        assertThat(largada.await(5, TimeUnit.SECONDS)).isTrue();
        return mockMvc.perform(cancelar(ana, id, "inscrito")).andReturn().getResponse().getStatus();
    }

    private Vaga vagaParaCancelamento(Usuario rh) {
        return vagaRepository.save(new Vaga(rh, "Backend Java", "Descricao", null, null, null, null,
            Vaga.Modalidade.remoto, Vaga.TipoContrato.clt, Vaga.Status.aberta, null));
    }

    private MockHttpServletRequestBuilder cancelar(Usuario usuario, Long id, String statusEsperado) {
        return put("/candidaturas/" + id + "/cancelamento").header("Authorization", token(usuario))
            .contentType(MediaType.APPLICATION_JSON).content("{\"statusEsperado\":\"" + statusEsperado + "\"}");
    }

    private Usuario usuario(String email, Usuario.Perfil perfil) {
        return usuarioRepository.save(new Usuario(email.substring(0, email.indexOf('@')), email, "hash", perfil,
            Usuario.Status.ativo));
    }

    private String token(Usuario usuario) {
        return "Bearer " + tokenService.gerar(usuario);
    }
}
