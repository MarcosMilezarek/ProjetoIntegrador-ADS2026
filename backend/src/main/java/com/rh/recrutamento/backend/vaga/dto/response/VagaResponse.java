package com.rh.recrutamento.backend.vaga.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** Saída de vaga. */
public record VagaResponse(
    Long id,
    Long rhId,
    String titulo,
    String descricao,
    String requisitosObrigatorios,
    String requisitosDesejaveis,
    String requisitosDiferenciais,
    String local,
    String modalidade,
    String tipoContrato,
    String status,
    LocalDate prazo,
    BigDecimal salario,
    LocalDateTime criadoEm,
    LocalDateTime atualizadoEm
) {}
