import { render, screen, waitFor } from '@testing-library/react-native';

import Entry from '@/app/index';
import { fetchMyGuardianConsent, type ConsentRecord } from '@/lib/guardian-consent';
import { useAccount } from '@/lib/use-account';
import { useProgramme } from '@/lib/use-programme';
import type { Account } from '@/lib/account';

jest.mock('@/lib/use-account');
jest.mock('@/lib/use-programme');
jest.mock('@/lib/guardian-consent');

// A mock factory can only reach variables named mock*, so this one is.
const mockRedirect = jest.fn();
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const mockUseAccount = useAccount as jest.MockedFunction<typeof useAccount>;
const mockUseProgramme = useProgramme as jest.MockedFunction<typeof useProgramme>;
const mockConsent = fetchMyGuardianConsent as jest.MockedFunction<typeof fetchMyGuardianConsent>;

const RECORD: ConsentRecord = {
  participantId: 'p-theo',
  athleteName: 'Theo',
  guardianName: 'Parent Example',
  relationship: 'mother',
  guardianContact: '0812 0000 0000',
  signedAt: '2026-12-04T09:00:00Z',
  withdrawnAt: null,
  supersededAt: null,
};

const signedInAs = (account: Account) =>
  mockUseAccount.mockReturnValue({ status: 'ready', account, reload: jest.fn() });

/** An athlete's squad, five days into the four weeks. */
const programmeOpen = () =>
  mockUseProgramme.mockReturnValue({
    status: 'ready',
    programme: { status: 'open', startsOn: '2026-11-01', day: 5, of: 28 },
    name: 'Theo',
    teamName: 'Jakarta U16',
    reload: jest.fn(),
  });

beforeEach(() => {
  jest.clearAllMocks();
  programmeOpen();
  mockConsent.mockResolvedValue({ kind: 'given', record: RECORD });
});

/**
 * The root route used to *be* the athlete's day, which is what made the two
 * halves of this app one undivided thing. Four destinations, no overlap.
 */
describe('where the app opens', () => {
  it('sends a visitor with no account to the sign-in', async () => {
    signedInAs({ role: 'signed-out' });
    await render(<Entry />);
    expect(mockRedirect).toHaveBeenCalledWith('/sign-in');
  });

  it('sends a coach to the coach home, never to an athlete’s day', async () => {
    signedInAs({ role: 'coach', email: 'coach@example.test' });
    await render(<Entry />);
    expect(mockRedirect).toHaveBeenCalledWith('/coach');
  });

  it('sends an account with no athlete behind it to the gate', async () => {
    signedInAs({ role: 'unlinked', email: 'new@example.test' });
    await render(<Entry />);
    expect(mockRedirect).toHaveBeenCalledWith('/welcome');
  });

  it('sends an athlete whose programme is running to their day', async () => {
    signedInAs({ role: 'athlete', participantId: 'p-theo', email: 'theo@example.test' });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/today'));
  });

  it('sends an athlete whose programme has not started to their baseline recall', async () => {
    // The three recall days are the thing that has to happen before day one,
    // and the rest of the app is a day of the intervention. An athlete who
    // joins a week early gets the recall and nothing else.
    signedInAs({ role: 'athlete', participantId: 'p-theo', email: 'theo@example.test' });
    mockUseProgramme.mockReturnValue({
      status: 'ready',
      programme: { status: 'before', startsOn: '2026-12-01', daysUntil: 9 },
      name: 'Theo',
      teamName: 'Jakarta U16',
      reload: jest.fn(),
    });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/before-you-start'));
    expect(mockRedirect).not.toHaveBeenCalledWith('/today');
  });

  it('holds a team with no first day to the recall rather than guessing one', async () => {
    signedInAs({ role: 'athlete', participantId: 'p-theo', email: 'theo@example.test' });
    mockUseProgramme.mockReturnValue({
      status: 'ready',
      programme: { status: 'no-date' },
      name: 'Theo',
      teamName: 'Jakarta U16',
      reload: jest.fn(),
    });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/before-you-start'));
  });

  it('decides nothing while it is still asking', async () => {
    mockUseAccount.mockReturnValue({ status: 'loading', reload: jest.fn() });
    await render(<Entry />);
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('shows a refusal in words rather than guessing a destination', async () => {
    mockUseAccount.mockReturnValue({
      status: 'error',
      message: 'network request failed',
      reload: jest.fn(),
    });
    await render(<Entry />);
    expect(screen.getByTestId('entry-error')).toHaveTextContent(/network request failed/);
    expect(mockRedirect).not.toHaveBeenCalled();
  });
});

/**
 * UU PDP 2022: a child's health data is processed only with a parent or
 * guardian's consent. An athlete already on a squad -- who joined under the
 * paper form, or whose parent withdrew -- is stopped at `/` until a parent
 * signs in the app.
 */
describe('the guardian consent gate', () => {
  beforeEach(() => {
    signedInAs({ role: 'athlete', participantId: 'p-theo', email: 'theo@example.test' });
  });

  it('sends an athlete with no consent in the app to the consent screen, not their day', async () => {
    mockConsent.mockResolvedValue({ kind: 'missing' });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/guardian-consent'));
    expect(mockRedirect).not.toHaveBeenCalledWith('/today');
  });

  it('does the same once a parent has withdrawn it', async () => {
    mockConsent.mockResolvedValue({
      kind: 'withdrawn',
      record: { ...RECORD, withdrawnAt: '2026-12-05T09:00:00Z' },
    });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/guardian-consent'));
    expect(mockRedirect).not.toHaveBeenCalledWith('/today');
  });

  it('holds the athlete before day one as well', async () => {
    mockConsent.mockResolvedValue({ kind: 'missing' });
    mockUseProgramme.mockReturnValue({
      status: 'ready',
      programme: { status: 'before', startsOn: '2026-12-10', daysUntil: 6 },
      name: 'Theo',
      teamName: 'Jakarta U16',
      reload: jest.fn(),
    });
    await render(<Entry />);
    await waitFor(() => expect(mockRedirect).toHaveBeenCalledWith('/guardian-consent'));
    expect(mockRedirect).not.toHaveBeenCalledWith('/before-you-start');
  });

  it('fails closed: a consent it cannot read lets nobody through', async () => {
    mockConsent.mockRejectedValue(new Error('network request failed'));
    await render(<Entry />);
    await waitFor(() =>
      expect(screen.getByTestId('guardian-gate-error')).toHaveTextContent('network request failed')
    );
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it('never asks a coach', async () => {
    signedInAs({ role: 'coach', email: 'coach@example.test' });
    mockConsent.mockResolvedValue({ kind: 'missing' });
    await render(<Entry />);
    expect(mockRedirect).toHaveBeenCalledWith('/coach');
    expect(mockConsent).not.toHaveBeenCalled();
  });
});
