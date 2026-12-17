package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.CreditCard;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CreditCardRepository extends JpaRepository<CreditCard, String> {
    List<CreditCard> findAllByOrderByCreatedAtDesc();
    List<CreditCard> findByStatus(String status);

    List<CreditCard> findByOwnerUserIdOrderByCreatedAtDesc(String ownerUserId);
    List<CreditCard> findByOwnerUserIdAndStatus(String ownerUserId, String status);
    List<CreditCard> findByOwnerUserId(String ownerUserId);
}
