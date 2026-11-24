package com.example.backend.application.service.integrations.homebox;

import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Item;
import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Maintenance;
import com.example.backend.application.dto.integrations.homebox.HomeboxDtos.Warranty;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class HomeboxServiceTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 23);

    private static Map<String, Object> item(String id, String name, String warrantyExpires, boolean lifetime) {
        Map<String, Object> item = new HashMap<>();
        item.put("id", id);
        item.put("name", name);
        item.put("parent", Map.of("name", "Rack"));
        item.put("warrantyExpires", warrantyExpires);
        item.put("lifetimeWarranty", lifetime);
        return item;
    }

    @Test
    void sortsWarrantiesEndingSoonFirstAndLeavesOutItemsWithoutOne() {
        List<Warranty> warranties = HomeboxService.toWarranties(List.of(
                item("1", "eredin", "2025-06-01T00:00:00Z", false),
                item("2", "olgierd", "2026-12-13", false),
                item("3", "switch", "0001-01-01T00:00:00Z", false),
                item("4", "cable", null, true),
                item("5", "UPS", "2028-01-01", false)), TODAY);

        assertEquals(List.of("olgierd", "eredin", "UPS", "cable"), warranties.stream().map(Warranty::name).toList());
        assertEquals(new Warranty("2", "olgierd", "Rack", "2026-12-13", 20L, "ENDING"), warranties.get(0));
        assertEquals("EXPIRED", warranties.get(1).status());
        assertEquals("VALID", warranties.get(2).status());
        assertEquals("LIFETIME", warranties.get(3).status());
        assertNull(warranties.get(3).daysLeft());
    }

    @Test
    void marksMaintenanceByWhenItIsDueAndSkipsDoneTasks() {
        List<Maintenance> tasks = HomeboxService.toMaintenance(List.of(
                Map.of("id", "a", "itemName", "UPS", "name", "Replace the battery", "scheduledDate", "2026-12-05", "cost", "320"),
                Map.of("id", "b", "itemName", "NAS", "name", "Clean the filters", "scheduledDate", "2026-11-01", "cost", "0"),
                Map.of("id", "c", "itemName", "NAS", "name", "Done one", "scheduledDate", "2026-11-01", "completedDate", "2026-11-02"),
                Map.of("id", "d", "itemName", "Router", "name", "Firmware", "scheduledDate", "2027-03-01")), TODAY);

        assertEquals(List.of("b", "a", "d"), tasks.stream().map(Maintenance::id).toList());
        assertEquals("OVERDUE", tasks.get(0).status());
        assertEquals(-22L, tasks.get(0).daysLeft());
        assertEquals("DUE", tasks.get(1).status());
        assertEquals("320", tasks.get(1).cost());
        assertEquals("LATER", tasks.get(2).status());
    }

    @Test
    void listsItemsByNameWithoutArchivedOnes() {
        List<Item> items = HomeboxService.toItems(List.of(
                Map.of("id", "1", "name", "switch", "parent", Map.of("name", "Rack"), "purchasePrice", 499.99, "quantity", 1,
                        "purchaseDate", "2024-03-02T00:00:00Z", "manufacturer", "TP-Link"),
                Map.of("id", "2", "name", "Old router", "archived", true),
                Map.of("id", "3", "name", "cable", "quantity", 0, "manufacturer", "")));

        assertEquals(List.of("cable", "switch"), items.stream().map(Item::name).toList());
        assertEquals(new Item("1", "switch", "Rack", "TP-Link", 499.99, 1, "2024-03-02"), items.get(1));
        assertNull(items.get(0).manufacturer());
        assertEquals(1, items.get(0).quantity());
    }

    @Test
    void readsDatesAndDropsTheZeroDate() {
        assertEquals("2026-12-13", HomeboxService.date("2026-12-13T00:00:00Z"));
        assertNull(HomeboxService.date("0001-01-01T00:00:00Z"));
        assertNull(HomeboxService.date("soon"));
        assertNull(HomeboxService.date(""));
    }

    @Test
    void showsVersionsWithoutTheirV() {
        assertEquals("0.27.1", HomeboxService.withoutV("v0.27.1"));
        assertEquals("0.27.1", HomeboxService.withoutV("0.27.1"));
        assertNull(HomeboxService.withoutV(null));
    }
}
