# Проба сцен для кристала й дерева

`scene-worlds.patch` — чернетка трьох світів (озеро, вершина, летючий острів), з якої власнику показано картинки 2026-12-25. У продукті її нема: це не реалізація, а матеріал для вибору. Щойно сцену вибрано й зроблено в `src/`, теку треба видалити.

Подивитись: `git apply tools/scene_worlds/scene-worlds.patch`, `npm run dev`, далі `scene-lab.html?scene=lake|peak|isle&species=crystal|tree&theme=dark|light`. Прибрати: `git apply -R` з тим самим файлом.
