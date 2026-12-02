package com.rh.recrutamento.backend.documento.service;

import com.rh.recrutamento.backend.documento.entity.Documento.Tipo;
import com.rh.recrutamento.backend.vaga.entity.Vaga.TipoContrato;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

import static com.rh.recrutamento.backend.documento.entity.Documento.Tipo.*;

@Component
public class CatalogoDocumentos {

    private static final List<Tipo> LISTA_ATUAL = List.of(
        rg, cpf, ctps, titulo_eleitor, comprovante_residencia, comprovante_escolaridade,
        foto_3x4, pis_pasep, certidao_nascimento_casamento, dados_bancarios, certificado_reservista);

    // Proposta fixa para validação local enquanto a equipe aprova as listas de admissão.
    private static final Map<TipoContrato, List<Tipo>> PROPOSTA_POR_REGIME = Map.of(
        TipoContrato.clt, LISTA_ATUAL,
        TipoContrato.pj, List.of(rg, cpf, comprovante_cnpj, ato_constitutivo, dados_bancarios),
        TipoContrato.estagio, List.of(rg, cpf, comprovante_residencia, declaracao_matricula,
            termo_compromisso_estagio, dados_bancarios));

    private final boolean habilitado;

    public CatalogoDocumentos(@Value("${TEAMUP_DOCUMENTOS_POR_REGIME:false}") boolean habilitado) {
        this.habilitado = habilitado;
    }

    public List<Tipo> paraRegime(TipoContrato regime) {
        if (!habilitado || regime == null) {
            return LISTA_ATUAL;
        }
        return PROPOSTA_POR_REGIME.getOrDefault(regime, LISTA_ATUAL);
    }
}
