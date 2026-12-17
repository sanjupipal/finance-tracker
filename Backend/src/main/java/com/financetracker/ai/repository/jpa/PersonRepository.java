package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Person;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PersonRepository extends JpaRepository<Person, String> {
    List<Person> findByActiveTrue();
    List<Person> findByOwnerUserId(String ownerUserId);
    boolean existsByIdAndOwnerUserId(String id, String ownerUserId);
}
