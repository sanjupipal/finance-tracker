package com.financetracker.ai.ingestion.service;

import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmResultDto;
import com.financetracker.ai.ingestion.service.StatementDtos.ConfirmStatementRequest;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementDetailDto;
import com.financetracker.ai.ingestion.service.StatementDtos.StatementSummaryDto;
import com.financetracker.ai.ingestion.service.StatementDtos.UpdateMetadataRequest;
import com.financetracker.ai.ingestion.service.StatementDtos.UpdateRowRequest;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** REST API for staged multi-step financial statement upload, editing, validation, and commit. */
@RestController
@RequestMapping("/api/v1/statements")
public class StatementImportController {

    private final StatementImportService service;

    public StatementImportController(StatementImportService service) {
        this.service = service;
    }

    @PostMapping("/upload")
    public ResponseEntity<StatementDetailDto> upload(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "password", required = false) String password,
            @RequestParam(value = "bankHint", required = false) String bankHint,
            @RequestParam(value = "kindHint", required = false) String kindHint,
            @RequestParam(value = "accountId", required = false) String accountId,
            @RequestParam(value = "allowOcr", defaultValue = "true") boolean allowOcr,
            @RequestParam(value = "allowAiFallback", defaultValue = "false") boolean allowAiFallback) throws Exception {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(service.uploadAndStage(file, password, bankHint, kindHint, accountId, allowOcr, allowAiFallback));
    }

    @GetMapping
    public ResponseEntity<List<StatementSummaryDto>> list() {
        return ResponseEntity.ok(service.listRecent());
    }

    @GetMapping("/{id}")
    public ResponseEntity<StatementDetailDto> detail(@PathVariable String id) {
        return ResponseEntity.ok(service.getDetail(id));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<StatementDetailDto> updateMetadata(
            @PathVariable String id,
            @Valid @RequestBody UpdateMetadataRequest req) {
        return ResponseEntity.ok(service.updateMetadata(id, req));
    }

    @PatchMapping("/{id}/rows/{rowId}")
    public ResponseEntity<StatementDetailDto> updateRow(
            @PathVariable String id,
            @PathVariable String rowId,
            @Valid @RequestBody UpdateRowRequest req) {
        return ResponseEntity.ok(service.updateRow(id, rowId, req));
    }

    @PostMapping("/{id}/confirm")
    public ResponseEntity<ConfirmResultDto> confirm(
            @PathVariable String id,
            @Valid @RequestBody(required = false) ConfirmStatementRequest req) {
        return ResponseEntity.ok(service.confirm(id, req));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.deleteImport(id);
        return ResponseEntity.noContent().build();
    }
}
