package com.rh.recrutamento.backend.vaga.dto.request;

import com.rh.recrutamento.backend.vaga.entity.Vaga;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Entrada para cadastro de vaga (POST /vagas). O RH responsavel e quem esta logado (vem do token). */
public record VagaRequest(

    @NotBlank(message = "O título é obrigatório.")
    @Size(max = 150, message = "O título deve ter no máximo 150 caracteres.")
    String titulo,

    @NotBlank(message = "A descrição é obrigatória.")
    String descricao,

    /** Um requisito por linha. Indispensáveis para a função. */
    String requisitosObrigatorios,

    /** Um requisito por linha. Bom ter, aprendível na prática. */
    String requisitosDesejaveis,

    /** Um requisito por linha. Não é necessário, mas soma se existir. */
    String requisitosDiferenciais,

    @Size(max = 150, message = "O local deve ter no máximo 150 caracteres.")
    String local,

    @NotNull(message = "A modalidade é obrigatória.")
    Vaga.Modalidade modalidade,

    @NotNull(message = "O tipo de contratação é obrigatório.")
    Vaga.TipoContrato tipoContrato,

    /** Opcional: quando ausente a vaga é criada como rascunho. */
    Vaga.Status status,

    LocalDate prazo,

    @PositiveOrZero(message = "O salário deve ser maior ou igual a zero.")
    @Digits(integer = 10, fraction = 2, message = "O salário deve ter até 10 dígitos inteiros e 2 casas decimais.")
    BigDecimal salario
) {}
