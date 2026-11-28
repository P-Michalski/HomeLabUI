package com.example.backend.application.service.backup;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.backup.BackupDocument.*;
import com.example.backend.application.service.integrations.BoardHistoryService;
import com.example.backend.application.service.integrations.IntegrationService;
import com.example.backend.application.service.plugins.PluginRegistry;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRepository;
import com.example.backend.domain.automations.AutomationTrigger;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.permissions.IntegrationPermission;
import com.example.backend.domain.integrations.permissions.IntegrationPermissionRepository;
import com.example.backend.domain.integrations.widget.*;
import com.example.backend.domain.notifications.*;
import com.example.backend.domain.plugins.IntegrationPlugin;
import com.example.backend.domain.plugins.IntegrationPluginRepository;
import com.example.backend.domain.user.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.JacksonException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.ZonedDateTime;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Backs up and restores the app's configuration (see {@link BackupDocument}).
 * <p>
 * A restore matches what already exists by name (accounts by user name or e-mail, integrations by name and type,
 * boards and automations by owner and name) and maps the backup's IDs to the IDs here, also inside widget settings
 * and automations. In "merge" mode existing things are kept; in "replace" mode they take the backup's values. The
 * restoring administrator's own account is never changed. A preview runs the same restore in a transaction that is
 * rolled back, so it reports exactly what a restore would do.
 */
@Service
@RequiredArgsConstructor
public class ConfigBackupService {
    static final int MAX_BYTES = 20 * 1024 * 1024;

    private final IntegrationPluginRepository plugins;
    private final PluginRegistry pluginRegistry;
    private final IntegrationRepository integrations;
    private final UserRepository users;
    private final IntegrationPermissionRepository permissions;
    private final DashboardRepository dashboards;
    private final DashboardWidgetRepository widgets;
    private final AutomationRepository automations;
    private final NotificationSettingsRepository notificationSettings;
    private final NotificationChannelRepository channels;
    private final BoardHistoryService boardHistory;
    private final AuditService audit;
    private final JsonMapper jsonMapper;
    private final JdbcTemplate jdbc;
    private final PlatformTransactionManager transactions;
    private final EntityManager entityManager;

    // Export

    public String export(User by, String passphrase) {
        BackupCrypto crypto = null;
        Secrets secrets = new Secrets(false, null, 0, null, null);
        if (passphrase != null && !passphrase.isEmpty()) {
            byte[] salt = BackupCrypto.newSalt();
            crypto = BackupCrypto.fromPassphrase(passphrase, salt, BackupCrypto.ITERATIONS);
            secrets = new Secrets(true, BackupCrypto.KDF, BackupCrypto.ITERATIONS, Base64.getEncoder().encodeToString(salt), crypto.encrypt(BackupCrypto.CHECK));
        }
        BackupCrypto key = crypto;
        BackupDocument document = new BackupDocument(BackupDocument.FORMAT, BackupDocument.VERSION, ZonedDateTime.now(), by.getUsername(), schemaVersion(), secrets,
                plugins.findAll().stream().sorted(Comparator.comparing(IntegrationPlugin::getId)).map(plugin -> new Plugin(plugin.getId(), plugin.getDefinition())).toList(),
                integrations.findAll().stream().sorted(Comparator.comparing(Integration::getName)).map(integration -> integrationEntry(integration, key)).toList(),
                users.findAll().stream().sorted(Comparator.comparing(User::getUsername)).map(user -> new UserEntry(user.getId(), user.getUsername(), user.getEmail(),
                        user.getFirstName(), user.getLastName(), user.getRole().name(), user.getProvider().name(), user.isEnabled(), user.getLocale(),
                        user.getThemeConfig(), user.isTwoStepRequired())).toList(),
                permissions.findAll().stream().map(permission -> new Permission(permission.getUser().getId(), permission.getIntegration().getId(),
                        permission.isCanRead(), permission.isCanExecute())).toList(),
                dashboards.findAll().stream().map(board -> new Board(board.getId(), board.getUserId(), board.getName(), board.getIcon(),
                        widgets.findAllByDashboardId(board.getId()).stream()
                                .sorted(Comparator.comparingInt(DashboardWidget::getPositionY).thenComparingInt(DashboardWidget::getPositionX))
                                .map(widget -> new Widget(widget.getIntegration() == null ? null : widget.getIntegration().getId(), widget.getType().name(),
                                        widget.getPositionX(), widget.getPositionY(), widget.getWidth(), widget.getHeight(), widget.getSettings())).toList())).toList(),
                automations.findAll().stream().map(automation -> new AutomationEntry(automation.getId(), automation.getOwnerId(), automation.getName(),
                        automation.isEnabled(), automation.getTriggerType().name(), automation.getTriggerConfig(), automation.getActions(),
                        automation.getCooldownMinutes())).toList(),
                notificationSettings.findAll().stream().map(settings -> new NotificationSettingsEntry(settings.getUserId(), settings.getMinSeverity(),
                        settings.getDelayMinutes(), settings.isNotifyResolved(), settings.getLanguage())).toList(),
                channels.findAll().stream().map(channel -> new Channel(channel.getId(), channel.getUserId(), channel.getName(), channel.getType().name(),
                        channel.getTarget(), channel.isEnabled(), channel.getSecret() != null && !channel.getSecret().isEmpty(),
                        key == null ? null : key.encrypt(channel.getSecret()))).toList(),
                null);
        JsonNode tree = jsonMapper.valueToTree(document);
        ((tools.jackson.databind.node.ObjectNode) tree).put("checksum", checksum(tree));
        audit.record(AuditAction.BACKUP_EXPORTED, true, null, (key == null ? "without secrets, " : "with secrets, ")
                + document.integrations().size() + " integrations, " + document.dashboards().size() + " dashboards");
        return jsonMapper.writerWithDefaultPrettyPrinter().writeValueAsString(tree);
    }

