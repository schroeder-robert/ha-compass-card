# Compass Strip Card

A compass bar for Home Assistant, like in 3D games: a strip with N, E, S, W,
NE … and degrees that moves left and right with the heading and fades out at
the edges.

![Preview](preview.png)

## Installation

HACS → ⋮ → *Custom repositories* → `https://github.com/schroeder-robert/ha-compass-card`,
category *Dashboard*. Then add the card *Compass Strip Card* to a dashboard,
everything can be set in the visual editor.

Manual: copy `compass-card.js` to `/config/www/` and add
`/local/compass-card.js` as a JavaScript module under Settings → Dashboards →
Resources.

## Configuration

```yaml
type: custom:compass-strip-card
entity: sensor.gps_heading
```

| Option | Default | |
| --- | --- | --- |
| `entity` | – | Entity with the heading in degrees (0 = north, clockwise). |
| `attribute` | – | Use an attribute instead of the state, e.g. `heading` of a `device_tracker`. |
| `title` | – | Optional title. |
| `fov` | `180` | Visible range in degrees (30–360). |
| `height` | `56` | Height of the strip in px. |
| `fade` | `22` | Width of the fade at each edge in % (0 = none). |
| `transition` | `800` | Animation time in ms (0 = jump). |
| `intercardinal` | `true` | Show NE, SE, SW, NW. |
| `show_value` | `true` | Show the heading below the strip, e.g. `273° W`. |
| `invert` | `false` | For sources that count counter-clockwise. |
| `hide_background` | `false` | No card background (the strip floats on the dashboard). |
| `hide_border` | `false` | No card border and shadow. |

The strip always turns the short way: from 350° to 10° it moves 20° to the
right, not 340° to the left.

### With the CAN Bus (KCD) integration

The GPS subentry creates the heading as its own sensor on the GPS device
(e.g. `sensor.gps_heading`), use that as `entity`. With a GPS source whose
`device_tracker` carries a `heading` attribute, set `entity` to the tracker and
`attribute: heading`.
