# Ресурси «Зони»

Збирають центр Прип'яті для `zone.html` (ADR-0303, поправка 2). Гра бачить лише результат —
`src/features/zone/locations/pripyat/assets/`. Місто будується двічі:
`now` — занедбане, `then` — ціле. Потрібні `bpy`, `numpy`, `scipy`, `pillow`, `shapely`, `scikit-image`.

```bash
W=/tmp/zone   # робоча тека
G=src/features/zone/locations/pripyat/assets
Z=tools/zone_assets
python $Z/textures.py $W/tex          # фактури обох міст
python $Z/foliage.py  $W              # атлас рослин
python $Z/wheel.py model.glb $W       # колесо з моделі CC BY (див. CREDITS.md)
python $Z/props.py    $W              # букет, щит афіші, пелюстки
for E in now then; do
  python $Z/pripyat.py $W $E          # будівлі
  python $Z/scene.py   $W plant $E    # рослини й маска землі
  python $Z/scene.py   $W bake near 32 $E
  python $Z/scene.py   $W bake ground 32 $E
done
cp $W/tex/*.webp $G/ && python $Z/scene.py $W pack $G
python $Z/dog.py $W src/features/zone/locations/assets/dog.bin   # провідниця
```

Змінилась форма чи рослини — світло запекти знову. `places.json` спільний із грою: точки огляду,
лінії, які рослини не мають закривати, місця знахідок, напрямок сонця.
