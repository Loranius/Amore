# Ресурси «Зони»

Збирають локації для `zone.html` (ADR-0303). Гра бачить лише результат —
`src/features/zone/locations/<місце>/assets/`. Кожне місце будується двічі:
`now` — яким воно є, `then` — яким було. Спільне: `kit.py` (сітки), `fabric.py` (фактури),
`light.py` (запікання), `packing.py` (файл для гри),
`outdoors.py` (місця просто неба: рослини, стовпи, світло, пакунок). Потрібні `bpy`, `numpy`, `scipy`, `pillow`, `shapely`, `scikit-image`.

## Центр Прип'яті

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

## Рудий ліс

```bash
G=src/features/zone/locations/lis/assets
python $Z/textures_lis.py $W/tex-lis && cp $W/tex-lis/*.webp $G/
python $Z/foliage.py $W lis           # атлас рослин; `… lis youngpine` перемальовує один вид
for E in now then; do
  python $Z/lis.py $W build $E        # предмети, рослини, маска землі
  python $Z/lis.py $W bake near 24 $E # предмети: світло у вершини
  python $Z/lis.py $W bake ground 24 $E
done
python $Z/lis.py $W pack $G
```

План — `lis_plan.json` (OpenStreetMap: дорога, колія, опори, межі лісу).

## КПП «Дитятки»

```bash
G=src/features/zone/locations/dytiatky/assets
python $Z/foliage.py $W dyt           # атлас рослин
for E in now then; do
  python $Z/dytiatky.py $W build $E
  python $Z/dytiatky.py $W bake near 16 $E
  python $Z/dytiatky.py $W bake ground 16 $E
done
python $Z/dytiatky.py $W pack $G
```

План — `dytiatky_plan.json` (OpenStreetMap: дорога, будівлі, щогли, лінія 110 кВ, межі лісу).
Фактури — ті, що вже є в міста й лісу.

## Ківш

```bash
G=src/features/zone/locations/kivsh/assets
python $Z/textures_kivsh.py $W/tex-kiv && cp $W/tex-kiv/*.webp $G/
for E in now then; do
  python $Z/kivsh.py $W build $E
  python $Z/kivsh.py $W bake near 16 $E
  python $Z/kivsh.py $W bake ground 16 $E
done
python $Z/kivsh.py $W pack $G
```

## Секрети

```bash
python $Z/eggs.py src/features/zone/locations/secrets/assets          # усі десять наборів
python $Z/eggs.py src/features/zone/locations/secrets/assets forest   # або лише один (van | forest | yard | city | flat | pool | board | corridor | wall | studio)
```

Людей і тварин ліпить `folk.py`: тіло — об'єднані капсули, з яких знімається одна поверхня, далі одяг, волосся
й шерсть. Частини, що рухаються, лежать окремими сітками, їхні суглоби — в заголовку файла (`joints`).

Картини в рамі коридору знімає сама гра, тож після зміни черниці їх треба зібрати знову:

```bash
node scripts/live/zone-portrait.mjs $W/port
python $Z/portrait.py $W/port src/features/zone/locations/secrets/assets
```

План — `kivsh_plan.json` (OpenStreetMap: місце ківша, гаражі, дороги, просіки, межі лісу). Атлас рослин —
Рудого лісу: спершу зберіть його (`foliage.py $W lis`), своєї копії тут нема.

## Квартира

```bash
G=src/features/zone/locations/kvartyra/assets
python $Z/textures_kvartyra.py $W/tex-kva && cp $W/tex-kva/*.webp $G/
python $Z/cat.py $W                   # кіт на підвіконні
for E in now then; do
  python $Z/kvartyra.py $W build $E
  python $Z/kvartyra.py $W bake 1024 32 $E   # карта світла кімнат: вікна, лампи, відбите
done
python $Z/kvartyra.py $W pack $G
node scripts/live/zone-mirror.mjs $W/mirror  # відбитки в дзеркалах знімає сама гра, тож — останніми
python $Z/mirror.py $W/mirror $G
```

Справжнього плану тут нема: планування типове, кімнати складено за фото різних квартир. Фасади, дерева й
земля за вікнами — позичені в центру Прип'яті.

## «Лазурний»

