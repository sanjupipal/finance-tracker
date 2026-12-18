package com.financetracker.ai.service.me;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.financetracker.ai.dto.me.SessionDto;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.transaction.support.TransactionTemplate;

/** Exercises the real Spring Session JDBC store (SPRING_SESSION tables from Flyway V25) on PostgreSQL. */
class MeSessionServiceTest extends PostgreSQLTestSupport {

  private JdbcIndexedSessionRepository repository;
  private UserSecurityEventService events;
  private AnnotationConfigApplicationContext context;
  private MeSessionService service;
  private String userA;
  private String userB;

  @BeforeEach
  void setUp() {
    JdbcTemplate jdbc = jdbcTemplate();
    DataSource dataSource = jdbc.getDataSource();
    repository = new JdbcIndexedSessionRepository(jdbc,
        new TransactionTemplate(new DataSourceTransactionManager(dataSource)));
    events = mock(UserSecurityEventService.class);
    // A real context proves that the wildcard-typed ObjectProvider resolves the JDBC repository bean.
    context = new AnnotationConfigApplicationContext();
    context.registerBean(JdbcIndexedSessionRepository.class, () -> repository);
    context.registerBean(UserSecurityEventService.class, () -> events);
    context.registerBean(MeSessionService.class);
    context.refresh();
    service = context.getBean(MeSessionService.class);
    userA = "user-a-" + UUID.randomUUID();
    userB = "user-b-" + UUID.randomUUID();
  }

  @AfterEach
  void tearDown() {
    for (String user : List.of(userA, userB)) {
      repository.findByPrincipalName(user).keySet().forEach(repository::deleteById);
    }
    context.close();
  }

  private String newSession(String principal) {
    return save(repository, principal);
  }

  private static <S extends Session> String save(SessionRepository<S> store, String principal) {
    S session = store.createSession();
    session.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, principal);
    store.save(session);
    return session.getId();
  }

  @Test
  void listsOnlyTheCallersSessionsWithOpaqueHandlesAndCurrentFlag() {
    String current = newSession(userA);
    String other = newSession(userA);
    newSession(userB);

    List<SessionDto> list = service.list(userA, current);

    assertThat(list).hasSize(2);
    assertThat(list).filteredOn(SessionDto::current).hasSize(1);
    assertThat(list).extracting(SessionDto::id)
        .doesNotContain(current, other)
        .allMatch(id -> id.matches("[0-9a-f]{32}"));
    assertThat(list).filteredOn(SessionDto::current).extracting(SessionDto::id)
        .containsExactly(MeSessionService.handle(current));
    assertThat(list).allSatisfy(s -> assertThat(s.expiresAt()).isAfter(s.lastAccessAt()));
  }

  @Test
  void handleIsStableAndDiffersPerSession() {
    String id = UUID.randomUUID().toString();
    assertThat(MeSessionService.handle(id)).isEqualTo(MeSessionService.handle(id)).hasSize(32);
    assertThat(MeSessionService.handle(id)).isNotEqualTo(MeSessionService.handle(UUID.randomUUID().toString()));
  }

  @Test
  void revokesAnotherSessionOfTheCallerAndRecordsEvent() {
    String current = newSession(userA);
    String other = newSession(userA);

    service.revoke(userA, MeSessionService.handle(other), current);

    assertThat(repository.findById(other)).isNull();
    assertThat(repository.findById(current)).isNotNull();
    verify(events).record(userA, "SESSION_REVOKED", "SUCCESS");
  }

  @Test
  void cannotRevokeCurrentSession() {
    String current = newSession(userA);
    assertThatThrownBy(() -> service.revoke(userA, MeSessionService.handle(current), current))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.BAD_REQUEST);
    assertThat(repository.findById(current)).isNotNull();
  }

  @Test
  void anotherUsersHandleOrGarbageIsNotFoundAndNothingIsDeleted() {
    String current = newSession(userA);
    String foreign = newSession(userB);

    assertThatThrownBy(() -> service.revoke(userA, MeSessionService.handle(foreign), current))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.NOT_FOUND);
    assertThatThrownBy(() -> service.revoke(userA, foreign, current))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.NOT_FOUND);
    assertThatThrownBy(() -> service.revoke(userA, "deadbeef", current))
        .isInstanceOf(ApiException.class).extracting("httpStatus").isEqualTo(HttpStatus.NOT_FOUND);

    assertThat(repository.findById(foreign)).isNotNull();
    verify(events, never()).record(userA, "SESSION_REVOKED", "SUCCESS");
  }

  @Test
  void revokeOthersKeepsCurrentAndNeverTouchesOtherUsers() {
    String current = newSession(userA);
    String second = newSession(userA);
    String third = newSession(userA);
    String foreign = newSession(userB);

    int revoked = service.revokeOthers(userA, current);

    assertThat(revoked).isEqualTo(2);
    assertThat(repository.findById(current)).isNotNull();
    assertThat(repository.findById(second)).isNull();
    assertThat(repository.findById(third)).isNull();
    assertThat(repository.findById(foreign)).isNotNull();
  }
}
