package com.example.backend.application.dto.integrations.homebox;

/** Response shapes for the Homebox widgets. Dates are "yyyy-MM-dd". */
public final class HomeboxDtos {
    private HomeboxDtos() {
    }

    /**
     * The inventory.
     *
     * @param warrantiesEnding warranties that end within 30 days
     * @param maintenanceDue   scheduled maintenance that is due within 14 days or overdue
     */
    public record Overview(long items, long locations, double totalValue, String currency, long withWarranty, long warrantiesEnding,
                           long maintenanceDue, String version, String latestVersion, boolean updateAvailable) {
    }

    /** One item, with where it is and what it cost. */
    public record Item(String id, String name, String location, String manufacturer, double price, long quantity, String purchased) {
    }

    /**
     * An item's warranty.
     *
     * @param status   ENDING (within 30 days), EXPIRED, VALID or LIFETIME
     * @param daysLeft negative once it has ended; null for a lifetime warranty
     */
    public record Warranty(String id, String name, String location, String expires, Long daysLeft, String status) {
    }

    /**
     * A scheduled maintenance task.
     *
     * @param status OVERDUE, DUE (within 14 days) or LATER
     */
    public record Maintenance(String id, String item, String name, String scheduled, Long daysLeft, String cost, String status) {
    }
}
