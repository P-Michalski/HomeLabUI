# Integration plugins

A plugin is an integration written as JSON instead of Java and TypeScript. It says what to ask a service and how to show the answers. Administrators upload plugins on the **Plugins** page, then add integrations from them. Their widgets appear in the widget list, and their problem rules feed the problem log.

The app ships two plugins as examples: `homebox-lite` and `bazarr-lite` (in `backend/src/main/resources/plugins`). Download one from the Plugins page to start from it.

## When to write a plugin

A plugin fits a service with a JSON HTTP API whose answers can be shown as numbers (tiles) or lists (rows). Built-in integrations are still needed for:
- services that sign in with a session or speak another protocol (Socket.IO, MQTT, WebSocket);
- widgets with actions, charts or history;
- update checks.

## Example

```json
{
  "format": 1,
  "id": "homebox-lite",
  "name": "Homebox (plugin)",
  "version": "1.0",
  "icon": "pi-warehouse",
  "auth": ["BEARER_TOKEN"],
  "test": "/api/v1/groups/statistics",
  "widgets": [
    {
      "key": "overview",
      "name": "Overview",
      "requests": {"stats": "/api/v1/groups/statistics", "status": "/api/v1/status"},
      "tiles": {
        "heading": "Homebox {{$status.build.version}}",
        "items": [
          {"label": "Items", "value": "{{$stats.totalItems|number}}", "detail": "{{$stats.totalLocations}} locations"}
        ]
      }
    },
    {
      "key": "items",
      "name": "Items",
      "request": "/api/v1/entities?pageSize=100",
      "rows": {
        "list": "items",
        "where": {"field": "archived", "notEquals": true},
        "sort": "name",
        "title": "{{name}}",
        "subtitle": "{{parent.name}}",
        "meta": ["{{manufacturer}}", "{{purchasePrice|number}}"]
      }
    }
  ]
}
```

## Fields

| Field | Meaning |
|---|---|
| `format` | Always `1`. |
| `id` | 2–40 lower-case letters, digits or dashes. Uploading a plugin with the same `id` replaces it; built-in IDs are taken. |
| `name`, `description`, `version`, `author`, `homepage` | Shown on the Plugins page. |
| `icon` | A [PrimeIcons](https://primeng.org/icons) name, e.g. `pi-box`. |
| `auth` | Login methods the service accepts: `NONE`, `BASIC`, `BEARER_TOKEN`, `CUSTOM_HEADER`, `QUERY_PARAM`. |
| `defaultHeader` | For `CUSTOM_HEADER`: the header the key goes in, e.g. `X-Api-Key`. |
| `test` | A path that must answer for **Test** and for the integration to count as reachable. |
| `widgets` | 1–12 widgets (below). |
| `problems` | Up to 20 problem rules (below). |

Unknown fields are refused, so a typo is caught when the plugin is uploaded.

### Widgets

| Field | Meaning |
|---|---|
| `key` | Unique within the plugin; widgets on dashboards refer to it, so keep it when you change the plugin. |
| `name`, `category`, `description` | Shown in the widget list. |
| `width`, `height` | Default size (grid columns 2–24, rows 1–20). |
| `request` | One path. Its answer is `$`. |
| `requests` | Up to 6 named paths, e.g. `{"stats": "/api/stats"}`; their answers are `$stats` and so on. |
| `tiles` | `heading` and 1–12 `items`, each with `label`, `value` and an optional `detail`. |
| `rows` | A list. See below. |

A widget has either `request` or `requests`, and either `tiles` or `rows`.

`rows` fields:

| Field | Meaning |
|---|---|
| `list` | Path to the list in the answer, e.g. `items` or `$wanted.data`; `""` when the answer itself is a list. |
| `where` | Only items that meet this condition. |
| `sort` | Field to sort by; `-field` sorts descending. |
| `limit` | At most this many rows (1–200, default 50). |
| `title`, `subtitle`, `meta` | Templates; `meta` is up to 4 short texts on the right. |
| `status` | The row's colour: `{"field": "state", "map": {"up": "good", "down": "bad"}, "otherwise": "idle"}` with `good`, `warning`, `bad` or `idle`. |
| `summary` | A line above the rows; `{{count}}` is the number of rows. |
| `empty` | What an empty list says. |

### Paths and templates

- **Paths:** a path walks the JSON with dots: `build.version`, `items.0.name`, and `items.length` for the size of a list. Inside rows, a path starts at the row's item; `$name.…` starts at the answer of a named request.
- **Templates:** a template puts values into text: `"{{name}}"`, `"{{$stats.totalItems|number}} items"`. A missing value becomes empty, and an empty tile shows `-`.
- **Formats:** `number` (1,234.5), `bytes` (1.5 GB), `percent`, `date` and `datetime` (ISO times or Unix seconds), `duration` (seconds → "1 h 5 min"), `upper`, `lower`.

### Conditions

```json
{"field": "state", "equals": "down"}
```

A condition is a `field` with exactly one comparison: `equals`, `notEquals`, `in` (a list), `above`, `below` (numbers) or `exists` (`true` or `false`). Numbers compare as numbers, everything else as text without case, so `true` equals `"true"`.

### Problems

```json
{"widget": "health", "when": {"field": "issue", "exists": true}, "severity": "warning", "title": "Bazarr: {{object}}", "detail": "{{issue}}"}
```

- **Which items:** for each check of the integration, every row of the widget that meets `when` becomes a problem. For a tiles widget, the condition is tested once on the answers.
- **Fields:** `severity` is `bad` or `warning`. `title` and `detail` are templates on the item.
- **Closing:** a problem closes when its item no longer meets the condition.

## Safety

- **Requests stay on the service:** requests are paths on the integration's own address. They must start with a single `/` and may not contain `//`, `..`, `@`, braces or spaces, so the stored login details can only reach the service the integration was added for.
- **No code runs:** a plugin cannot run code. Templates only read values.
- **Who can change plugins:** only administrators can upload or remove plugins. A plugin that an integration uses cannot be removed.

## Measuring the effort

The built-in Homebox integration takes:
- about 370 lines of code: the Java service, adapter and data types, plus the TypeScript presenter and catalog entries;
- 140 lines of tests;
- widget texts in seven languages;
- a build and a restart for every change.

The `homebox-lite` plugin shows the overview, items and maintenance in 72 lines of JSON, uploaded while the app runs. It does less: no warranties, no problem rules and no update check. Covering those is what the built-in integration's extra code is for.
