package com.financetracker.ai.service.me;

import com.financetracker.ai.domain.entity.UserPreference;
import com.financetracker.ai.dto.me.PreferencesDto;
import com.financetracker.ai.dto.me.PreferencesPatch;
import com.financetracker.ai.repository.jpa.UserPreferenceRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Per-user display/regional preferences. The row is created lazily from entity defaults on first access
 * (never from another user's or the legacy global values). Creation runs in its own transaction so a
 * concurrent first read that loses the unique-key race can simply re-read the winner's row.
 */
@Service
public class MePreferencesService {

  private final UserPreferenceRepository repository;
  private final TransactionTemplate requiresNew;
  private final TransactionTemplate writeTx;

  public MePreferencesService(UserPreferenceRepository repository, PlatformTransactionManager txManager) {
    this.repository = repository;
    this.requiresNew = new TransactionTemplate(txManager);
    this.requiresNew.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    this.writeTx = new TransactionTemplate(txManager);
  }

  // No method-level @Transactional: the lazy row insert runs in its own REQUIRES_NEW transaction.
  // Nesting it inside an outer transaction holds one pool connection while waiting for a second,
  // which deadlocks a small pool under concurrent first access.
  public PreferencesDto get(String userId) {
    return PreferencesDto.of(loadOrCreate(userId));
  }

  public PreferencesDto patch(String userId, PreferencesPatch patch) {
    UserPreference ensured = loadOrCreate(userId);
    return writeTx.execute(status -> {
      UserPreference row = repository.findById(ensured.getId()).orElseThrow();
      PreferencesMapper.apply(patch, row);
      return PreferencesDto.of(repository.save(row));
    });
  }

  public PreferencesDto reset(String userId) {
    UserPreference ensured = loadOrCreate(userId);
    return writeTx.execute(status -> {
      UserPreference row = repository.findById(ensured.getId()).orElseThrow();
      PreferencesMapper.resetToDefaults(row);
      return PreferencesDto.of(repository.save(row));
    });
  }

  UserPreference loadOrCreate(String userId) {
    return repository.findByUserId(userId).orElseGet(() -> create(userId));
  }

  private UserPreference create(String userId) {
    try {
      requiresNew.executeWithoutResult(status -> repository.saveAndFlush(UserPreference.forUser(userId)));
    } catch (DataIntegrityViolationException raced) {
      // Lost the unique-key race: the winner's row is read below.
    }
    // Re-read so the first response carries the persisted (microsecond) timestamps like every later read.
    return repository.findByUserId(userId).orElseThrow(
        () -> new IllegalStateException("Preference row could not be created"));
  }
}
