package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignRequest;
import com.example.backend.domain.integrations.widget.WidgetDesign;
import com.example.backend.domain.integrations.widget.WidgetDesignRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class WidgetDesignServiceTest {
    private final WidgetDesignRepository designs = mock(WidgetDesignRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final WidgetDesignService service = new WidgetDesignService(designs, users, JsonMapper.builder().build());

    private final User owner = user(Role.USER);
    private final User other = user(Role.USER);
    private final User admin = user(Role.ADMIN);
    private static final Map<String, Object> SETTINGS = Map.of("microGrid", Map.of("columns", 12, "rows", 12), "elements", List.of());

    private static User user(Role role) {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("u" + role);
        user.setRole(role);
        return user;
    }

    private WidgetDesign stored(boolean shared) {
        WidgetDesign design = WidgetDesign.builder().id(UUID.randomUUID()).ownerId(owner.getId()).name("CPU").shared(shared)
                .width(4).height(4).settings(SETTINGS).build();
        when(designs.findById(design.getId())).thenReturn(Optional.of(design));
        when(designs.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        return design;
    }

    @Test
    void savesADesignWithItsSizeKeptOnTheDashboardGrid() {
        when(designs.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var saved = service.create(owner, new WidgetDesignRequest(" Disks ", "", true, 40, 0, SETTINGS));
        assertEquals("Disks", saved.name());
        assertNull(saved.description());
        assertEquals(12, saved.width());
        assertEquals(1, saved.height());
        assertTrue(saved.mine());
    }

    @Test
    void rejectsWhatIsNotADesign() {
        assertThrows(IllegalArgumentException.class,
                () -> service.create(owner, new WidgetDesignRequest("x", null, false, 4, 4, Map.of("hello", 1))));
    }

    @Test
    void draftsAreVisibleToTheirOwnerOnly() {
        WidgetDesign draft = stored(false);
        assertEquals("CPU", service.get(owner, draft.getId()).name());
        assertThrows(ResourceNotFoundException.class, () -> service.get(other, draft.getId()));
    }

    @Test
    void sharedDesignsAreReadByEveryoneButChangedByTheOwnerOnly() {
        WidgetDesign shared = stored(true);
        var seen = service.get(other, shared.getId());
        assertFalse(seen.mine());
        assertThrows(AccessDeniedException.class,
                () -> service.update(other, shared.getId(), new WidgetDesignRequest("Mine now", null, true, 4, 4, SETTINGS)));
        assertThrows(AccessDeniedException.class, () -> service.delete(other, shared.getId()));
        service.delete(admin, shared.getId());
        verify(designs).delete(shared);
    }
}
