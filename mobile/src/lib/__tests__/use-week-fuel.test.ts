import { act, renderHook, waitFor } from '@testing-library/react-native';

import { completeChallenge, fetchWeek, setChallengePhoto, undoChallenge } from '@/lib/learn';
import { uploadChallengePhoto } from '@/lib/photos';
import { todayIso } from '@/lib/today';
import { useWeek } from '@/lib/use-learn';

jest.mock('@/lib/learn', () => ({
  ...jest.requireActual('@/lib/learn'),
  fetchWeek: jest.fn(),
  completeChallenge: jest.fn(),
  undoChallenge: jest.fn(),
  setChallengePhoto: jest.fn(),
}));
jest.mock('@/lib/food', () => ({ listFoods: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/lib/photos', () => ({
  uploadChallengePhoto: jest.fn(),
  signedPhotoUrl: jest.fn(() => Promise.resolve('https://example.test/photo')),
  removeChallengePhoto: jest.fn(),
}));

const mockFetchWeek = fetchWeek as jest.MockedFunction<typeof fetchWeek>;
const mockComplete = completeChallenge as jest.MockedFunction<typeof completeChallenge>;
const mockUndo = undoChallenge as jest.MockedFunction<typeof undoChallenge>;
const mockSetPhoto = setChallengePhoto as jest.MockedFunction<typeof setChallengePhoto>;
const mockUpload = uploadChallengePhoto as jest.MockedFunction<typeof uploadChallengePhoto>;

function weekDone(completedOn: string | null) {
  return {
    week: { weekNumber: 1, theme: 'Carbohydrates', challenge: 'Add rice', challengeId: 'c1', unlocked: true },
    cards: [],
    completedOn,
    photoPath: null,
  };
}

async function week(completedOn: string | null) {
  mockFetchWeek.mockResolvedValue(weekDone(completedOn));
  const onDone = jest.fn();
  const hook = await renderHook(() => useWeek(1, 'p-theo', onDone));
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  return { ...hook, onDone };
}

beforeEach(() => jest.clearAllMocks());

describe('a challenge done fuels the rocket', () => {
  it('says so once the database has taken the tick', async () => {
    mockComplete.mockResolvedValue(undefined as never);
    const { result, onDone } = await week(null);
    await act(async () => result.current.toggleChallenge());
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it('says nothing for an undo', async () => {
    mockUndo.mockResolvedValue(undefined as never);
    const { result, onDone } = await week(todayIso());
    await act(async () => result.current.toggleChallenge());
    await waitFor(() => expect(mockUndo).toHaveBeenCalled());
    expect(onDone).not.toHaveBeenCalled();
  });

  it('says nothing for a tick the database refused', async () => {
    mockComplete.mockRejectedValue(new Error('permission denied'));
    const { result, onDone } = await week(null);
    await act(async () => result.current.toggleChallenge());
    await waitFor(() => expect(result.current.status === 'ready' && result.current.detail.completedOn).toBe(null));
    expect(onDone).not.toHaveBeenCalled();
  });

  it('says so for a photo, which marks the day done', async () => {
    mockUpload.mockResolvedValue('p-theo/c1/photo.jpg');
    mockSetPhoto.mockResolvedValue(undefined as never);
    const { result, onDone } = await week(null);
    await act(async () => result.current.attachPhoto({ uri: 'file:///photo.jpg' } as never));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });
});
