package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.HouseholdPreference;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HouseholdPreferenceRepository extends JpaRepository<HouseholdPreference, String> {}
