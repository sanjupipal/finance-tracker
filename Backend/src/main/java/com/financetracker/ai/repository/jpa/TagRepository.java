package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.Tag;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface TagRepository extends JpaRepository<Tag, String> {
    Optional<Tag> findBySlug(String slug);
    List<Tag> findAllByOrderByDisplayNameAsc();
}
