package com.rh.recrutamento.backend.integracao;

import com.rh.recrutamento.backend.usuario.entity.Usuario;
import com.rh.recrutamento.backend.usuario.repository.UsuarioRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static com.rh.recrutamento.backend.Autenticacao.comoCandidato;
import static com.rh.recrutamento.backend.Autenticacao.comoRh;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class VagaSalarioIntegracaoTest {

    private static final String VAGA = """
        {"titulo":"Vaga com salário opcional","descricao":"Descrição","modalidade":"remoto",
         "tipoContrato":"clt","status":"%s"%s}
        """;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UsuarioRepository usuarioRepository;

    @Test
    void salvaEditaListaEPermiteRemoverSalario() throws Exception {
        long rh = criarRh("fluxo");
        String rota = criarVaga(rh, VAGA.formatted("aberta", ",\"salario\":3500.75"));

        mockMvc.perform(get(rota).with(comoCandidato(5)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.salario").value(3500.75));
        mockMvc.perform(get("/vagas").with(comoRh(rh)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].salario").value(3500.75));

        alterarVaga(rh, rota, "aberta", "4200.25");
        mockMvc.perform(get("/vagas").with(comoCandidato(5)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[*].salario", hasItem(4200.25)));

        alterarVaga(rh, rota, "encerrada", "4200.25");
        mockMvc.perform(get(rota).with(comoRh(rh)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.salario").value(4200.25));

        alterarVaga(rh, rota, "encerrada", "null");
        mockMvc.perform(get(rota).with(comoRh(rh)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.salario").value(nullValue()));
    }

    @Test
    void aceitaVagaSemSalarioERejeitaMontantesInvalidos() throws Exception {
        long rh = criarRh("validacao");
        String rota = criarVaga(rh, VAGA.formatted("rascunho", ""));

        mockMvc.perform(get(rota).with(comoRh(rh)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.salario").value(nullValue()));

        for (String invalido : new String[]{"-0.01", "10.001", "10000000000.00"}) {
            String corpo = VAGA.formatted("rascunho", ",\"salario\":" + invalido);
            mockMvc.perform(post("/vagas").with(comoRh(rh)).contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.salario").exists());
            mockMvc.perform(put(rota).with(comoRh(rh)).contentType(MediaType.APPLICATION_JSON).content(corpo))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.campos.salario").exists());
        }

        alterarVaga(rh, rota, "rascunho", "0");
        mockMvc.perform(get(rota).with(comoRh(rh)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.salario").value(0.0));
    }

    private long criarRh(String identificador) {
        return usuarioRepository.save(new Usuario("RH salário", identificador + "@salario.test", "senha",
            Usuario.Perfil.rh, Usuario.Status.ativo)).getId();
    }

    private String criarVaga(long rh, String corpo) throws Exception {
        return mockMvc.perform(post("/vagas").with(comoRh(rh)).contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isCreated())
            .andReturn().getResponse().getHeader("Location");
    }

    private void alterarVaga(long rh, String rota, String status, String salario) throws Exception {
        String corpo = VAGA.formatted(status, ",\"salario\":" + salario);
        mockMvc.perform(put(rota).with(comoRh(rh)).contentType(MediaType.APPLICATION_JSON).content(corpo))
            .andExpect(status().isOk());
    }
}
