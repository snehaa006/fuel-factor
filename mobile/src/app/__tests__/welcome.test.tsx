import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import Welcome from '@/app/welcome';
import { signOut } from '@/lib/account';
import { claimParticipant, teamRoster } from '@/lib/auth';
import {
  fetchMyGuardianConsent,
  recordGuardianConsent,
  STATEMENTS,
  type ConsentRecord,
} from '@/lib/guardian-consent';
import { teamByCode } from '@/lib/join';
import { useAccount } from '@/lib/use-account';
import type { Account } from '@/lib/account';

jest.mock('@/lib/auth');
jest.mock('@/lib/join');
jest.mock('@/lib/account');
jest.mock('@/lib/use-account');
// The form's rules are the real ones; only the two calls to the database are
// stood in for.
jest.mock('@/lib/guardian-consent', () => ({
  ...jest.requireActual('@/lib/guardian-consent'),
  fetchMyGuardianConsent: jest.fn(),
  recordGuardianConsent: jest.fn(),
}));

// A mock factory can only reach variables named mock*, so these are.
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockRedirect = jest.fn();
let mockParams: { code?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  // The gate is also where an invite link lands when its holder is already on
  // the squad's roster, so it reads a code off the route.
  useLocalSearchParams: () => mockParams,
  Redirect: ({ href }: { href: string }) => {
    mockRedirect(href);
    return null;
  },
}));

const mockRoster = teamRoster as jest.MockedFunction<typeof teamRoster>;
const mockClaim = claimParticipant as jest.MockedFunction<typeof claimParticipant>;
const mockTeamByCode = teamByCode as jest.MockedFunction<typeof teamByCode>;
const mockUseAccount = useAccount as jest.MockedFunction<typeof useAccount>;
const mockSignOut = signOut as jest.MockedFunction<typeof signOut>;
const mockConsent = fetchMyGuardianConsent as jest.MockedFunction<typeof fetchMyGuardianConsent>;
const mockRecord = recordGuardianConsent as jest.MockedFunction<typeof recordGuardianConsent>;

const LIVE: ConsentRecord = {
  participantId: null,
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

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  // The gate is only ever reached by an account with no athlete behind it.
  signedInAs({ role: 'unlinked', email: 'athlete@example.com' });
  mockSignOut.mockResolvedValue(undefined);
  mockTeamByCode.mockResolvedValue({ name: 'Jakarta U16', programmeStartsOn: null });
  mockRoster.mockResolvedValue([
    { participant_code: 'JA-01', name: 'Jacob', claimed: true },
    { participant_code: 'T-01', name: 'Theo', claimed: false },
  ]);
  mockClaim.mockResolvedValue('participant-uuid');
  // A new account: no parent has signed on it yet.
  mockConsent.mockResolvedValue({ kind: 'missing' });
  mockRecord.mockResolvedValue('consent-uuid');
});

/** Hand the phone over and read the notice, to the signing step. */
async function toSigning() {
  await fireEvent.press(await screen.findByTestId('guardian-i-am-guardian'));
  await fireEvent.press(await screen.findByTestId('guardian-continue'));
  await screen.findByTestId('guardian-sign');
}

/** Fill in the whole form, as a parent would, signing with `signature`. */
async function fillIn(signature = 'parent  example') {
  await fireEvent.changeText(screen.getByTestId('guardian-athlete-name'), 'Theo');
  await fireEvent.changeText(screen.getByTestId('guardian-guardian-name'), 'Parent Example');
  await fireEvent.press(screen.getByTestId('guardian-relationship-mother'));
  await fireEvent.changeText(screen.getByTestId('guardian-contact'), '0812 0000 0000');
  for (const statement of STATEMENTS) {
    await fireEvent.press(screen.getByTestId(`guardian-statement-${statement}`));
  }
  await fireEvent.changeText(screen.getByTestId('guardian-signature'), signature);
}

const signButton = () => screen.getByTestId('guardian-sign-button');

