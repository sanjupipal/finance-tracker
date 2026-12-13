package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.UserPreference;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserPreferenceRepository extends JpaRepository<UserPreference, String> {}
