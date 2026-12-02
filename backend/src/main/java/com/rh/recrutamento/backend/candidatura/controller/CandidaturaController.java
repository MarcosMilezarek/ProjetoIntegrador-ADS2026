package com.rh.recrutamento.backend.candidatura.controller;

import com.rh.recrutamento.backend.auth.dto.UsuarioLogado;
import com.rh.recrutamento.backend.candidatura.dto.request.CancelamentoCandidaturaRequest;
import com.rh.recrutamento.backend.candidatura.dto.request.CandidaturaRequest;
import com.rh.recrutamento.backend.candidatura.dto.request.EntrevistaRequest;
import com.rh.recrutamento.backend.candidatura.dto.request.StatusCandidaturaRequest;
import com.rh.recrutamento.backend.candidatura.dto.response.CandidaturaResponse;
import com.rh.recrutamento.backend.candidatura.dto.response.CandidaturaRhResponse;
import com.rh.recrutamento.backend.candidatura.entity.Candidatura;
import com.rh.recrutamento.backend.candidatura.service.CandidaturaService;
import com.rh.recrutamento.backend.funcionario.dto.response.FuncionarioResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
public class CandidaturaController {

    private final CandidaturaService candidaturaService;

    public CandidaturaController(CandidaturaService candidaturaService) {
        this.candidaturaService = candidaturaService;
    }

    @PostMapping("/candidaturas")
    public ResponseEntity<CandidaturaResponse> candidatar(@Valid @RequestBody CandidaturaRequest request,
                                                          @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidaturaService.candidatar(request, UsuarioLogado.de(jwt)));
    }

    @GetMapping("/candidaturas/minhas")
    public ResponseEntity<List<CandidaturaResponse>> listarMinhas(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.listarMinhas(UsuarioLogado.de(jwt)));
    }

    /** Portal do candidato: cancela a própria candidatura na etapa que confirmou. */
    @PutMapping("/candidaturas/{id}/cancelamento")
    public ResponseEntity<CandidaturaResponse> cancelar(@PathVariable Long id,
                                                        @Valid @RequestBody CancelamentoCandidaturaRequest request,
                                                        @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.cancelar(id, request.statusEsperado(), UsuarioLogado.de(jwt)));
    }

    /** Painel do RH: inscritos de uma vaga, com a triagem por IA. */
    @GetMapping("/vagas/{vagaId}/candidaturas")
    public ResponseEntity<List<CandidaturaRhResponse>> listarPorVaga(@PathVariable Long vagaId,
                                                                     @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.listarPorVaga(vagaId, UsuarioLogado.de(jwt)));
    }

    /** Candidaturas da vaga para consulta de documentos, inclusive após a contratação. */
    @GetMapping("/vagas/{vagaId}/documentos/candidaturas")
    public ResponseEntity<List<CandidaturaResponse>> listarParaDocumentos(@PathVariable Long vagaId,
                                                                          @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.listarParaDocumentos(vagaId, UsuarioLogado.de(jwt)));
    }

    /** Painel do RH: muda a etapa do candidato na vaga e registra no historico. */
    @PutMapping("/candidaturas/{id}/status")
    public ResponseEntity<CandidaturaResponse> alterarStatus(@PathVariable Long id,
                                                             @Valid @RequestBody StatusCandidaturaRequest request,
                                                             @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.alterarStatus(id, request, UsuarioLogado.de(jwt)));
    }

    /** Painel do RH: confirma a entrevista com data e hora; o candidato e avisado na hora. */
    @PutMapping("/candidaturas/{id}/entrevista")
    public ResponseEntity<CandidaturaResponse> agendarEntrevista(@PathVariable Long id,
                                                                 @Valid @RequestBody EntrevistaRequest request,
                                                                 @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.agendarEntrevista(id, request, UsuarioLogado.de(jwt)));
    }

    /** Portal do candidato: confirma presenca na entrevista marcada (so a propria). */
    @PutMapping("/candidaturas/{id}/entrevista/presenca")
    public ResponseEntity<CandidaturaResponse> confirmarPresenca(@PathVariable Long id,
                                                                 @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.confirmarPresenca(id, UsuarioLogado.de(jwt)));
    }

    /** Painel do RH: agenda de entrevistas. "status" (pendente ou confirmado) filtra pela presenca. */
    @GetMapping("/agenda")
    public ResponseEntity<List<CandidaturaResponse>> agenda(@RequestParam(required = false) Candidatura.Presenca status,
                                                            @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok(candidaturaService.agenda(status, UsuarioLogado.de(jwt)));
    }

    /** Painel do RH: contrata o candidato aprovado com todos os documentos aprovados e o torna funcionario. */
    @PostMapping("/candidaturas/{id}/contratar")
    public ResponseEntity<FuncionarioResponse> contratar(@PathVariable Long id, @AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.status(HttpStatus.CREATED).body(candidaturaService.contratar(id, UsuarioLogado.de(jwt)));
    }
}
