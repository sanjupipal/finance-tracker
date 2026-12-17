package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.DuplicateCandidate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface DuplicateCandidateRepository extends JpaRepository<DuplicateCandidate, String> {
    List<DuplicateCandidate> findByStatusOrderByCreatedAtDesc(String status);
    long countByStatus(String status);

    /** Pending duplicate candidates whose primary transaction belongs to the given owner. */
    @org.springframework.data.jpa.repository.Query(
        "select count(d) from DuplicateCandidate d where d.status = :status and d.primaryTxId in "
            + "(select t.id from Transaction t where t.ownerUserId = :owner)")
    long countByStatusForOwner(@org.springframework.data.repository.query.Param("status") String status,
                               @org.springframework.data.repository.query.Param("owner") String owner);
}
