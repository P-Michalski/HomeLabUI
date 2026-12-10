package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignRequest;
import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignResponse;
import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignSummary;
import com.example.backend.domain.integrations.widget.WidgetDesign;
import com.example.backend.domain.integrations.widget.WidgetDesignRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Widget Studio's library: designs a user keeps without putting them on a dashboard (drafts), and designs shared with
 * everyone on this HomeLabUI. A design holds no credentials and no integration, only paths on one, so sharing it
 * gives nobody access to anything; whoever opens it picks their own integration.
 */
@Service
@RequiredArgsConstructor
public class WidgetDesignService {
    static final int MAX_DESIGNS_PER_USER = 200;
    /** A design is a few kilobytes; this keeps a pasted mistake from filling the database. */
    static final int MAX_SETTINGS_BYTES = 512 * 1024;

    private final WidgetDesignRepository designs;
    private final UserRepository users;
    private final JsonMapper jsonMapper;

    @Transactional(readOnly = true)
    public List<WidgetDesignSummary> list(User user) {
        Map<UUID, String> owners = new HashMap<>();
        return designs.findVisibleTo(user.getId()).stream()
                .map(design -> new WidgetDesignSummary(design.getId(), design.getName(), design.getDescription(), design.isShared(),
                        design.getOwnerId().equals(user.getId()), owners.computeIfAbsent(design.getOwnerId(), this::displayName),
                        design.getWidth(), design.getHeight(), count(design.getSettings(), "elements"),
                        Math.max(1, count(design.getSettings(), "dataSources")), design.getUpdatedAt()))
                .toList();
    }

    @Transactional(readOnly = true)
    public WidgetDesignResponse get(User user, UUID id) {
        return toResponse(visible(user, id), user);
    }

    @Transactional
    public WidgetDesignResponse create(User user, WidgetDesignRequest request) {
        if (designs.countByOwnerId(user.getId()) >= MAX_DESIGNS_PER_USER) {
            throw new IllegalStateException("You can keep at most " + MAX_DESIGNS_PER_USER + " designs. Delete some first.");
        }
        validate(request);
        WidgetDesign saved = designs.save(WidgetDesign.builder()
                .id(UUID.randomUUID())
                .ownerId(user.getId())
                .name(request.name().trim())
                .description(blankToNull(request.description()))
                .shared(request.shared())
                .width(size(request.width()))
                .height(size(request.height()))
                .settings(request.settings())
                .build());
        return toResponse(saved, user);
    }

    /** Only the owner changes a design; others open a copy. */
    @Transactional
    public WidgetDesignResponse update(User user, UUID id, WidgetDesignRequest request) {
        WidgetDesign design = visible(user, id);
        if (!design.getOwnerId().equals(user.getId())) {
            throw new AccessDeniedException("Only the person who saved this design can change it. Save a copy instead.");
        }
        validate(request);
        design.setName(request.name().trim());
        design.setDescription(blankToNull(request.description()));
        design.setShared(request.shared());
        design.setWidth(size(request.width()));
        design.setHeight(size(request.height()));
        design.setSettings(request.settings());
        design.setUpdatedAt(Instant.now());
        return toResponse(designs.save(design), user);
    }

    /** The owner deletes their design; an administrator may delete any shared one. */
    @Transactional
    public void delete(User user, UUID id) {
        WidgetDesign design = visible(user, id);
        if (!design.getOwnerId().equals(user.getId()) && user.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only the person who saved this design can delete it.");
        }
        designs.delete(design);
    }

    private WidgetDesign visible(User user, UUID id) {
        WidgetDesign design = designs.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Design " + id + " not found"));
        if (!design.isShared() && !design.getOwnerId().equals(user.getId())) {
            // Somebody else's draft: as if it did not exist.
            throw new ResourceNotFoundException("Design " + id + " not found");
        }
        return design;
    }

    private void validate(WidgetDesignRequest request) {
        if (request.name() == null || request.name().isBlank()) {
            throw new IllegalArgumentException("Give the design a name.");
        }
        Map<String, Object> settings = request.settings();
        if (settings == null || !(settings.get("elements") instanceof List<?>) || !(settings.get("microGrid") instanceof Map<?, ?>)) {
            throw new IllegalArgumentException("This is not a Widget Studio design.");
        }
        if (jsonMapper.writeValueAsBytes(settings).length > MAX_SETTINGS_BYTES) {
            throw new IllegalArgumentException("The design is too large.");
        }
    }

    private WidgetDesignResponse toResponse(WidgetDesign design, User user) {
        return new WidgetDesignResponse(design.getId(), design.getName(), design.getDescription(), design.isShared(),
                design.getOwnerId().equals(user.getId()), displayName(design.getOwnerId()), design.getWidth(), design.getHeight(),
                design.getSettings(), design.getUpdatedAt());
    }

    private static int count(Map<String, Object> settings, String key) {
        return settings != null && settings.get(key) instanceof List<?> list ? list.size() : 0;
    }

    /** Widgets are 1 to 12 tiles wide and high. */
    private static int size(int tiles) {
        return Math.max(1, Math.min(12, tiles));
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }

    private String displayName(UUID userId) {
        return users.findById(userId).map(user -> {
            String full = Stream.of(user.getFirstName(), user.getLastName()).filter(Objects::nonNull).filter(part -> !part.isBlank())
                    .collect(Collectors.joining(" "));
            return full.isBlank() ? user.getUsername() : full;
        }).orElse("?");
    }
}
