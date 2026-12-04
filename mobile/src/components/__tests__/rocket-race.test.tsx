import { fireEvent, render, screen } from '@testing-library/react-native';

import { RocketRace } from '@/components/rocket-race';
import { rankFuel, type FuelRow } from '@/lib/fuel';

function athlete(code: string, name: string, weeks: number, goals: number, isMe = false): FuelRow {
  return { participantCode: code, name, weeks, goals, reflected: false, isMe };
}

const SQUAD = rankFuel([
  athlete('JA-01', 'Jacob', 1, 0),
  athlete('J-01', 'Jeongho', 3, 3),
  athlete('T-01', 'Theo', 2, 2, true),
  athlete('B-01', 'Budi', 0, 0),
]);

/** The race only draws once it knows how wide it is. */
async function drawn(rows = SQUAD, width = 360) {
  await render(<RocketRace rows={rows} />);
  await fireEvent(screen.getByTestId('rocket-race'), 'layout', {
    nativeEvent: { layout: { width, height: 400, x: 0, y: 0 } },
  });
}

describe('RocketRace', () => {
  it('gives every athlete a lane, highest rocket first', async () => {
    await drawn();
    const lanes = screen.getAllByTestId(/^rocket-lane-/).map((l) => l.props.testID);
    expect(lanes).toEqual(['rocket-lane-J-01', 'rocket-lane-T-01', 'rocket-lane-JA-01', 'rocket-lane-B-01']);
  });

  it('says each rocket’s fuel under it', async () => {
    await drawn();
    expect(screen.getByTestId('rocket-fuel-J-01')).toHaveTextContent('6/9');
    expect(screen.getByTestId('rocket-fuel-T-01')).toHaveTextContent('4/9');
    expect(screen.getByTestId('rocket-fuel-B-01')).toHaveTextContent('0/9');
  });

  it('marks the athlete’s own rocket', async () => {
    await drawn();
    expect(screen.getAllByText('You')).toHaveLength(1);
    expect(screen.getByTestId('rocket-lane-T-01')).toHaveTextContent(/You/);
  });

  it('reads each rocket out in words for a screen reader', async () => {
    await drawn();
    expect(screen.getByTestId('rocket-lane-J-01').props.accessibilityLabel).toBe(
      'Jeongho: 6 of 9 fuel, In space'
    );
    expect(screen.getByTestId('rocket-lane-T-01').props.accessibilityLabel).toBe(
      'Theo (You): 4 of 9 fuel, Through the clouds'
    );
    expect(screen.getByTestId('rocket-lane-B-01').props.accessibilityLabel).toBe(
      'Budi: 0 of 9 fuel, On the launch pad'
    );
  });

  it('gives a shared position to equal tanks', async () => {
    await drawn(
      rankFuel([athlete('JA-01', 'Jacob', 2, 1), athlete('T-01', 'Theo', 1, 2), athlete('B-01', 'Budi', 1, 0)])
    );
    expect(screen.getByTestId('rocket-lane-JA-01')).toHaveTextContent(/^1st/);
    expect(screen.getByTestId('rocket-lane-T-01')).toHaveTextContent(/^1st/);
    expect(screen.getByTestId('rocket-lane-B-01')).toHaveTextContent(/^3rd/);
  });

  it('marks the orbit line at the top of the sky', async () => {
    await drawn();
    expect(screen.getByText('ORBIT')).toBeTruthy();
  });
});
