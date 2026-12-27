import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { accusativeName, escapeHtml } from '../../supabase/functions/_shared/telegramText';
import { buildText, reminderTargets } from '../../supabase/functions/event-reminders/reminderRules';

const read = (name: string) => readFileSync(join(__dirname, '../../supabase/functions', name), 'utf8');

describe('слова пари в Telegram (ADR-0300)', () => {
  it('знахідний відмінок — для будь-якої пари', () => {
    const forms = {
      Лєна: 'Лєну', Діма: 'Діму', Ольга: 'Ольгу', Марія: 'Марію', Кирило: 'Кирила',
      Андрій: 'Андрія', Василь: 'Василя', Олег: 'Олега', Ігор: 'Ігоря', Ілля: 'Іллю',
      Любов: 'Любов', Marta: 'Marta',
    };
    for (const [name, form] of Object.entries(forms)) expect(accusativeName(name)).toBe(form);
  });

  it('нагадування каже ім’я у відмінку, а «<» у назві не ламає розмітку', () => {
    const pair = [{ id: 7, name: 'Ольга', chat_id: 'a' }, { id: 8, name: 'Кирило', chat_id: 'b' }];
    const [target] = reminderTargets({ type: 'birthday', person_user_id: 8 }, pair);
    expect(target?.recipient.id).toBe(7);
    const text = buildText({ title: 'Свято <3', description: 'торт & свічки' }, '1 січня', 'today', target!.personName);
    expect(text).toBe('🔴 <b>СЬОГОДНІ — «Свято &lt;3»</b>\n📌 Привітай Кирила!\n💬 торт &amp; свічки');
    expect(escapeHtml(null)).toBe('');
  });

  it('db-notify не вставляє в розмітку жодного сирого поля', () => {
    const lines = read('db-notify/index.ts').split('\n');
    const raw = lines.filter((line) => /\$\{(record|goal|dt|owner|buyer|author|reserver|uploader)\??\.(name|title|description|comment|category|place|url|link|proposed_by)\b(?! \?)/.test(line));
    expect(raw).toEqual([]);
  });
});
