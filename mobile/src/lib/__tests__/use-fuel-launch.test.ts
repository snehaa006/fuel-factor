import { act, renderHook, waitFor } from '@testing-library/react-native';

import { fetchMyFuel } from '@/lib/fuel';
import { useFuelLaunch } from '@/lib/use-fuel-launch';

jest.mock('@/lib/fuel', () => ({ fetchMyFuel: jest.fn() }));

const mockFuel = fetchMyFuel as jest.MockedFunction<typeof fetchMyFuel>;

beforeEach(() => jest.clearAllMocks());

/** The hook, with its first reading of the tank already taken. */
async function launcher(first: number | null) {
  mockFuel.mockResolvedValueOnce(first);
  const hook = await renderHook(() => useFuelLaunch());
  await waitFor(() => expect(mockFuel).toHaveBeenCalledTimes(1));
  return hook;
}

describe('useFuelLaunch', () => {
  it('launches when the save put fuel in the tank', async () => {
    const { result } = await launcher(3);
    mockFuel.mockResolvedValueOnce(4);
    await act(() => result.current.check('week'));
    expect(result.current.launch).toEqual({ reason: 'week', from: 3, to: 4 });
  });

  it('does not launch for a save that added nothing', async () => {
    // A check-in edited a second time, or a challenge ticked on another day
    // of a week already done.
    const { result } = await launcher(4);
    mockFuel.mockResolvedValueOnce(4);
    await act(() => result.current.check('week'));
    expect(result.current.launch).toBeNull();
  });

  it('measures the next launch from the last one', async () => {
    const { result } = await launcher(1);
    mockFuel.mockResolvedValueOnce(2);
    await act(() => result.current.check('goal'));
    await act(async () => result.current.dismiss());
    mockFuel.mockResolvedValueOnce(3);
    await act(() => result.current.check('reflection'));
    expect(result.current.launch).toEqual({ reason: 'reflection', from: 2, to: 3 });
  });

  it('is silent when the tank cannot be read', async () => {
    const { result } = await launcher(2);
    mockFuel.mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.check('week'));
    expect(result.current.launch).toBeNull();
  });

  it('is silent when it never got a first reading', async () => {
    mockFuel.mockRejectedValueOnce(new Error('offline'));
    const { result } = await renderHook(() => useFuelLaunch());
    await waitFor(() => expect(mockFuel).toHaveBeenCalledTimes(1));
    mockFuel.mockResolvedValueOnce(5);
    await act(() => result.current.check('week'));
    expect(result.current.launch).toBeNull();
  });

  it('has no rocket for an account on no squad', async () => {
    const { result } = await launcher(null);
    mockFuel.mockResolvedValueOnce(null);
    await act(() => result.current.check('goal'));
    expect(result.current.launch).toBeNull();
  });

  it('puts the launch away', async () => {
    const { result } = await launcher(0);
    mockFuel.mockResolvedValueOnce(1);
    await act(() => result.current.check('goal'));
    expect(result.current.launch).not.toBeNull();
    await act(async () => result.current.dismiss());
    expect(result.current.launch).toBeNull();
  });
});