/** A parent reads, fills in and signs; the form hands back to the gate. */
async function acceptConsent() {
  await toSigning();
  await fillIn();
  await waitFor(() => expect(signButton().props.accessibilityState.disabled).toBe(false));
  await fireEvent.press(signButton());
}

/** Accept consent and move on to the team code. */
async function advanceToTeam() {
  await acceptConsent();
  await waitFor(() => expect(screen.getByTestId('team-code')).toBeTruthy());
}

/** Type a team code and look it up, letting the button enable first. */
async function lookUp(code: string) {
  fireEvent.changeText(screen.getByTestId('team-code'), code);
  await waitFor(() =>
    expect(screen.getByTestId('find-team').props.accessibilityState.disabled).toBe(false)
  );
  fireEvent.press(screen.getByTestId('find-team'));
}

/**
 * UU PDP 2022: a child's data is processed with a parent or guardian's
 * consent, so it is the parent who reads the notice and signs, on the
 * athlete's phone, before the team code.
 */
describe('the guardian consent', () => {
  it('opens by asking for the phone to be handed to a parent, not on the team code', async () => {
    await render(<Welcome />);
    expect(await screen.findByText('Hand the phone to your parent or guardian')).toBeTruthy();
    expect(screen.getByTestId('guardian-i-am-guardian')).toBeTruthy();
    expect(screen.queryByTestId('team-code')).toBeNull();
  });

  it('says what the app does in the words the pitch uses', async () => {
    // The app is what points out a squad's fuel gaps, so no dietitian has to
    // read each athlete's log. The old line promised that one would.
    await render(<Welcome />);
    expect(
      await screen.findByText(
        /^Fuel Factor records what you eat and shows you and your coach where your fuel gaps are\./
      )
    ).toBeTruthy();
    expect(screen.queryByText(/dietitian can see/i)).toBeNull();
  });

  it('promises what the programme promised, and no weight goal', async () => {
    await render(<Welcome />);
    expect(await screen.findByText(/never sets a weight goal/i)).toBeTruthy();
    expect(screen.getByText(/never calls a food bad/i)).toBeTruthy();
  });

  it('tells the parent what is collected, where it is stored and for how long', async () => {
    await render(<Welcome />);
    await fireEvent.press(await screen.findByTestId('guardian-i-am-guardian'));
    expect(await screen.findByText('What we collect')).toBeTruthy();
    expect(screen.getByText(/Supabase in Singapore/)).toBeTruthy();
    expect(screen.getByText(/outside Indonesia/)).toBeTruthy();
    expect(screen.getByText('How long we keep it')).toBeTruthy();
    expect(screen.getByText(/up to 12 months after their programme ends/)).toBeTruthy();
    expect(screen.getByText(/withdraw this consent at any time/)).toBeTruthy();
  });

  it('will not sign until every field is filled and every statement ticked', async () => {
    await render(<Welcome />);
    await toSigning();
    expect(signButton().props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(signButton());
    expect(mockRecord).not.toHaveBeenCalled();
    expect(screen.queryByTestId('team-code')).toBeNull();
  });

  it('will not take a signature that is not the parent’s own name', async () => {
    await render(<Welcome />);
    await toSigning();
    await fillIn('Theo');
    await waitFor(() => expect(screen.getByTestId('guardian-signature-mismatch')).toBeTruthy());
    expect(signButton().props.accessibilityState.disabled).toBe(true);
  });

  it('records the parent, their relationship, contact and every statement', async () => {
    await render(<Welcome />);
    await acceptConsent();
    await waitFor(() => expect(mockRecord).toHaveBeenCalledTimes(1));
    const [draft, , language] = mockRecord.mock.calls[0];
    expect(draft).toEqual({
      athleteName: 'Theo',
      guardianName: 'Parent Example',
      relationship: 'mother',
      guardianContact: '0812 0000 0000',
      signature: 'parent  example',
      agreed: [...STATEMENTS],
    });
    expect(language).toBe('en');
  });

  it('continues to the team code once a parent has signed', async () => {
    await render(<Welcome />);
    await advanceToTeam();
    expect(screen.getByTestId('team-code')).toBeTruthy();
  });

  it('stays on the form and says why when the consent is refused', async () => {
    mockRecord.mockRejectedValue(new Error('every statement has to be agreed to before signing'));
    await render(<Welcome />);
    await acceptConsent();
    await waitFor(() =>
      expect(screen.getByTestId('guardian-error')).toHaveTextContent(/every statement has to be agreed/)
    );
    expect(screen.queryByTestId('team-code')).toBeNull();
  });

  it('goes straight to the team code when a parent has already signed on this account', async () => {
    mockConsent.mockResolvedValue({ kind: 'given', record: LIVE });
    await render(<Welcome />);
    expect(await screen.findByTestId('team-code')).toBeTruthy();
    expect(screen.queryByTestId('guardian-i-am-guardian')).toBeNull();
  });

  it('says when consent was withdrawn, and asks again', async () => {
    mockConsent.mockResolvedValue({
      kind: 'withdrawn',
      record: { ...LIVE, withdrawnAt: '2026-12-05T09:00:00Z' },
    });
    await render(<Welcome />);
    expect(await screen.findByTestId('guardian-withdrawn')).toHaveTextContent(/withdrawn on/);
    expect(screen.queryByTestId('team-code')).toBeNull();
  });

  it('no longer lets the athlete tick a box on a parent’s behalf', async () => {
    await render(<Welcome />);
    await screen.findByTestId('guardian-i-am-guardian');
    expect(screen.queryByTestId('consent-checkbox')).toBeNull();
    expect(screen.queryByLabelText(/my parent or guardian has agreed/i)).toBeNull();
  });
});

describe('the team code step', () => {
  it('capitalises a code typed in lower case, and looks up the capitalised one', async () => {
    await render(<Welcome />);
    await advanceToTeam();
    fireEvent.changeText(screen.getByTestId('team-code'), 'k7xrmp');
    await waitFor(() => expect(screen.getByTestId('team-code').props.value).toBe('K7XRMP'));
    fireEvent.press(screen.getByTestId('find-team'));
    await waitFor(() => expect(mockRoster).toHaveBeenCalledWith('K7XRMP'));
  });

  it('shows the roster for a code', async () => {
    await render(<Welcome />);
    await advanceToTeam();
    await lookUp('FUEL01');
    await waitFor(() => expect(screen.getByTestId('athlete-T-01')).toBeTruthy());
  });

  it('shows a lookup failure as a sentence, not as [object Object]', async () => {
    mockRoster.mockRejectedValue({ message: 'JWT expired', code: 'PGRST301' });
    await render(<Welcome />);
    await advanceToTeam();
    await lookUp('FUEL01');
    await waitFor(() => expect(screen.getByTestId('gate-error')).toHaveTextContent('JWT expired'));
    expect(screen.getByTestId('gate-error')).not.toHaveTextContent(/\[object/);
  });

  it('says so plainly when no team has that code', async () => {
    // An empty roster alone no longer proves the code is wrong, so the screen
    // asks whether the team exists before saying so.
    mockRoster.mockResolvedValue([]);
    mockTeamByCode.mockResolvedValue(null);
    await render(<Welcome />);
    await advanceToTeam();
    await lookUp('NOPE');
    await waitFor(() => expect(screen.getByTestId('gate-error')).toHaveTextContent(/no team with that code/i));
  });

  it('offers the questionnaire for a team that exists and has nobody on it', async () => {
    // A team a coach has only just created has no roster at all. Telling its
    // first athlete their code is wrong would make a new team unjoinable.
    mockRoster.mockResolvedValue([]);
    await render(<Welcome />);
    await advanceToTeam();
    await lookUp('NEWONE');
    // The parent's consent two steps back travels with them, so the
    // questionnaire does not ask for it again.
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/join/[code]',
        params: { code: 'NEWONE', consented: '1' },
      })
    );
    expect(screen.queryByTestId('gate-error')).toBeNull();
  });

  it('keeps an invite link’s code filled in when its lookup fails', async () => {
    // Nobody retypes a code they were sent, even when it needs a second try.
    mockParams = { code: 'fuel01' };
    mockRoster.mockRejectedValue({ message: 'Network request failed' });
    await render(<Welcome />);
    await acceptConsent();
    await waitFor(() =>
      expect(screen.getByTestId('gate-error')).toHaveTextContent(/Network request failed/)
    );
    expect(screen.getByTestId('team-code').props.value).toBe('FUEL01');
  });

  it('looks the invite link’s team up as soon as consent is given', async () => {
    // The link already says which team. A parent's consent is the only
    // thing standing between the athlete and their roster.
    mockParams = { code: 'fuel01' };
    await render(<Welcome />);
    await acceptConsent();
    await waitFor(() => expect(mockRoster).toHaveBeenCalledWith('FUEL01'));
    await waitFor(() => expect(screen.getByTestId('athlete-T-01')).toBeTruthy());
  });

  it('sends an invite to a new team on to the questionnaire with consent given', async () => {
    mockParams = { code: 'newone' };
    mockRoster.mockResolvedValue([]);
    await render(<Welcome />);
    await acceptConsent();
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith({
        pathname: '/join/[code]',
        params: { code: 'NEWONE', consented: '1' },
      })
    );
  });

  it('waits for a typed code when nobody brought one', async () => {
    await render(<Welcome />);
    await advanceToTeam();
    expect(mockRoster).not.toHaveBeenCalled();
  });
});

