package com.example.backend.application.service.integrations.nut;

import com.example.backend.application.dto.integrations.nut.NutDtos.Ups;
import com.example.backend.application.dto.integrations.nut.NutDtos.UpsDetails;
import com.example.backend.application.dto.integrations.nut.NutDtos.Variable;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Network UPS Tools: the UPS units a NUT server (upsd) watches, read over NUT's own TCP protocol rather than HTTP.
 * The address is {@code nut://host:3493}. Reading is anonymous in NUT, so the integration has no login; it never
 * sends commands to a UPS.
 */
@Service
public class NutService {
    /** UPS names are letters, digits and a few signs; nothing else is ever written to the connection. */
    private static final Pattern UPS_NAME = Pattern.compile("[A-Za-z0-9._-]{1,64}");

    /** Opens a connection; replaced in tests by a fake server. */
    private final Function<Integration, NutConnection> connect;

    public NutService() {
        this(integration -> {
            String[] address = address(integration.getUrl());
            return new NutConnection(address[0], Integer.parseInt(address[1]));
        });
    }

    NutService(Function<Integration, NutConnection> connect) {
        this.connect = connect;
    }

    /** Host and port from nut://host[:port], also accepting tcp:// or a bare host:port. */
    static String[] address(String url) {
        String value = url == null ? "" : url.trim();
        if (!value.contains("://")) value = "nut://" + value;
        URI uri;
        try {
            uri = URI.create(value);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("The address must look like nut://192.168.1.10:3493.");
        }
        if (!"nut".equals(uri.getScheme()) && !"tcp".equals(uri.getScheme()) || uri.getHost() == null) {
            throw new IllegalStateException("The address must look like nut://192.168.1.10:3493.");
        }
        return new String[]{uri.getHost(), String.valueOf(uri.getPort() > 0 ? uri.getPort() : NutConnection.DEFAULT_PORT)};
    }

    public void testConnection(Integration integration) {
        try (NutConnection connection = connect.apply(integration)) {
            connection.list("UPS");
        }
    }

    /** Every UPS the server knows, with its main values. */
    public List<Ups> getUpsList(Integration integration) {
        try (NutConnection connection = connect.apply(integration)) {
            List<Ups> units = new ArrayList<>();
            for (Map.Entry<String, String> ups : names(connection).entrySet()) {
                units.add(toUps(ups.getKey(), ups.getValue(), variables(connection, ups.getKey())));
            }
            return units;
        }
    }

    /** One UPS with all its variables except the driver's own settings. */
    public UpsDetails getUps(Integration integration, String name) {
        checkName(name);
        try (NutConnection connection = connect.apply(integration)) {
            Map<String, String> names = names(connection);
            if (!names.containsKey(name)) {
                throw new IllegalStateException("The NUT server has no UPS \"" + name + "\" any more. Choose another one in the widget settings.");
            }
            Map<String, String> variables = variables(connection, name);
            return new UpsDetails(toUps(name, names.get(name), variables), variables.entrySet().stream()
                    .filter(variable -> !variable.getKey().startsWith("driver."))
                    .map(variable -> new Variable(variable.getKey(), variable.getValue())).toList());
        }
    }

    public List<WidgetOptionDto> getUpsOptions(Integration integration) {
        try (NutConnection connection = connect.apply(integration)) {
            return names(connection).entrySet().stream()
                    .map(ups -> new WidgetOptionDto(ups.getKey(), ups.getValue().isBlank() ? ups.getKey() : ups.getKey() + " (" + ups.getValue() + ")"))
                    .toList();
        }
    }

    /** Battery charge and load of every UPS, recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        Map<String, Double> metrics = new LinkedHashMap<>();
        for (Ups ups : getUpsList(integration)) {
            if (ups.charge() != null) metrics.put("charge." + ups.name(), ups.charge());
            if (ups.load() != null) metrics.put("load." + ups.name(), ups.load());
        }
        return metrics;
    }

    static void checkName(String name) {
        if (name == null || !UPS_NAME.matcher(name).matches()) {
            throw new IllegalStateException("Choose a UPS in the widget settings.");
        }
    }

    /** "UPS name "description"" lines, by name. */
    private static Map<String, String> names(NutConnection connection) {
        Map<String, String> names = new TreeMap<>();
        for (String line : connection.list("UPS")) {
            List<String> words = NutConnection.words(line);
            if (words.size() >= 2 && words.get(0).equals("UPS") && UPS_NAME.matcher(words.get(1)).matches()) {
                names.put(words.get(1), words.size() > 2 ? words.get(2) : "");
            }
        }
        return names;
    }

    private static Map<String, String> variables(NutConnection connection, String name) {
        return toVariables(connection.list("VAR " + name));
    }

    /** "VAR ups name "value"" lines, by variable name. */
    static Map<String, String> toVariables(List<String> lines) {
        Map<String, String> variables = new TreeMap<>();
        for (String line : lines) {
            List<String> words = NutConnection.words(line);
            if (words.size() >= 4 && words.get(0).equals("VAR")) variables.put(words.get(2), words.get(3));
        }
        return variables;
    }

    static Ups toUps(String name, String description, Map<String, String> variables) {
        String status = variables.getOrDefault("ups.status", "");
        return new Ups(name, description,
                firstOf(variables.get("device.mfr"), variables.get("ups.mfr")),
                firstOf(variables.get("device.model"), variables.get("ups.model")),
                Arrays.stream(status.trim().split("\\s+")).filter(flag -> !flag.isEmpty()).toList(),
                decimal(variables.get("battery.charge")),
                Optional.ofNullable(decimal(variables.get("battery.runtime"))).map(Double::longValue).orElse(null),
                decimal(variables.get("ups.load")),
                decimal(variables.get("input.voltage")),
                decimal(variables.get("output.voltage")),
                decimal(variables.get("battery.voltage")),
                decimal(variables.get("ups.temperature")),
                firstNumber(variables.get("ups.realpower.nominal"), variables.get("ups.power.nominal")),
                variables.get("ups.test.result"));
    }

    private static String firstOf(String first, String second) {
        return first != null && !first.isBlank() ? first : second;
    }

    private static Double firstNumber(String first, String second) {
        Double value = decimal(first);
        return value != null ? value : decimal(second);
    }

    private static Double decimal(String value) {
        try {
            return value == null || value.isBlank() ? null : Double.parseDouble(value.trim());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
