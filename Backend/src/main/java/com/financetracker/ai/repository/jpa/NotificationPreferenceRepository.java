package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.NotificationPreference;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationPreferenceRepository extends JpaRepository<NotificationPreference, String> {
    List<NotificationPreference> findByUserIdOrderByCategoryAscAlertKeyAsc(String userId);
    Optional<NotificationPreference> findByUserIdAndAlertKey(String userId, String alertKey);
    List<NotificationPreference> findByUserIdIsNullOrderByCategoryAscAlertKeyAsc();
}
