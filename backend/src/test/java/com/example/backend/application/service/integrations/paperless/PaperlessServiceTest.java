package com.example.backend.application.service.integrations.paperless;

import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Document;
import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Tag;
import com.example.backend.application.dto.integrations.paperless.PaperlessDtos.Task;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Answer shapes copied from Paperless-ngx 3.4.2 in the test lab. */
class PaperlessServiceTest {
    @Test
    void namesTheCorrespondentTypeAndTagsAndLeavesOutTheContent() {
        Map<String, Object> raw = new HashMap<>(Map.of("id", 3, "title", "Car insurance policy 2027", "content", "Policy number PZ-0012345",
                "tags", List.of(1, 3, 99), "created", "2026-11-14", "created_date", "2026-11-14", "added", "2026-11-14T23:56:44.554671+01:00"));
        raw.put("correspondent", 2);
        raw.put("document_type", null);
        raw.put("page_count", null);

        Document document = PaperlessService.toDocuments(List.of(raw), Map.of(2L, "PZU"),
                Map.of(1L, new Tag("Inbox", "#d97706"), 3L, new Tag("Insurance", "#16a34a")), Map.of()).get(0);

        assertThat(document.title()).isEqualTo("Car insurance policy 2027");
        assertThat(document.correspondent()).isEqualTo("PZU");
        assertThat(document.documentType()).isNull();
        // A tag that was deleted meanwhile is skipped.
        assertThat(document.tags()).extracting(Tag::name).containsExactly("Inbox", "Insurance");
        assertThat(document.created()).isEqualTo("2026-11-14");
        assertThat(document.added()).isEqualTo(java.time.OffsetDateTime.parse("2026-11-14T23:56:44.554671+01:00").toEpochSecond());
        assertThat(document.toString()).doesNotContain("PZ-0012345");
    }

    @Test
    void listsFailedConsumptionFirstAndSkipsOtherTasks() {
        Map<String, Object> failed = new HashMap<>(Map.of("id", 6, "task_file_name", "scanner-error.pdf", "status", "FAILURE",
                "result", "scanner-error.pdf: Error occurred while consuming document scanner-error.pdf: InputFileError: ",
                "date_created", "2026-11-14T23:56:42.732672+01:00", "task_name", "consume_file"));
        failed.put("related_document", null);
        List<Task> tasks = PaperlessService.toTasks(List.of(
                Map.of("id", 5, "task_file_name", "router-warranty.txt", "status", "SUCCESS", "result", "Success. New document id 5 created",
                        "date_created", "2026-11-14T23:56:42.600986+01:00", "related_document", 5, "task_name", "consume_file"),
                failed,
                Map.of("id", 7, "status", "SUCCESS", "task_name", "train_classifier", "date_created", "2026-11-15T00:05:00+01:00")));

        assertThat(tasks).extracting(Task::id).containsExactly(6L, 5L);
        assertThat(tasks.get(0).documentId()).isNull();
        assertThat(tasks.get(1).documentId()).isEqualTo(5L);
    }

    @Test
    void readsTheTasksOfApiVersion10() {
        Map<String, Object> failed = Map.of("id", 6, "task_type", "consume_file", "status", "failure",
                "date_created", "2026-11-14T23:56:42.732672+01:00",
                "input_data", Map.of("filename", "scanner-error.pdf", "mime_type", "application/pdf"),
                "result_data", Map.of("error_type", "ConsumerError", "error_message", "scanner-error.pdf: InputFileError: ", "traceback", "File ..."),
                "related_document_ids", List.of());
        Map<String, Object> added = Map.of("id", 5, "task_type", "consume_file", "status", "success",
                "date_created", "2026-11-14T23:56:42.600986+01:00", "input_data", Map.of("filename", "router-warranty.txt"),
                "result_data", Map.of(), "related_document_ids", List.of(5));
        Map<String, Object> mail = Map.of("id", 11, "task_type", "mail_fetch", "status", "success", "date_created", "2026-11-15T00:12:00+01:00");

        List<Task> tasks = PaperlessService.toTasks(List.of(added, mail, failed));

        assertThat(tasks).extracting(Task::fileName).containsExactly("scanner-error.pdf", "router-warranty.txt");
        assertThat(tasks.get(0).status()).isEqualTo("FAILURE");
        assertThat(tasks.get(0).result()).isEqualTo("scanner-error.pdf: InputFileError:");
        assertThat(tasks.get(1).documentId()).isEqualTo(5L);
    }

    @Test
    void acceptsATokenWithItsPrefixAndChecksIds() {
        assertThat(PaperlessService.token("Token abc123 ")).isEqualTo("abc123");
        assertThat(PaperlessService.token("abc123")).isEqualTo("abc123");
        assertThat(PaperlessService.id("42")).isEqualTo(42L);
        assertThatThrownBy(() -> PaperlessService.id("1/../2")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> PaperlessService.id(-1)).isInstanceOf(IllegalStateException.class);
    }
}
