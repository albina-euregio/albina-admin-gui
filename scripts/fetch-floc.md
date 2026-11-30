# FLOC (Atesmaps) observations

`fetch-floc.py` reads the observations of the Atesmaps partner API (<https://api.atesmaps.org/docs>) and writes them as a list of `GenericObservation`, in the same format as the snobs file. The ES-AR website loads it via `apis.snobs` in `config.ES-AR.json` and shows it on the bulletin mini-map.

## Running

```sh
ALBINA_FLOC_API_KEY=… ALBINA_FLOC_OUTPUT='/path/to/floc/$date_floc.json' python3 scripts/fetch-floc.py
```

- `ALBINA_FLOC_API_KEY`: the partner key. It is secret and must never be committed. Atesmaps requires calls from a server only.
- `ALBINA_FLOC_OUTPUT`: the output file; `$date` is replaced by the end date. Default: `floc/$date_floc.json`.
- `--start-date` / `--end-date`: default to the last 7 days up to today, like snobs. Use them for backfilling.

## Deployment (Aragón server, RHEL 9)

The Aragón server is not in our Ansible inventory, so it is set up by hand, the same way as the `pyAvaCore` role in albina-infrastructure. The script runs on the system Python 3.9 and needs no extra packages. In the paths below, `/var/www/static-aludes.aragon.es/floc/` stands for the directory served as `https://static-aludes.aragon.es/floc/`.

### 1. User, directory and script

```sh
sudo useradd --system --create-home floc
sudo mkdir -p /opt/floc /var/www/static-aludes.aragon.es/floc
sudo chown floc:floc /var/www/static-aludes.aragon.es/floc
sudo nano /opt/floc/fetch-floc.py        # paste the content of scripts/fetch-floc.py
sudo chmod 0755 /opt/floc/fetch-floc.py
python3 -m py_compile /opt/floc/fetch-floc.py && echo OK
```

When pasting into `vi`, run `:set paste` first, otherwise it changes the indentation.

### 2. systemd units

`/etc/systemd/system/floc.service`:

```ini
[Unit]
Description=ALBINA: fetch FLOC (Atesmaps) observations to https://static-aludes.aragon.es/floc/
Wants=network-online.target
After=network-online.target

[Service]
Environment=ALBINA_FLOC_API_KEY=<the Aragón key>
Environment=ALBINA_FLOC_OUTPUT=/var/www/static-aludes.aragon.es/floc/$date_floc.json
ExecStart=/usr/bin/python3 /opt/floc/fetch-floc.py
ProtectSystem=full
ReadWritePaths=/var/www/static-aludes.aragon.es/floc/
TimeoutStartSec=5min
Type=oneshot
User=floc
WorkingDirectory=/opt/floc/
```

- Keep `$date` as written: systemd does not expand it, the script does.
- Any user on the server can read the key with `systemctl show floc.service`. To keep it root-only, put both variables into a `0600` file and use `EnvironmentFile=/etc/floc.env` instead of the `Environment=` lines.

`/etc/systemd/system/floc.timer`, every 5 minutes like `observations-fetch-snobs.timer`:

```ini
[Unit]
Description=ALBINA: fetch FLOC (Atesmaps) observations to https://static-aludes.aragon.es/floc/

[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
RandomizedDelaySec=30s

[Install]
WantedBy=timers.target
```

### 3. First run, then start the timer

```sh
sudo systemctl daemon-reload
sudo systemctl start floc.service
journalctl -u floc.service -n 20 --no-pager   # "Writing N observations to …/<today>_floc.json"
sudo systemctl enable --now floc.timer
systemctl list-timers floc.timer
```

### 4. Optional: backfill past days

The timer only writes today's file. To create the files of earlier days:

```sh
read -rsp 'FLOC key: ' ALBINA_FLOC_API_KEY; echo
export ALBINA_FLOC_API_KEY
export ALBINA_FLOC_OUTPUT='/var/www/static-aludes.aragon.es/floc/$date_floc.json'
d=2025-10-01
while [[ ! $d > $(date -I) ]]; do
  sudo -u floc --preserve-env=ALBINA_FLOC_API_KEY,ALBINA_FLOC_OUTPUT python3 /opt/floc/fetch-floc.py --end-date "$d"
  d=$(date -I -d "$d + 1 day")
done
unset ALBINA_FLOC_API_KEY
```

### 5. Website

The ES-AR website build must include `apis.snobs` → `https://static-aludes.aragon.es/floc/{date}_floc.json` in `config.ES-AR.json`. The mini-map below each ES-AR bulletin then shows the observations as blue markers.

## Field mapping

How our `GenericObservation` fields (`src/app/observations/models/generic-observation.model.ts`) are filled from FLOC:

| Our field                                     | Allowed values                                                                | FLOC source                                                                                                                | Status                           |
| --------------------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `$type`                                       | SimpleObservation, Avalanche, Profile, …                                      | filled forms (avalanche/accident → Avalanche, snowpack → Profile)                                                          | ✅ mapped                        |
| `eventDate`                                   | date                                                                          | `date` (observations without one are skipped)                                                                              | ✅ mapped                        |
| `locationName`, `latitude` / `longitude`      |                                                                               | `title`, geometry                                                                                                          | ✅ mapped                        |
| `authorName`                                  |                                                                               | `user.username` (not `annonymous`)                                                                                         | ✅ mapped                        |
| `content`                                     | free text                                                                     | `comments` of all filled forms                                                                                             | ✅ mapped                        |
| `$externalImgs`                               | URLs                                                                          | `imageUrls`                                                                                                                | ✅ mapped                        |
| `aspects`                                     | N … NW                                                                        | `orientation` (Spanish keys: SO→SW, O→W, NO→NW)                                                                            | ✅ mapped, keys to be confirmed  |
| `elevation`                                   | m                                                                             | `snowpack.altitude` (free text); `avalanche.height` (free text)                                                            | partly: only `snowpack.altitude` |
| `elevationLowerBound` / `elevationUpperBound` | m                                                                             | `avalanche.heightRange`, `snowpack.altitudeRange`                                                                          | ❓ codes unknown                 |
| `stability`                                   | good / fair / poor / very_poor                                                | `snowpack.cracks`, `woumpfs`, `compresionTest`, `extensionTest`, `handTest`, `avalanche.trigger`                           | ❓ codes unknown                 |
| `avalancheProblems`                           | new_snow, wind_slab, persistent_weak_layers, wet_snow, gliding_snow, cornices | `avalanche.avalancheType`, `snowpack.layerSnowType`, `avalanche.windExposure`, `quick.avalancheConditions` (readable keys) | ❓ codes unknown                 |
| `importantObservations`                       | SurfaceHoar, Graupel, StabilityTest, IceFormation, …                          | `snowpack.layerSnowType`; StabilityTest if a test is filled in                                                             | ❓ codes unknown                 |
| `personInvolvement`                           | Dead / Injured / Uninjured / No                                               | `accident.numOfDead`, `numOfInjured`, `numOfBuried` (plain counts)                                                         | not mapped yet, no codes needed  |
| `dangerPatterns`, `dangerSource`              |                                                                               | none                                                                                                                       | not derivable                    |
| `$extraDialogRows`                            | label/value, display only                                                     | filled forms, `quick.snowConditions`, `quick.dayType`, `snowpack.depth`                                                    | ✅ mapped                        |

The raw payload (`$data`) is not shipped, the same as snobs.

## Unknown codes

The `observationTypes.*.values` contain numeric codes and `type_N` / `range_N` keys. The API docs don't document them. The values seen are from the 100 most recent observations of the ES-AR key (2026-11-26).

### Relevant: they would fill our structured fields

| Field                     | Values seen                            | Would give us                                                |
| ------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| `avalanche.avalancheType` | type_1, type_2, type_4, type_7, type_9 | avalanche problem (slab / loose / wet / glide?)              |
| `avalanche.trigger`       | 1, 2                                   | stability (natural vs. human-triggered?)                     |
| `avalanche.windExposure`  | 1, 2, 3, 4                             | wind slab problem                                            |
| `avalanche.heightRange`   | range_1, range_2, range_3              | elevation band                                               |
| `snowpack.altitudeRange`  | range_1 … range_4                      | elevation band                                               |
| `snowpack.layerSnowType`  | type_1 … type_6                        | persistent weak layers, surface hoar, graupel                |
| `snowpack.cracks`         | 1, 2                                   | stability (shooting cracks yes/no?)                          |
| `snowpack.woumpfs`        | 2                                      | stability (whumpfs yes/no?)                                  |
| `snowpack.compresionTest` | 1, 2, 4                                | stability, important observation StabilityTest               |
| `snowpack.extensionTest`  | 2, 3                                   | stability, important observation StabilityTest               |
| `snowpack.handTest`       | 1, 2, 3, 4, 5                          | stability                                                    |
| `accident.avalancheSize`  | size_1 … size_5                        | avalanche size (EAWS 1–5?), only shown in the dialog details |

Also to confirm: the `orientation` keys `SO`, `O`, `NO` mean SW, W, NW.

### Nice to have: display only

`quick.activityType` (1, 2, 3, 4, 6, 7), `avalanche.amount` (1, 2, 3), `avalanche.when` (1, 2, 3), `weather.skyCondition` (1–6), `weather.precipitationType` (1, 4), `weather.windSpeed` (1, 2, 3), `snowpack.snowHumidity` (1, 2, 3).

### Not needed

| Form      | Fields                                                                                                                                                       |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| quick     | `ridingQuality`                                                                                                                                              |
| avalanche | `obsType`, `geoAccuracy`, `dangerLevel` (always `{}`)                                                                                                        |
| accident  | `activityType`, `accidentOrigin` (always 1, probably a default), `terrainTraps`                                                                              |
| snowpack  | `geoAccuracy`, `layerHardness`, `weakLayerHardness`, `weakLayerHumidity`, `extensionTestResistance`, `fractureType`, `fractureTypeCt`, `fractureTypeCtValue` |
| weather   | `snowIntensity`, `rainIntensity`, `windCarry`, `tempChange`                                                                                                  |
| user      | `Ta` / `Ra` (experience; scale unknown, e.g. 0.5, 2.5, 14)                                                                                                   |

### Free-text numbers

`snowpack.altitude`/`depth`, `avalanche.height`/`width`/`length`/`inclination` and `weather.temp` are strings with mixed units and formats ("2450 m", "35°-40°", "6,3", "5-10cm"), so they only parse reliably when they hold a plain number.
