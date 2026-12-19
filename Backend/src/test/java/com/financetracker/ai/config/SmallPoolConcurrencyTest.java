package com.financetracker.ai.config;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.dto.LoginRequest;
import com.financetracker.ai.dto.RegisterRequest;
import com.financetracker.ai.service.AdminUserService;
import com.financetracker.ai.service.AuthService;
import com.financetracker.ai.service.me.MeNotificationService;
import com.financetracker.ai.service.me.MePreferencesService;
import com.financetracker.ai.service.me.MeProfileService;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.IntConsumer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

/**
 * No request may need two pool connections at once: with more concurrent callers than pool slots,
 * every call must finish and every security event must be stored.
 */
@SpringBootTest(properties = {
        "spring.datasource.hikari.maximum-pool-size=3",
        "spring.datasource.hikari.connection-timeout=3000"
})
class SmallPoolConcurrencyTest extends PostgreSQLTestSupport {

    private static final int CALLERS = 9;
    private static final String PASSWORD = "Secret123";

    @Autowired AuthService authService;
    @Autowired MeProfileService profileService;
    @Autowired AdminUserService adminUserService;
    @Autowired MePreferencesService preferencesService;
    @Autowired MeNotificationService notificationService;

    private final List<String> ids = new ArrayList<>();
    private final List<String> emails = new ArrayList<>();

    @BeforeEach
    void createUsers() {
        for (int i = 0; i < CALLERS; i++) {
            String email = "pool-" + UUID.randomUUID() + "@example.com";
            emails.add(email);
            ids.add(authService.register(new RegisterRequest("Pool User", email, PASSWORD, PASSWORD)).id());
        }
    }

    @Test
    void concurrentLoginsDoNotExhaustThePool() throws Exception {
        runTogether(i -> authService.login(new LoginRequest(emails.get(i), PASSWORD)));
        assertThat(eventCount("LOGIN_SUCCESS")).isEqualTo(CALLERS);
    }

    @Test
    void concurrentProfileUpdatesDoNotExhaustThePool() throws Exception {
        runTogether(i -> profileService.updateName(ids.get(i), "Renamed " + i));
        assertThat(eventCount("PROFILE_UPDATED")).isEqualTo(CALLERS);
    }

    @Test
    void concurrentRoleChangesDoNotExhaustThePool() throws Exception {
        runTogether(i -> adminUserService.changeRole("acting-admin", ids.get(i), "ADMIN"));
        assertThat(eventCount("ROLE_CHANGED")).isEqualTo(CALLERS);
    }

    @Test
    void concurrentFirstSettingsReadsDoNotExhaustThePool() throws Exception {
        runTogether(i -> {
            preferencesService.get(ids.get(i));
            notificationService.list(ids.get(i));
        });
    }

    private int eventCount(String type) {
        String marks = String.join(",", ids.stream().map(id -> "?").toList());
        List<Object> args = new ArrayList<>(ids);
        args.add(type);
        return jdbcTemplate().queryForObject("SELECT COUNT(*) FROM user_security_events WHERE user_id IN ("
                + marks + ") AND event_type = ?", Integer.class, args.toArray());
    }

    private static void runTogether(IntConsumer call) throws Exception {
        ExecutorService threads = Executors.newFixedThreadPool(CALLERS);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<?>> results = new ArrayList<>();
            for (int i = 0; i < CALLERS; i++) {
                int index = i;
                results.add(threads.submit(() -> {
                    start.await();
                    call.accept(index);
                    return null;
                }));
            }
            start.countDown();
            for (Future<?> result : results) {
                result.get(60, TimeUnit.SECONDS);
            }
        } finally {
            threads.shutdownNow();
        }
    }
}
