package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Bill;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface BillRepository extends JpaRepository<Bill, String> {
    List<Bill> findAllByOrderByNextDueDateAsc();

    List<Bill> findByOwnerUserIdOrderByNextDueDateAsc(String ownerUserId);
    List<Bill> findByOwnerUserId(String ownerUserId);
}
