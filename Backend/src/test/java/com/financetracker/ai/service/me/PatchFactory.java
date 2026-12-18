package com.financetracker.ai.service.me;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.dto.me.NotificationPreferencePatch;
import com.financetracker.ai.dto.me.PreferencesPatch;
import java.util.Map;

/** Builds sparse patch records from maps, mirroring how the JSON body is bound (unknown fields ignored). */
public final class PatchFactory {

  private static final ObjectMapper MAPPER = new ObjectMapper()
      .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

  private PatchFactory() {}

  public static PreferencesPatch prefs(Map<String, Object> fields) {
    return MAPPER.convertValue(fields, PreferencesPatch.class);
  }

  public static NotificationPreferencePatch notif(Map<String, Object> fields) {
    return MAPPER.convertValue(fields, NotificationPreferencePatch.class);
  }
}
