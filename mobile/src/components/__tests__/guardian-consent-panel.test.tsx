import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { isConsentExempt } from '@/components/guardian-gate';
import { GuardianConsentPanel } from '@/components/guardian-consent-panel';
import {
  fetchMyGuardianConsent,
  withdrawGuardianConsent,
  type ConsentRecord,
} from '@/lib/guardian-consent';

jest.mock('@/lib/guardian-consent', () => ({
  ...jest.requireActual('@/lib/guardian-consent'),
  fetchMyGuardianConsent: jest.fn(),
  withdrawGuardianConsent: jest.fn(),
}));

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

const mockFetch = fetchMyGuardianConsent as jest.MockedFunction<typeof fetchMyGuardianConsent>;
const mockWithdraw = withdrawGuardianConsent as jest.MockedFunction<typeof withdrawGuardianConsent>;

const RECORD: ConsentRecord = {
  participantId: 'p1',
  athleteName: 'Theo',
  guardianName: 'Parent Example',
  relationship: 'mother',
  guardianContact: '0812 0000 0000',
  signedAt: '2026-12-04T09:00:00Z',
  withdrawnAt: null,
  supersededAt: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockResolvedValue({ kind: 'given', record: RECORD });
  mockWithdraw.mockResolvedValue(undefined);
});

/**
 * Withdrawing has to be as easy as giving (UU PDP 2022): on the athlete's
 * Profile, two taps, no reason asked.
 */
describe('the consent on Profile', () => {
  it('says who gave it, and when', async () => {
    await render(<GuardianConsentPanel />);
    await waitFor(() =>
      expect(screen.getByTestId('profile-guardian-status')).toHaveTextContent(/Parent Example/)
    );
  });

  it('asks before withdrawing, and says what withdrawing does', async () => {
    await render(<GuardianConsentPanel />);
    await fireEvent.press(await screen.findByTestId('profile-guardian-withdraw'));
    expect(screen.getByTestId('profile-guardian-warning')).toBeTruthy();
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('withdraws in two taps and goes back to the consent screen', async () => {
    await render(<GuardianConsentPanel />);
    await fireEvent.press(await screen.findByTestId('profile-guardian-withdraw'));
    await fireEvent.press(screen.getByTestId('profile-guardian-withdraw-confirm'));
    await waitFor(() => expect(mockWithdraw).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/guardian-consent'));
  });

  it('can be backed out of', async () => {
    await render(<GuardianConsentPanel />);
    await fireEvent.press(await screen.findByTestId('profile-guardian-withdraw'));
    await fireEvent.press(screen.getByTestId('profile-guardian-withdraw-cancel'));
    expect(screen.queryByTestId('profile-guardian-warning')).toBeNull();
    expect(mockWithdraw).not.toHaveBeenCalled();
  });

  it('shows a refusal in words and stays', async () => {
    mockWithdraw.mockRejectedValue(new Error('there is no consent to withdraw'));
    await render(<GuardianConsentPanel />);
    await fireEvent.press(await screen.findByTestId('profile-guardian-withdraw'));
    await fireEvent.press(screen.getByTestId('profile-guardian-withdraw-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('profile-guardian-error')).toHaveTextContent(/no consent to withdraw/)
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('offers no withdraw button when there is nothing to withdraw', async () => {
    mockFetch.mockResolvedValue({ kind: 'missing' });
    await render(<GuardianConsentPanel />);
    await waitFor(() => expect(screen.getByTestId('profile-guardian-status')).toBeTruthy());
    expect(screen.queryByTestId('profile-guardian-withdraw')).toBeNull();
  });
});

describe('which routes the consent check leaves alone', () => {
  it('lets the ways in, the consent screen and Profile through', () => {
    for (const path of ['/', '/sign-in', '/welcome', '/guardian-consent', '/profile']) {
      expect(isConsentExempt(path)).toBe(true);
    }
  });

  it('leaves the coach half and the join questionnaire alone', () => {
    expect(isConsentExempt('/coach')).toBe(true);
    expect(isConsentExempt('/coach/athlete/p1')).toBe(true);
    expect(isConsentExempt('/join/K7XRMP')).toBe(true);
  });

  it('checks every screen that collects or shows an athlete’s data', () => {
    for (const path of ['/today', '/log/breakfast', '/check-in', '/recall', '/recall/1', '/gaps', '/learn', '/progress', '/team']) {
      expect(isConsentExempt(path)).toBe(false);
    }
  });
});
