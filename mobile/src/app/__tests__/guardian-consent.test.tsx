import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import GuardianConsentScreen from '@/app/guardian-consent';
import { signOut } from '@/lib/account';
import {
  fetchMyGuardianConsent,
  recordGuardianConsent,
  STATEMENTS,
  type ConsentRecord,
} from '@/lib/guardian-consent';

jest.mock('@/lib/account');
jest.mock('@/lib/guardian-consent', () => ({
  ...jest.requireActual('@/lib/guardian-consent'),
  fetchMyGuardianConsent: jest.fn(),
  recordGuardianConsent: jest.fn(),
}));

const mockReplace = jest.fn();
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace }),
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const mockFetch = fetchMyGuardianConsent as jest.MockedFunction<typeof fetchMyGuardianConsent>;
const mockRecord = recordGuardianConsent as jest.MockedFunction<typeof recordGuardianConsent>;
const mockSignOut = signOut as jest.MockedFunction<typeof signOut>;

const RECORD: ConsentRecord = {
  participantId: 'p1',
  athleteName: 'Theo',
  guardianName: 'Parent Example',
  relationship: 'guardian',
  guardianContact: 'parent@example.test',
  signedAt: '2026-12-04T09:00:00Z',
  withdrawnAt: null,
  supersededAt: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockResolvedValue({ kind: 'missing' });
  mockRecord.mockResolvedValue('consent-uuid');
  mockSignOut.mockResolvedValue(undefined);
});

/**
 * The consent screen for an athlete already on a squad: everybody who joined
 * under the paper form, and anybody whose parent withdrew.
 */
describe('the guardian consent screen', () => {
  it('asks for the phone to be handed to a parent', async () => {
    await render(<GuardianConsentScreen />);
    expect(await screen.findByTestId('guardian-i-am-guardian')).toBeTruthy();
  });

  it('hands straight back to the router when a parent has already signed', async () => {
    mockFetch.mockResolvedValue({ kind: 'given', record: RECORD });
    await render(<GuardianConsentScreen />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/'));
  });

  it('says when it was withdrawn', async () => {
    mockFetch.mockResolvedValue({ kind: 'withdrawn', record: { ...RECORD, withdrawnAt: '2026-12-05T09:00:00Z' } });
    await render(<GuardianConsentScreen />);
    expect(await screen.findByTestId('guardian-withdrawn')).toHaveTextContent(/collects nothing/);
  });

  it('thanks the parent and hands the phone back once signed', async () => {
    await render(<GuardianConsentScreen />);
    await fireEvent.press(await screen.findByTestId('guardian-i-am-guardian'));
    await fireEvent.press(await screen.findByTestId('guardian-continue'));
    await fireEvent.changeText(await screen.findByTestId('guardian-athlete-name'), 'Theo');
    await fireEvent.changeText(screen.getByTestId('guardian-guardian-name'), 'Parent Example');
    await fireEvent.press(screen.getByTestId('guardian-relationship-guardian'));
    await fireEvent.changeText(screen.getByTestId('guardian-contact'), 'parent@example.test');
    for (const s of STATEMENTS) await fireEvent.press(screen.getByTestId(`guardian-statement-${s}`));
    await fireEvent.changeText(screen.getByTestId('guardian-signature'), 'Parent Example');
    await waitFor(() =>
      expect(screen.getByTestId('guardian-sign-button').props.accessibilityState.disabled).toBe(false)
    );
    await fireEvent.press(screen.getByTestId('guardian-sign-button'));
    expect(await screen.findByTestId('guardian-done')).toHaveTextContent(/hand the phone back/);
    await fireEvent.press(screen.getByTestId('guardian-done-continue'));
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('offers a way out to somebody signed in as the wrong person', async () => {
    await render(<GuardianConsentScreen />);
    await fireEvent.press(await screen.findByTestId('guardian-sign-out'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/sign-in'));
  });

  it('says so when the consent cannot be read, and offers no form', async () => {
    mockFetch.mockRejectedValue(new Error('network request failed'));
    await render(<GuardianConsentScreen />);
    expect(await screen.findByTestId('guardian-load-error')).toHaveTextContent(/network request failed/);
    expect(screen.queryByTestId('guardian-i-am-guardian')).toBeNull();
  });
});