```bash
G=src/features/zone/locations/lazurnyi/assets
python $Z/textures_lazurnyi.py $W/tex-laz
for E in now then; do                 # `now` перша: вона ж будує двір, рослини й банку з маскою
  python $Z/lazurnyi.py $W build $E
  python $Z/lazurnyi.py $W bake 2048 32 $E   # менша карта для зали не годиться: поля розгорток розраховано на 2048
done
python $Z/lazurnyi.py $W pack $G
```

Потрібен `leaves.json` із `foliage.py`; фарба, штукатурка, фасади й земля — позичені в квартири та центру
Прип'яті. Воду не моделюють: її дно, вікна й стелю рахує `render/water.ts` за тими самими числами з `places.json`.

## Щит керування

```bash
G=src/features/zone/locations/shchyt/assets
python $Z/textures_shchyt.py $W/tex-shc    # атлас приладів, мнемотабло, сельсини, підлога, фарба
for E in now then; do                      # `now` заразом будує пульт до лазера й сліди до нього
  python $Z/shchyt.py $W build $E
  python $Z/shchyt.py $W bake 1536 28 $E
done
python $Z/shchyt.py $W pack $G
```

Місце кожного приладу в атласі — таблиця `GEAR`, спільна для фактур і моделі: новий прилад — новий рядок там,
малюнок у `gear()` і виклик `device()` у `wall()` чи `consoles()`. Скільки клітинок у мнемотабло, стільки ж
лампочок блимає в шейдері (`CELLS` у `locations/shchyt/index.ts`).

## Коридор зі «слоновою ногою»

```bash
G=src/features/zone/locations/noha/assets
python $Z/textures_noha.py $W/tex-noh      # стіни в кіптяві, підлога, маса, метласька плитка
for E in now then; do                      # `now` заразом будує ящик, баночку й сліди
  python $Z/noha.py $W build $E
  python $Z/noha.py $W bake 1536 28 $E
done
python $Z/noha.py $W pack $G
```

Маса ліпиться сітками з власною розгорткою (`clay`): прямокутник у карті світла задано пікселями згори аркуша, грані
лягають нижче рядка `TALL`. Після зміни форми дивись на рядок «лицем назовні»: там має бути майже одиниця.

## Двір четвертого блока

```bash
G=src/features/zone/locations/reaktor/assets
python $Z/textures_reaktor.py $W/tex-rea   # опалубка саркофага, шкіра арки, панелі, плити підлоги
for E in now then; do                      # `now` заразом будує пробовідбірник, стенд, стіл і флакон
  python $Z/reaktor.py $W build $E
  python $Z/reaktor.py $W bake 1536 28 $E
done
python $Z/reaktor.py $W pack $G
```

Рослинам потрібен атлас `$W/leaves.json` і `$W/leaves.webp`, той самий, що й для Прип'яті. Прожектори під аркою — `FLOODS`,
скільки їхнього світла вважати повним — `FULL`. Споруда велика, тож густота карти світла спадає з відстанню від точок
огляду (`weight`): зміниш точки — запечи знову.

## Фотоательє

```bash
G=src/features/zone/locations/labor/assets
node scripts/live/zone-frames.mjs $W/frames       # кадри самої гри для стін, плівки й контактного аркуша
python $Z/textures_labor.py $W/tex-lab $W/frames  # тло, атлас кадрів
for E in now then; do                             # `now` заразом будує проявник і вулицю за вітриною
  python $Z/labor.py $W build $E
  python $Z/labor.py $W bake 1536 28 $E
done
python $Z/labor.py $W pack $G
```

## Вечір на площі

```bash
python $Z/evening.py $W plan                      # точки, мотузки, лампи → final/places.json
for T in near ground; do python $Z/scene.py $W bake $T 12 dusk; done
python $Z/evening.py $W pack src/features/zone/locations/final/assets
```

Сітки й рослини беруться готові з Прип'яті: перебудував її — запечи й вечір. Зрушив стовпчик, мотузку чи лампу —
теж. Провідницю й підписи точок можна рухати без запікання.

## Що пам'ятати

Змінилась форма чи рослини — світло запекти знову. `places.json` кожного місця спільний із грою: точки огляду,
лінії, які рослини не мають закривати, місця знахідок, напрямок сонця.
