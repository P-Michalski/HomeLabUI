package com.example.backend.application.service.integrations.pbs;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PbsAdapter implements IntegrationAdapter {
    private final PbsService pbsService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PROXMOX_BACKUP_SERVER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PBS_OVERVIEW -> pbsService.getOverview(integration);
            case PBS_DATASTORES -> pbsService.getDatastores(integration);
            case PBS_BACKUP_GROUPS -> pbsService.getGroups(integration);
            case PBS_TASKS -> pbsService.getTasks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        pbsService.runDatastoreTask(integration, action, params == null || params.get("datastore") == null ? null : String.valueOf(params.get("datastore")));
    }

    @Override
    public void testConnection(Integration integration) {
        pbsService.testConnection(integration);
    }
}
