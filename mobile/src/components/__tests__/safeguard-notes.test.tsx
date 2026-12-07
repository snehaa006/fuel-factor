import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { GapReport } from '@/components/gap-report';
import { LessonCard } from '@/components/lesson-card';
import { EducationNote, SupplementNote } from '@/components/safeguard-notes';
import { analyse, type GapDay } from '@/lib/gaps';
import type { LessonCard as Card } from '@/lib/learn';
import { DEMO_FOODS } from '@/lib/__fixtures__/today';

/**
 * The clinical safeguards that are lines on a screen (4 December 2026).
 */

const day = (over: Partial<GapDay> = {}): GapDay => ({
  date: '2026-11-01',
  dayType: 'training',
  carbs: 200,
  protein: 100,
  carbsUnknown: 0,
  proteinUnknown: 0,
  ...over,
});

// 60 kg on a training day: 300–420 g carbohydrate, so 200 g is under it.
const analysis = analyse([day(), day({ date: '2026-11-02' })], 60, '2026-11-01', '2026-11-14');

describe('the two lines', () => {
  it('says the app is education, not a clinical service', async () => {
    await render(<EducationNote />);
    expect(screen.getByTestId('education-note')).toHaveTextContent(
      'Fuel Factor is a nutrition education tool, not a clinical service'
    );
  });

  it('says to speak to a doctor before any supplement', async () => {
    await render(<SupplementNote />);
    expect(screen.getByTestId('supplement-note')).toHaveTextContent(
      'Speak to a doctor before starting any supplement'
    );
  });
});

describe('the gap charts an athlete reads', () => {
  it('says what to add, never that a day fell below', async () => {
    await render(<GapReport analysis={analysis} reader="athlete" />);
    expect(screen.getByTestId('gap-carb-headline')).toHaveTextContent(
      /^On 2 of 2 recorded days, adding about 100 g more carbohydrate would reach the programme’s band\.$/
    );
    expect(screen.queryByText(/fell below/)).toBeNull();
  });

  it('keys a day under the band as room to add, not as below it', async () => {
    await render(<GapReport analysis={analysis} reader="athlete" />);
    await fireEvent.press(screen.getByTestId('gaps-key-toggle'));
    expect(screen.getByText('Room to add more')).toBeTruthy();
    expect(screen.queryByText('Below it')).toBeNull();
  });

  it('carries the education line', async () => {
    await render(<GapReport analysis={analysis} reader="athlete" testID="gaps" />);
    expect(screen.getByTestId('gaps-education')).toHaveTextContent(/not a clinical service/);
  });

  it('leaves the coach’s reading as it was', async () => {
    await render(<GapReport analysis={analysis} reader="coach" />);
    expect(screen.getByTestId('gap-carb-headline')).toHaveTextContent(/fell below the programme’s carbohydrate band/);
    await fireEvent.press(screen.getByTestId('gaps-key-toggle'));
    expect(screen.getByText('Below it')).toBeTruthy();
  });
});

describe('a lesson card about a supplement', () => {
  const card = (over: Partial<Card>): Card => ({
    id: 'c1',
    kind: 'intro',
    heading: null,
    body: null,
    sourceNote: null,
    points: [],
    ...over,
  });

  it('carries the doctor line', async () => {
    await render(
      <LessonCard
        card={card({
          heading: 'Food first',
          body: "Only supplement what food cannot fix. For this group, that's Vitamin D.",
        })}
        foods={DEMO_FOODS}
        testID="card"
      />
    );
    expect(within(screen.getByTestId('card')).getByTestId('card-supplement')).toHaveTextContent(
      'Speak to a doctor before starting any supplement'
    );
  });

  it('carries it for a dose that never says the word', async () => {
    await render(
      <LessonCard
        card={card({
          kind: 'timing',
          heading: 'Vitamin D',
          points: [
            {
              id: 'p1',
              label: 'Who',
              value: null,
              detail: 'All athletes should consider 1,000–2,000IU D3.',
            },
          ],
        })}
        foods={DEMO_FOODS}
        testID="card"
      />
    );
    expect(screen.getByTestId('card-supplement')).toBeTruthy();
  });

  it('leaves a card about food alone', async () => {
    await render(
      <LessonCard
        card={card({ heading: 'Add one carb to every meal', body: 'Nasi, ubi jalar or roti all count.' })}
        foods={DEMO_FOODS}
        testID="card"
      />
    );
    expect(screen.queryByTestId('card-supplement')).toBeNull();
  });
});
