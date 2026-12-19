package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.NotificationPreference;
import com.financetracker.ai.dto.me.NotificationPreferenceDto;
import com.financetracker.ai.dto.me.NotificationPreferencePatch;
import com.financetracker.ai.exception.ApiException;
import com.financetracker.ai.repository.jpa.NotificationPreferenceRepository;
import com.financetracker.ai.repository.jpa.UserRepository;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Per-user alert rules. Rows are copied lazily and idempotently from the template catalogue
 * ({@code user_id IS NULL}); FINANCIAL templates for everyone, SYSTEM templates only for ADMIN because they
 * describe admin-only features. Visibility is re-applied on every read and update so a demoted admin never
 * sees or edits SYSTEM rows left over from an earlier role.
 */
@Service
public class MeNotificationService {

  static final String CATEGORY_FINANCIAL = "FINANCIAL";
  static final String CATEGORY_SYSTEM = "SYSTEM";

  private static final Logger log = LoggerFactory.getLogger(MeNotificationService.class);

  private final NotificationPreferenceRepository repository;
  private final UserRepository userRepository;
  private final TransactionTemplate requiresNew;
  private final TransactionTemplate updateTx;

  public MeNotificationService(NotificationPreferenceRepository repository, UserRepository userRepository,
      PlatformTransactionManager txManager) {
    this.repository = repository;
    this.userRepository = userRepository;
    this.requiresNew = new TransactionTemplate(txManager);
    this.requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    this.updateTx = new TransactionTemplate(txManager);
  }

  // No method-level @Transactional here on purpose: visibleRows() inserts missing rules in a
  // REQUIRES_NEW transaction. Running that inside an outer transaction holds one pool connection
  // while waiting for a second, which deadlocks a small pool under concurrent first reads.
  public List<NotificationPreferenceDto> list(String userId) {
    return visibleRows(userId).stream().map(NotificationPreferenceDto::of).toList();
  }

  public NotificationPreferenceDto update(String userId, String alertKey, NotificationPreferencePatch patch) {
    // Rows are ensured first (own transactions), then the update runs in its own short transaction.
    NotificationPreference found = visibleRows(userId).stream()
        .filter(n -> n.getAlertKey().equals(alertKey)).findFirst()
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Notification rule not found"));
    return updateTx.execute(status -> {
      NotificationPreference row = repository.findById(found.getId()).orElseThrow(
          () -> new ApiException(HttpStatus.NOT_FOUND, "Notification rule not found"));
      if (patch.thresholdValue() != null && row.getThresholdValue() == null) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "This alert does not use a threshold");
      }
      if (patch.enabled() != null) row.setEnabled(patch.enabled());
      if (patch.thresholdValue() != null) row.setThresholdValue(patch.thresholdValue());
      if (patch.frequency() != null) row.setFrequency(patch.frequency());
      if (patch.inAppEnabled() != null) row.setInAppEnabled(patch.inAppEnabled());
      if (patch.emailEnabled() != null) row.setEmailEnabled(patch.emailEnabled());
      if (patch.quietHoursStart() != null) row.setQuietHoursStart(blankToNull(patch.quietHoursStart()));
      if (patch.quietHoursEnd() != null) row.setQuietHoursEnd(blankToNull(patch.quietHoursEnd()));
      row.setUpdatedAt(LocalDateTime.now().truncatedTo(ChronoUnit.MICROS));
      return NotificationPreferenceDto.of(repository.save(row));
    });
  }

  /** Creates any missing rows for the caller, then returns only the rows the caller's role may see. */
  List<NotificationPreference> visibleRows(String userId) {
    Set<String> categories = visibleCategories(userId);
    List<NotificationPreference> templates = repository.findByUserIdIsNullOrderByCategoryAscAlertKeyAsc();
    List<NotificationPreference> rows = repository.findByUserIdOrderByCategoryAscAlertKeyAsc(userId);
    Set<String> existing = new HashSet<>();
    rows.forEach(n -> existing.add(n.getAlertKey()));
    boolean created = false;
    for (NotificationPreference template : templates) {
      if (categories.contains(template.getCategory()) && !existing.contains(template.getAlertKey())) {
        insertQuietly(copyFor(userId, template));
        created = true;
      }
    }
    if (created) {
      rows = repository.findByUserIdOrderByCategoryAscAlertKeyAsc(userId);
    }
    return rows.stream().filter(n -> categories.contains(n.getCategory())).toList();
  }

  static Set<String> categoriesFor(String role) {
    return "ADMIN".equals(role) ? Set.of(CATEGORY_FINANCIAL, CATEGORY_SYSTEM) : Set.of(CATEGORY_FINANCIAL);
  }

  private Set<String> visibleCategories(String userId) {
    String role = userRepository.findById(userId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Account not found")).getRole();
    return categoriesFor(role);
  }

  private void insertQuietly(NotificationPreference row) {
    try {
      requiresNew.executeWithoutResult(status -> repository.saveAndFlush(row));
    } catch (DataIntegrityViolationException raced) {
      log.debug("Notification rule {} already created concurrently", row.getAlertKey());
    }
  }

  private static NotificationPreference copyFor(String userId, NotificationPreference t) {
    NotificationPreference n = new NotificationPreference();
    n.setId(UUID.randomUUID().toString());
    n.setUserId(userId);
    n.setAlertKey(t.getAlertKey());
    n.setCategory(t.getCategory());
    n.setLabel(t.getLabel());
    n.setDescription(t.getDescription());
    n.setEnabled(t.isEnabled());
    n.setThresholdValue(t.getThresholdValue());
    n.setFrequency(t.getFrequency());
    n.setInAppEnabled(t.isInAppEnabled());
    n.setEmailEnabled(t.isEmailEnabled());
    n.setQuietHoursStart(t.getQuietHoursStart());
    n.setQuietHoursEnd(t.getQuietHoursEnd());
    n.setUpdatedAt(LocalDateTime.now().truncatedTo(ChronoUnit.MICROS));
    return n;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value;
  }
}
