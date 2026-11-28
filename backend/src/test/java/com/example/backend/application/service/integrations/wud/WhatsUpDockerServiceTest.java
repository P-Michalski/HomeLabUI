package com.example.backend.application.service.integrations.wud;

import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Container;
import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class WhatsUpDockerServiceTest {

    @Test
    void containersWithUpdatesComeFirstAndReadTheNewVersion() {
        List<Container> containers = WhatsUpDockerService.toContainers(List.of(
                Map.of("name", "a", "status", "running", "updateAvailable", false, "image", Map.of("name", "x", "tag", Map.of("value", "1"))),
                Map.of("name", "z", "status", "running", "updateAvailable", true, "image", Map.of("name", "y", "tag", Map.of("value", "1.25")),
                        "updateKind", Map.of("kind", "tag", "remoteValue", "1.31", "semverDiff", "minor"))));

        assertEquals("z", containers.get(0).name());
        assertEquals("1.25", containers.get(0).current());
        assertEquals("1.31", containers.get(0).available());
        assertEquals("minor", containers.get(0).difference());
        assertNull(containers.get(1).available());
    }

    @Test
    void displayNameIsPreferredAndErrorsAreRead() {
        Container container = WhatsUpDockerService.toContainers(List.of(Map.of("name", "raw", "displayName", "Nice", "error", Map.of("message", "No tag")))).get(0);

        assertEquals("Nice", container.name());
        assertEquals("No tag", container.error());
    }

    @Test
    void overviewCountsUpdates() {
        Overview overview = WhatsUpDockerService.toOverview("9.8", List.of(
                new Container("a", "x", "running", "1", true, "tag", "2", "major", null, null, "a1", null),
                new Container("b", "y", "exited", "1", false, null, null, null, null, null, "b1", null)), 1, 2);

        assertEquals(2, overview.containers());
        assertEquals(1, overview.running());
        assertEquals(1, overview.updates());
        assertEquals(2, overview.triggers());
    }

    @Test
    void picksTheDockerTriggerTheContainerMayUse() {
        List<Map<String, Object>> triggers = List.of(Map.of("id", "ntfy.phone", "type", "ntfy", "name", "phone"),
                Map.of("id", "docker.local", "type", "docker", "name", "local"),
                Map.of("id", "dockercompose.stack", "type", "dockercompose", "name", "stack"));

        org.assertj.core.api.Assertions.assertThat(WhatsUpDockerService.updateTrigger(Map.of("name", "web"), triggers)).isEqualTo("docker.local");
        org.assertj.core.api.Assertions.assertThat(WhatsUpDockerService.updateTrigger(Map.of("name", "db", "triggerExclude", "docker.local"), triggers))
                .isEqualTo("dockercompose.stack");
        org.assertj.core.api.Assertions.assertThat(WhatsUpDockerService.updateTrigger(Map.of("name", "x", "triggerInclude", "ntfy.phone:major"), triggers)).isNull();
        org.assertj.core.api.Assertions.assertThat(WhatsUpDockerService.updateTrigger(Map.of("name", "web"), List.of(Map.of("id", "ntfy.phone", "type", "ntfy")))).isNull();
    }

    @Test
    void refusesContainerIdsThatAreNotIds() {
        WhatsUpDockerService service = new WhatsUpDockerService(null);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> service.update(null, "../../app", "docker.local")).hasMessageContaining("not a container ID");
    }
}
