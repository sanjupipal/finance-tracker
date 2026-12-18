package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.NotificationPreference;
import com.financetracker.ai.domain.entity.User;
import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.domain.entity.UserSecurityEvent;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;

/** Loading this slice runs Hibernate ddl-auto=validate against the fully migrated (V26) schema. */
@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class PersonalSettingsEntityMappingTest extends PostgreSQLTestSupport {

    @Autowired
    private UserPreferenceRepository preferences;
    @Autowired
    private NotificationPreferenceRepository notifications;
    @Autowired
    private UserSecurityEventRepository events;
    @Autowired
    private UserRepository users;

    private String newUser() {
        User user = new User();
        user.setName("Mapping Test");
        user.setEmail(UUID.randomUUID() + "@example.test");
        user.setPasswordHash("x");
        user.setRole("USER");
        return users.saveAndFlush(user).getId();
    }

    @Test
    void perUserPreferencesPersistWithGeneratedIdAndDbDefaultsForLegacyColumns() {
        String userId = newUser();
        UserPreference saved = preferences.saveAndFlush(UserPreference.forUser(userId));

        assertThat(saved.getId()).hasSize(36).isNotEqualTo("DEFAULT");
        assertThat(preferences.findByUserId(userId)).isPresent();
        assertThat(preferences.findByUserId(UUID.randomUUID().toString())).isEmpty();
        assertThat(preferences.findById("DEFAULT")).isPresent();
        assertThat(preferences.findById("DEFAULT").get().getUserId()).isNull();
    }

    @Test
    void notificationQueriesSeparateTemplatesFromUserRows() {
        String userId = newUser();
        List<NotificationPreference> templates = notifications.findByUserIdIsNullOrderByCategoryAscAlertKeyAsc();
        assertThat(templates).hasSize(18);

        NotificationPreference copy = new NotificationPreference();
        copy.setId(UUID.randomUUID().toString());
        copy.setUserId(userId);
        copy.setAlertKey("LOW_BALANCE");
        copy.setCategory("FINANCIAL");
        copy.setLabel("Low");
        notifications.saveAndFlush(copy);

        assertThat(notifications.findByUserIdOrderByCategoryAscAlertKeyAsc(userId)).hasSize(1);
        assertThat(notifications.findByUserIdAndAlertKey(userId, "LOW_BALANCE")).isPresent();
        assertThat(notifications.findByUserIdAndAlertKey(userId, "LARGE_TRANSACTION")).isEmpty();
    }

    @Test
    void securityEventsReturnNewestFirstForOneUserOnly() throws InterruptedException {
        String userId = newUser();
        String other = newUser();
        events.saveAndFlush(new UserSecurityEvent(UUID.randomUUID().toString(), userId, "LOGIN_SUCCESS", "SUCCESS"));
        Thread.sleep(5);
        events.saveAndFlush(new UserSecurityEvent(UUID.randomUUID().toString(), userId, "LOGOUT", "SUCCESS"));
        events.saveAndFlush(new UserSecurityEvent(UUID.randomUUID().toString(), other, "LOGIN_FAILED", "FAILURE"));

        List<UserSecurityEvent> mine = events.findByUserIdOrderByCreatedAtDesc(userId, PageRequest.of(0, 50));
        assertThat(mine).extracting(UserSecurityEvent::getEventType).containsExactly("LOGOUT", "LOGIN_SUCCESS");
    }
}
