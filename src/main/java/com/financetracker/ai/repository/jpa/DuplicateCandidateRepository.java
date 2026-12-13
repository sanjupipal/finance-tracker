package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.DuplicateCandidate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface DuplicateCandidateRepository extends JpaRepository<DuplicateCandidate, String> {
    List<DuplicateCandidate> findByStatusOrderByCreatedAtDesc(String status);
    long countByStatus(String status);
}