describe('claiming an athlete', () => {
  async function reachRoster() {
    await render(<Welcome />);
    await advanceToTeam();
    await lookUp('FUEL01');
    await waitFor(() => expect(screen.getByTestId('athlete-T-01')).toBeTruthy());
  }

  it('claims the athlete, carrying the consent that was given', async () => {
    await reachRoster();
    fireEvent.press(screen.getByTestId('athlete-T-01'));
    await waitFor(() => expect(mockClaim).toHaveBeenCalledWith('FUEL01', 'T-01', true));
  });

  it('goes to Today once claimed', async () => {
    await reachRoster();
    fireEvent.press(screen.getByTestId('athlete-T-01'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/today'));
  });

  it('will not let an athlete already on another device be taken', async () => {
    await reachRoster();
    fireEvent.press(screen.getByTestId('athlete-JA-01'));
    expect(mockClaim).not.toHaveBeenCalled();
    expect(screen.getByTestId('athlete-JA-01')).toHaveTextContent(/already on another device/i);
  });

  it('stays put and shows why when the claim is refused', async () => {
    // Rejected the way supabase-js actually does: a plain object, not an Error.
    // Rejecting with an Error here is what let "[object Object]" reach the screen.
    mockClaim.mockRejectedValue({
      message: 'that athlete is already claimed on another device',
      code: '23505',
    });
    await reachRoster();
    fireEvent.press(screen.getByTestId('athlete-T-01'));
    await waitFor(() =>
      expect(screen.getByTestId('gate-error')).toHaveTextContent(/already claimed on another device/i)
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });
});

describe('the account behind the claim', () => {
  it('names the account an athlete is about to be tied to', async () => {
    // The claim is the one thing here a phone cannot undo, so which account
    // is making it is shown rather than assumed.
    await render(<Welcome />);
    expect(screen.getByTestId('signed-in-as')).toHaveTextContent(/athlete@example\.com/);
  });

  it('offers a way out to somebody signed in as the wrong person', async () => {
    await render(<Welcome />);
    fireEvent.press(screen.getByTestId('welcome-sign-out'));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/sign-in'));
  });

  it('hands an athlete who already claimed a name back to the router', async () => {
    signedInAs({ role: 'athlete', participantId: 'p-theo', email: 'theo@example.com' });
    await render(<Welcome />);
    expect(mockRedirect).toHaveBeenCalledWith('/');
    expect(screen.queryByTestId('guardian-i-am-guardian')).toBeNull();
  });

  it('hands a visitor with no account back to the router', async () => {
    signedInAs({ role: 'signed-out' });
    await render(<Welcome />);
    expect(mockRedirect).toHaveBeenCalledWith('/');
  });
});
