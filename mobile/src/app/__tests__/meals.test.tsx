import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import Meals from '@/app/meals';
import { resetPreferencesForTests, setLanguage } from '@/lib/preferences';
import type { MealTemplatesState } from '@/lib/meal-templates';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: jest.fn() }) }));

let mockState: MealTemplatesState = { status: 'loading' };
jest.mock('@/lib/meal-templates', () => ({ useMealTemplates: () => mockState }));

const GAME_DAY = {
  code: 'game_day',
  title: 'Game day',
  titleId: 'Hari pertandingan',
  intro: "Even if it's just a training session, treat it like a game.",
  introId: 'Walau hanya sesi latihan, perlakukan seperti pertandingan.',
  source: 'week-4-slides',
  steps: [
    {
      position: 1,
      timeLabel: 'NIGHT BEFORE',
      timeLabelId: 'MALAM SEBELUMNYA',
      heading: 'Carb-load dinner + 8–9 hrs sleep',
      headingId: 'Makan malam tinggi karbohidrat + tidur 8–9 jam',
      detail: 'Bigger rice portion. Nasi (rice) + ayam (chicken) + sayur (veg). No new foods.',
      detailId: 'Porsi nasi lebih besar. Nasi + ayam + sayur. Jangan coba makanan baru.',
    },
  ],
};

beforeEach(async () => {
  mockState = { status: 'ready', templates: [GAME_DAY] };
  resetPreferencesForTests();
  await AsyncStorage.clear();
});

describe('the meal templates screen', () => {
  it('says the templates are general, not a personal plan', async () => {
    await render(<Meals />);
    expect(screen.getByText(/The same for every athlete\. Not a personal plan/)).toBeTruthy();
  });

  it('keeps the rule every template follows: a carb and a protein at every meal', async () => {
    await render(<Meals />);
    expect(screen.getByTestId('meals-rule')).toHaveTextContent(/Add One Carb to Every Meal.*Add One Protein Source to Every Meal/);
  });

  it('shows each template’s steps and where they come from, a tap away', async () => {
    await render(<Meals />);
    expect(screen.queryByText('From the week 4 slides')).toBeNull();
    await fireEvent.press(screen.getByTestId('meal-template-game_day-toggle'));
    expect(screen.getByTestId('meal-template-game_day')).toHaveTextContent(/NIGHT BEFORE.*Carb-load dinner/);
    expect(screen.getByText('From the week 4 slides')).toBeTruthy();
  });

  it('reads in Bahasa', async () => {
    await act(async () => setLanguage('id'));
    await render(<Meals />);
    expect(screen.getByText('Hari pertandingan')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('meal-template-game_day-toggle'));
    expect(screen.getByText('MALAM SEBELUMNYA')).toBeTruthy();
    expect(screen.getByText('Dari slide minggu 4')).toBeTruthy();
  });

  it('says so when the templates cannot load', async () => {
    mockState = { status: 'error', message: 'network down' };
    await render(<Meals />);
    expect(screen.getByTestId('meals-error')).toBeTruthy();
  });
});
