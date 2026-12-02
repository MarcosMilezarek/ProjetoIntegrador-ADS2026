package com.rh.recrutamento.backend.candidatura.dto.request;

import com.rh.recrutamento.backend.candidatura.entity.Candidatura;
import jakarta.validation.constraints.NotNull;

public record CancelamentoCandidaturaRequest(@NotNull Candidatura.Status statusEsperado) {}
