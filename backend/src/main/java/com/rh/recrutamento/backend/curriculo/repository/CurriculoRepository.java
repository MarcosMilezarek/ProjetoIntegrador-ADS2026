package com.rh.recrutamento.backend.curriculo.repository;

import com.rh.recrutamento.backend.curriculo.entity.Curriculo;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface CurriculoRepository extends JpaRepository<Curriculo, Long> {

    boolean existsByUsuario_Id(Long usuarioId);

    Optional<Curriculo> findByUsuario_Id(Long usuarioId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Curriculo c where c.id = :id")
    Optional<Curriculo> buscarParaAlterarArquivo(Long id);
}
