import { describe, expect, it } from 'vitest';
import { wishCardStatusLabel } from './wishCardPresentation';

const base = {
  completionMode: 'gift' as const,
  status: 'visible' as const,
  reserved: false,
  canManageReservation: false,
};

describe('стан бажання словами', () => {
  it('своє вільне бажання стану не має, спільне назване спільним', () => {
    expect(wishCardStatusLabel({ ...base, context: 'me' })).toBeNull();
    expect(wishCardStatusLabel({ ...base, context: 'shared', completionMode: 'shared' })).toBe('Спільне');
  });

  it('бажання партнера: доступне, моє в роботі, куплене', () => {
    expect(wishCardStatusLabel({ ...base, context: 'partner' })).toBe('Доступне');
    const mine = { ...base, context: 'partner' as const, reserved: true, canManageReservation: true };
    expect(wishCardStatusLabel({ ...mine, status: 'reserved' })).toBe('Дарую я');
    expect(wishCardStatusLabel({ ...mine, status: 'purchased' })).toBe('Куплено');
  });
});
