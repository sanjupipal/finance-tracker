package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Account;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountRepository extends JpaRepository<Account, String> {
    List<Account> findByPersonId(String personId);

    List<Account> findByOwnerUserId(String ownerUserId);
}
