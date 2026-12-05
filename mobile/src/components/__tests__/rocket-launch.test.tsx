import { fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { RocketLaunch } from '@/components/rocket-launch';
import { Rocket } from '@/components/rocket';

describe('RocketLaunch', () => {
  it('draws nothing without a launch', async () => {
    await render(<RocketLaunch launch={null} onClose={jest.fn()} />);
    expect(screen.queryByTestId('rocket-launch')).toBeNull();
  });

  it('says what fuelled it and where the rocket is now', async () => {
    await render(<RocketLaunch launch={{ reason: 'week', from: 2, to: 3 }} onClose={jest.fn()} />);
    expect(screen.getByTestId('rocket-launch-plus')).toHaveTextContent('+1 FUEL');
    expect(screen.getByTestId('rocket-launch-reason')).toHaveTextContent('Week checked in');
    expect(screen.getByTestId('rocket-launch-stage')).toHaveTextContent('Through the clouds · 3 of 9 fuel');
    expect(screen.getByTestId('rocket-launch-rocket')).toBeTruthy();
  });

  it('names the challenge and the reflection', async () => {
    const { rerender } = await render(
      <RocketLaunch launch={{ reason: 'goal', from: 0, to: 1 }} onClose={jest.fn()} />
    );
    expect(screen.getByTestId('rocket-launch-reason')).toHaveTextContent('Challenge done');
    expect(screen.getByTestId('rocket-launch-stage')).toHaveTextContent('Lift-off · 1 of 9 fuel');
    await rerender(<RocketLaunch launch={{ reason: 'reflection', from: 8, to: 9 }} onClose={jest.fn()} />);
    expect(screen.getByTestId('rocket-launch-reason')).toHaveTextContent('Reflection finished');
    expect(screen.getByTestId('rocket-launch-stage')).toHaveTextContent('In orbit · 9 of 9 fuel');
  });

  it('goes to the race, or back to what the athlete was doing', async () => {
    const onClose = jest.fn();
    const onSeeRace = jest.fn();
    await render(
      <RocketLaunch launch={{ reason: 'goal', from: 3, to: 4 }} onClose={onClose} onSeeRace={onSeeRace} />
    );
    await fireEvent.press(screen.getByTestId('rocket-launch-see-race'));
    expect(onSeeRace).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('rocket-launch-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('offers no way to the race when there is none', async () => {
    await render(<RocketLaunch launch={{ reason: 'goal', from: 3, to: 4 }} onClose={jest.fn()} />);
    expect(screen.queryByTestId('rocket-launch-see-race')).toBeNull();
  });
});

describe('Rocket', () => {
  it('is as tall as the drawing, with room for the flames when lit', async () => {
    await render(
      <View>
        <Rocket width={50} firing testID="lit" />
        <Rocket width={50} firing={false} testID="cold" />
      </View>
    );
    // 160/100 of the width for the body; the cold rocket has no flames below.
    expect(screen.getByTestId('cold')).toHaveStyle({ width: 50, height: 80 });
    expect(screen.getByTestId('lit')).toHaveStyle({ width: 50, height: 80 + 80 * 0.32 });
  });
});
