package com.example.backend.domain.integrations.widget;

import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;
import java.util.UUID;

/** An earlier state of a dashboard: its name, icon and widgets as JSON. */
@Entity
@Table(name = "dashboard_versions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardVersion {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "dashboard_id", nullable = false)
    private UUID dashboardId;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 60)
    private String icon;

    /** EDIT before changes, RESTORE before going back to an older version. */
    @Column(nullable = false, length = 20)
    private String reason;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String widgets;

    @Column(name = "widget_count", nullable = false)
    private int widgetCount;

    @Column(name = "created_at", nullable = false)
    private ZonedDateTime createdAt;
}