    private IntegrationEntry integrationEntry(Integration integration, BackupCrypto key) {
        Map<String, String> credentials = credentials(integration.getAuthCredentials());
        Map<String, String> open = new TreeMap<>();
        Map<String, String> secret = new TreeMap<>();
        credentials.forEach((name, value) -> (IntegrationService.SECRET_CREDENTIAL_KEYS.contains(name) ? secret : open).put(name, value));
        return new IntegrationEntry(integration.getId(), integration.getName(), integration.getType().name(), integration.getUrl(),
                integration.getAuthType() == null ? null : integration.getAuthType().name(), integration.getSettings(), integration.isActive(),
                integration.getRotationDays(), open, key == null || secret.isEmpty() ? null : key.encrypt(jsonMapper.writeValueAsString(secret)));
    }

    private Map<String, String> credentials(String json) {
        if (json == null || json.isBlank()) return Map.of();
        return jsonMapper.readValue(json, new TypeReference<Map<String, String>>() {
        });
    }

    private String schemaVersion() {
        try {
            return jdbc.queryForObject("select version from flyway_schema_history where success and version is not null order by installed_rank desc limit 1", String.class);
        } catch (RuntimeException e) {
            return null;
        }
    }

    /** SHA-256 of the document without its checksum, with object keys sorted, so formatting does not matter. */
    String checksum(JsonNode document) {
        try {
            String canonical = jsonMapper.writeValueAsString(canonical(document, true));
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8)));
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static Object canonical(JsonNode node, boolean top) {
        if (node.isObject()) {
            TreeMap<String, Object> sorted = new TreeMap<>();
            for (Map.Entry<String, JsonNode> field : node.properties()) {
                if (top && "checksum".equals(field.getKey())) continue;
                sorted.put(field.getKey(), canonical(field.getValue(), false));
            }
            return sorted;
        }
        if (node.isArray()) {
            List<Object> list = new ArrayList<>();
            node.forEach(item -> list.add(canonical(item, false)));
            return list;
        }
        return node;
    }

    // Restore

    public enum Mode {MERGE, REPLACE}

    /** What a section of the restore did. */
    public record Counts(int created, int updated, int skipped) {
    }

    public record RestoreReport(boolean preview, Map<String, Counts> sections, List<String> warnings) {
    }

    /** Reads, checks and restores a backup; with preview, nothing is kept. */
    public RestoreReport restore(String json, String passphrase, Mode mode, boolean preview, User admin) {
        BackupDocument document = read(json);
        BackupCrypto crypto = null;
        if (document.secrets() != null && document.secrets().included() && passphrase != null && !passphrase.isEmpty()) {
            crypto = BackupCrypto.fromPassphrase(passphrase, Base64.getDecoder().decode(document.secrets().salt()), document.secrets().iterations());
            if (!crypto.opens(document.secrets().check())) throw new IllegalStateException("The passphrase does not open this backup's secrets.");
        }
        BackupCrypto key = crypto;
        TransactionTemplate template = new TransactionTemplate(transactions);
        RestoreReport report = template.execute(status -> {
            RestoreReport result = new Restore(document, key, mode, admin).run(preview);
            entityManager.flush();
            if (preview) status.setRollbackOnly();
            return result;
        });
        if (!preview && report != null) {
            audit.record(AuditAction.BACKUP_RESTORED, true, null, mode.name().toLowerCase(Locale.ROOT) + ": " + report.sections().entrySet().stream()
                    .map(entry -> entry.getKey() + " " + entry.getValue().created() + "+" + entry.getValue().updated()).collect(Collectors.joining(", ")));
        }
        return report;
    }

    BackupDocument read(String json) {
        if (json == null || json.isBlank()) throw new IllegalStateException("The backup is empty.");
        if (json.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) throw new IllegalStateException("The backup is larger than 20 MB.");
        JsonNode tree;
        try {
            tree = jsonMapper.readTree(json);
        } catch (JacksonException e) {
            throw new IllegalStateException("This is not a backup file: " + e.getOriginalMessage());
        }
        if (!BackupDocument.FORMAT.equals(tree.path("format").asString(""))) throw new IllegalStateException("This is not a HomeLabUI backup.");
        if (tree.path("version").asInt(0) != BackupDocument.VERSION) throw new IllegalStateException("This backup has a version this app cannot read.");
        if (!checksum(tree).equals(tree.path("checksum").asString(""))) {
            throw new IllegalStateException("The backup was changed or damaged: its checksum does not match.");
        }
        return jsonMapper.treeToValue(tree, BackupDocument.class);
    }

    /** One restore: the ID maps and counts it builds up as it goes. */
    private final class Restore {
        private final BackupDocument document;
        private final BackupCrypto key;
        private final Mode mode;
        private final User admin;
        private final Map<String, String> ids = new HashMap<>();
        private final Map<String, int[]> counts = new LinkedHashMap<>();
        private final List<String> warnings = new ArrayList<>();
        private final List<String> withoutPassword = new ArrayList<>();
        private final List<String> withoutSecret = new ArrayList<>();

        Restore(BackupDocument document, BackupCrypto key, Mode mode, User admin) {
            this.document = document;
            this.key = key;
            this.mode = mode;
            this.admin = admin;
        }

        RestoreReport run(boolean preview) {
            if (document.secrets() != null && document.secrets().included() && key == null) {
                warnings.add("The backup has secrets, but no passphrase was given: integrations and channels are restored without them.");
            }
            restorePlugins();
            restoreUsers();
            restoreIntegrations();
            restorePermissions();
            restoreDashboards();
            restoreAutomations();
            restoreNotificationSettings();
            restoreChannels();
            if (!withoutPassword.isEmpty()) warnings.add("New accounts without a password; give them a password link on the Users page: " + String.join(", ", withoutPassword) + ".");
            if (!withoutSecret.isEmpty()) warnings.add("Restored without their secret; enter it in the integration or on the Secrets page: " + String.join(", ", withoutSecret) + ".");
            Map<String, Counts> sections = new LinkedHashMap<>();
            counts.forEach((section, value) -> sections.put(section, new Counts(value[0], value[1], value[2])));
            return new RestoreReport(preview, sections, warnings);
        }

        private void count(String section, int which) {
            counts.computeIfAbsent(section, name -> new int[3])[which]++;
        }

        private UUID mapped(UUID old) {
            String id = old == null ? null : ids.get(old.toString());
            return id == null ? null : UUID.fromString(id);
        }

        private void restorePlugins() {
            counts.put("plugins", new int[3]);
            for (Plugin plugin : list(document.plugins())) {
                try {
                    pluginRegistry.parse(plugin.definition());
                } catch (PluginRegistry.InvalidPluginException e) {
                    warnings.add("Plugin " + plugin.id() + " was left out: it is not valid here.");
                    continue;
                }
                Optional<IntegrationPlugin> existing = plugins.findById(plugin.id());
                if (pluginRegistry.find(plugin.id()).filter(PluginRegistry.Loaded::builtIn).isPresent()) {
                    count("plugins", 2);
                } else if (existing.isPresent()) {
                    if (mode == Mode.REPLACE) {
                        existing.get().setDefinition(plugin.definition());
                        existing.get().setUpdatedAt(ZonedDateTime.now());
                        plugins.save(existing.get());
                        count("plugins", 1);
                    } else {
                        count("plugins", 2);
                    }
                } else {
                    plugins.save(IntegrationPlugin.builder().id(plugin.id()).definition(plugin.definition()).createdBy(admin)
                            .createdAt(ZonedDateTime.now()).updatedAt(ZonedDateTime.now()).build());
                    count("plugins", 0);
                }
            }
        }

        private void restoreUsers() {
            counts.put("users", new int[3]);
            for (UserEntry entry : list(document.users())) {
                Optional<User> existing = users.findByUsername(entry.username()).or(() -> users.findByEmail(entry.email()));
                if (existing.isPresent()) {
                    User user = existing.get();
                    ids.put(entry.id().toString(), user.getId().toString());
                    if (mode == Mode.REPLACE && !user.getId().equals(admin.getId())) {
                        user.setFirstName(entry.firstName());
                        user.setLastName(entry.lastName());
                        user.setRole(Role.valueOf(entry.role()));
                        user.setEnabled(entry.enabled());
                        user.setLocale(entry.locale());
                        user.setThemeConfig(entry.themeConfig());
                        user.setTwoStepRequired(entry.twoStepRequired());
                        users.save(user);
                        count("users", 1);
                    } else {
                        count("users", 2);
                    }
                    continue;
                }
                User created = users.save(User.builder().username(entry.username()).email(entry.email()).firstName(entry.firstName())
                        .lastName(entry.lastName()).role(Role.valueOf(entry.role())).provider(AuthProvider.fromBackup(entry.provider()))
                        .enabled(entry.enabled()).locale(entry.locale()).themeConfig(entry.themeConfig()).twoStepRequired(entry.twoStepRequired()).build());
                ids.put(entry.id().toString(), created.getId().toString());
                if (created.getProvider() == AuthProvider.LOCAL) withoutPassword.add(created.getUsername());
                count("users", 0);
            }
        }

        private void restoreIntegrations() {
            counts.put("integrations", new int[3]);
            List<Integration> all = integrations.findAll();
            for (IntegrationEntry entry : list(document.integrations())) {
                IntegrationType type;
                try {
                    type = IntegrationType.valueOf(entry.type());
                } catch (IllegalArgumentException e) {
                    warnings.add("Integration " + entry.name() + " was left out: this app does not know " + entry.type() + ".");
                    continue;
                }
                if (type == IntegrationType.PLUGIN && pluginRegistry.find(String.valueOf(entry.settings() == null ? null : entry.settings().get(PluginRegistry.SETTING))).isEmpty()) {
                    warnings.add("Integration " + entry.name() + " was left out: its plugin is not installed.");
                    continue;
                }
                Map<String, String> credentials = new TreeMap<>(entry.credentials() == null ? Map.of() : entry.credentials());
                boolean hasSecret = entry.secret() != null && key != null;
                if (hasSecret) credentials.putAll(credentials(key.decrypt(entry.secret())));
                IntegrationAuthType authType = entry.authType() == null ? IntegrationAuthType.NONE : IntegrationAuthType.valueOf(entry.authType());
                boolean needsSecret = authType != IntegrationAuthType.NONE && !hasSecret;
                Optional<Integration> existing = all.stream().filter(integration -> integration.getName().equals(entry.name()) && integration.getType() == type).findFirst();
                if (existing.isPresent()) {
                    Integration integration = existing.get();
                    ids.put(entry.id().toString(), integration.getId().toString());
                    if (mode == Mode.REPLACE) {
                        integration.setUrl(entry.url());
                        integration.setSettings(entry.settings());
                        integration.setActive(entry.active());
                        integration.setRotationDays(entry.rotationDays());
                        if (hasSecret || authType == IntegrationAuthType.NONE) {
                            integration.setAuthType(authType);
                            integration.setAuthCredentials(credentials.isEmpty() ? null : jsonMapper.writeValueAsString(credentials));
                            integration.setCredentialsChangedAt(ZonedDateTime.now());
                        }
                        integrations.save(integration);
                        count("integrations", 1);
                    } else {
                        count("integrations", 2);
                    }
                    continue;
                }
                Integration created = integrations.save(Integration.builder().name(entry.name()).type(type).url(entry.url()).authType(authType)
                        .authCredentials(credentials.isEmpty() ? null : jsonMapper.writeValueAsString(credentials)).settings(entry.settings())
                        .isActive(entry.active()).rotationDays(entry.rotationDays()).credentialsChangedAt(ZonedDateTime.now()).build());
                ids.put(entry.id().toString(), created.getId().toString());
                if (needsSecret) withoutSecret.add(created.getName());
                count("integrations", 0);
            }
        }

        private void restorePermissions() {
            counts.put("permissions", new int[3]);
            for (Permission entry : list(document.permissions())) {
                UUID user = mapped(entry.user());
                UUID integration = mapped(entry.integration());
                if (user == null || integration == null) {
                    count("permissions", 2);
                    continue;
                }
                Optional<IntegrationPermission> existing = permissions.findByUserIdAndIntegrationId(user, integration);
                if (existing.isPresent()) {
                    if (mode == Mode.REPLACE) {
                        existing.get().setCanRead(entry.canRead());
                        existing.get().setCanExecute(entry.canExecute());
                        permissions.save(existing.get());
                        count("permissions", 1);
                    } else {
                        count("permissions", 2);
                    }
                    continue;
                }
                permissions.save(IntegrationPermission.builder().user(users.getReferenceById(user)).integration(integrations.getReferenceById(integration))
                        .canRead(entry.canRead()).canExecute(entry.canExecute()).build());
                count("permissions", 0);
            }
        }

        private void restoreDashboards() {
            counts.put("dashboards", new int[3]);
            for (Board entry : list(document.dashboards())) {
                UUID owner = mapped(entry.user());
                if (owner == null) {
                    count("dashboards", 2);
                    continue;
                }
                Optional<Dashboard> existing = dashboards.findAllByUserIdOrderByCreatedAtAsc(owner).stream().filter(board -> board.getName().equals(entry.name())).findFirst();
                Dashboard board;
                if (existing.isPresent()) {
                    board = existing.get();
                    ids.put(entry.id().toString(), board.getId().toString());
                    if (mode != Mode.REPLACE) {
                        count("dashboards", 2);
                        continue;
                    }
                    boardHistory.beforeChange(board.getId());
                    widgets.deleteAll(widgets.findAllByDashboardId(board.getId()));
                    widgets.flush();
                    board.setIcon(entry.icon());
                    dashboards.save(board);
                    count("dashboards", 1);
                } else {
                    board = dashboards.save(Dashboard.builder().userId(owner).name(entry.name()).icon(entry.icon()).build());
                    ids.put(entry.id().toString(), board.getId().toString());
                    count("dashboards", 0);
                }
                int left = 0;
                for (Widget widget : list(entry.widgets())) {
                    UUID integration = mapped(widget.integration());
                    WidgetType type;
                    try {
                        type = WidgetType.valueOf(widget.type());
                    } catch (IllegalArgumentException e) {
                        type = null;
                    }
                    if (integration == null || type == null) {
                        left++;
                        continue;
                    }
                    widgets.save(DashboardWidget.builder().userId(owner).dashboardId(board.getId()).integration(integrations.getReferenceById(integration))
                            .type(type).positionX(widget.x()).positionY(widget.y()).width(widget.width()).height(widget.height())
                            .settings(remap(widget.settings())).build());
                }
                if (left > 0) warnings.add("Dashboard " + entry.name() + ": " + left + " widgets were left out because their integration is missing.");
            }
        }

        private void restoreAutomations() {
            counts.put("automations", new int[3]);
            for (AutomationEntry entry : list(document.automations())) {
                UUID owner = mapped(entry.owner());
                if (owner == null) {
                    count("automations", 2);
                    continue;
                }
                Optional<Automation> existing = automations.findByOwnerIdOrderByCreatedAt(owner).stream().filter(automation -> automation.getName().equals(entry.name())).findFirst();
                if (existing.isPresent() && mode != Mode.REPLACE) {
                    ids.put(entry.id().toString(), existing.get().getId().toString());
                    count("automations", 2);
                    continue;
                }
                Automation automation = existing.orElseGet(() -> Automation.builder().ownerId(owner).build());
                automation.setName(entry.name());
                automation.setEnabled(entry.enabled());
                automation.setTriggerType(AutomationTrigger.valueOf(entry.trigger()));
                automation.setTriggerConfig(remap(entry.triggerConfig()));
                automation.setActions(remapList(entry.actions()));
                automation.setCooldownMinutes(entry.cooldownMinutes());
                Automation saved = automations.save(automation);
                ids.put(entry.id().toString(), saved.getId().toString());
                count("automations", existing.isPresent() ? 1 : 0);
            }
        }

        private void restoreNotificationSettings() {
            counts.put("notificationSettings", new int[3]);
            for (NotificationSettingsEntry entry : list(document.notificationSettings())) {
                UUID user = mapped(entry.user());
                if (user == null) {
                    count("notificationSettings", 2);
                    continue;
                }
                Optional<NotificationSettings> existing = notificationSettings.findById(user);
                if (existing.isPresent() && mode != Mode.REPLACE) {
                    count("notificationSettings", 2);
                    continue;
                }
                NotificationSettings settings = existing.orElseGet(() -> NotificationSettings.builder().userId(user).build());
                settings.setMinSeverity(entry.minSeverity());
                settings.setDelayMinutes(entry.delayMinutes());
                settings.setNotifyResolved(entry.notifyResolved());
                settings.setLanguage(entry.language());
                notificationSettings.save(settings);
                count("notificationSettings", existing.isPresent() ? 1 : 0);
            }
        }

        private void restoreChannels() {
            counts.put("notificationChannels", new int[3]);
            List<String> disabled = new ArrayList<>();
            for (Channel entry : list(document.notificationChannels())) {
                UUID user = mapped(entry.user());
                if (user == null) {
                    count("notificationChannels", 2);
                    continue;
                }
                String secret = entry.secret() != null && key != null ? key.decrypt(entry.secret()) : null;
                boolean missingSecret = entry.hasSecret() && secret == null;
                Optional<NotificationChannel> existing = channels.findByUserIdOrderByCreatedAt(user).stream().filter(channel -> channel.getName().equals(entry.name())).findFirst();
                if (existing.isPresent()) {
                    ids.put(entry.id().toString(), existing.get().getId().toString());
                    if (mode == Mode.REPLACE) {
                        NotificationChannel channel = existing.get();
                        channel.setType(NotificationChannelType.valueOf(entry.type()));
                        channel.setTarget(entry.target());
                        if (!missingSecret) channel.setSecret(secret);
                        channel.setEnabled(entry.enabled());
                        channels.save(channel);
                        count("notificationChannels", 1);
                    } else {
                        count("notificationChannels", 2);
                    }
                    continue;
                }
                NotificationChannel created = channels.save(NotificationChannel.builder().id(UUID.randomUUID()).userId(user).name(entry.name())
                        .type(NotificationChannelType.valueOf(entry.type())).target(entry.target()).secret(secret)
                        .enabled(entry.enabled() && !missingSecret).build());
                ids.put(entry.id().toString(), created.getId().toString());
                if (missingSecret) disabled.add(created.getName());
                count("notificationChannels", 0);
            }
            if (!disabled.isEmpty()) warnings.add("Notification channels turned off until their token is entered again: " + String.join(", ", disabled) + ".");
        }

        /** Swaps IDs from the backup for the IDs here, wherever they appear in settings. */
        private Map<String, Object> remap(Map<String, Object> value) {
            return value == null ? null : remapValue(value, ids);
        }

        @SuppressWarnings("unchecked")
        private List<Map<String, Object>> remapList(List<Map<String, Object>> value) {
            return value == null ? null : (List<Map<String, Object>>) remapAny(value, ids);
        }
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> remapValue(Map<String, Object> value, Map<String, String> ids) {
        return (Map<String, Object>) remapAny(value, ids);
    }

    static Object remapAny(Object value, Map<String, String> ids) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> copy = new LinkedHashMap<>();
            map.forEach((name, item) -> copy.put(String.valueOf(name), remapAny(item, ids)));
            return copy;
        }
        if (value instanceof List<?> list) return list.stream().map(item -> remapAny(item, ids)).collect(Collectors.toCollection(ArrayList::new));
        if (value instanceof String text) return ids.getOrDefault(text, text);
        return value;
    }

    private static <T> List<T> list(List<T> value) {
        return value == null ? List.of() : value;
    }

}
