-- ADR-0277, крок 3: фото відкриває вхід людини, а не посилання.
--
-- Портал уже просить усі фото дверима `authenticated`, де сховище звіряє
-- політики `storage.objects` (член порталу бачить лише файли своєї пари).
-- Публічна адреса в таблицях лишається ім'ям файлу й сама нічого не відкриває.
--
-- Повернути назад: `public = true` для потрібного кошика; файли не змінюються.
update storage.buckets set public = false
where id in ('plan-covers', 'media-posters', 'wishlist-photos', 'map-photos', 'photo-calendar', 'family_photos')
  and public;
