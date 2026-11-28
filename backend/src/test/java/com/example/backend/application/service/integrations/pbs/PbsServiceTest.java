package com.example.backend.application.service.integrations.pbs;

import com.example.backend.application.dto.integrations.pbs.PbsDtos.BackupGroup;
import com.example.backend.application.dto.integrations.pbs.PbsDtos.Datastore;
import com.example.backend.application.dto.integrations.pbs.PbsDtos.Task;
import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PbsServiceTest {
    /** Shaped like the lab's PBS 4.2 answers. */
    @Test
    void datastoreUsageCarriesTheLastGarbageCollectionTime() {
        Datastore store = PbsService.toDatastore(Map.of("store", "lab", "total", 32_000_000_000L, "used", 2_000_000_000L,
                "avail", 30_000_000_000L, "estimated-full-date", 0,
                "gc-status", Map.of("upid", "UPID:045ebae4c905:00000023:091AFB70:00000008:6AF84BE3:garbage_collection:lab:root@pam:", "removed-bytes", 0)));

        assertEquals("lab", store.name());
        assertEquals(0x6AF84BE3L, store.lastGarbageCollection());
        assertNull(store.estimatedFull());
        assertNull(store.error());
    }

    @Test
    void groupsAndTasksAreRead() {
        BackupGroup group = PbsService.toGroup("lab", Map.of("backup-type", "host", "backup-id", "hl-tools-etc", "backup-count", 2,
                "last-backup", 1794657247, "owner", "admin@pbs"));
        Task task = PbsService.toTask(Map.of("worker_type", "backup", "worker_id", "lab\\x3ahost-hl\\x2dtools\\x2dstack",
                "user", "admin@pbs", "starttime", 1794657240, "endtime", 1794657247, "status", "OK"));

        assertEquals(2, group.snapshots());
        assertEquals(1794657247L, group.lastBackup());
        assertEquals("lab:host-hl-tools-stack", task.target());
        assertFalse(PbsService.failed(task));
        assertTrue(PbsService.failed(new Task("backup", "x", "u", 1L, 2L, "connection error")));
        assertFalse(PbsService.failed(new Task("verify", "x", "u", 1L, 2L, "WARNINGS: 2")));
        assertFalse(PbsService.failed(new Task("verify", "x", "u", 1L, null, null)));
    }

    @Test
    void onlyKnownTasksOnPlainDatastoreNamesAreStarted() {
        PbsService service = new PbsService(null);

        assertThrows(IllegalStateException.class, () -> service.runDatastoreTask(null, "delete", "lab"));
        assertThrows(IllegalStateException.class, () -> service.runDatastoreTask(null, "gc", "../../access"));
        assertThrows(IllegalStateException.class, () -> service.runDatastoreTask(null, "verify", null));
    }
}
