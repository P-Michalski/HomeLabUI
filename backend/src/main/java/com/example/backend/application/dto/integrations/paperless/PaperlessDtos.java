package com.example.backend.application.dto.integrations.paperless;

import java.util.List;

/** Response shapes for the Paperless-ngx widgets. Document contents are never included, only titles and labels. */
public final class PaperlessDtos {
    private PaperlessDtos() {
    }

    public record Overview(String version, long documents, long inbox, long tags, long correspondents, long documentTypes) {
    }

    public record Tag(String name, String color) {
    }

    /** One document. {@code created} is the document's own date; {@code added} when Paperless received it (seconds). */
    public record Document(long id, String title, String correspondent, String documentType, List<Tag> tags, String created,
                           Long added, Integer pages) {
    }

    /** A consumption task: a file being added, added, or that could not be added. {@code status} is Celery's (SUCCESS, FAILURE, ...). */
    public record Task(long id, String fileName, String status, String result, Long created, Long done, Long documentId) {
    }
}
