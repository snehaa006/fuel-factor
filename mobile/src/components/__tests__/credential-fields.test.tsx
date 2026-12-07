import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { CredentialFields } from '@/components/credential-fields';
import { setLanguage } from '@/lib/preferences';

function Fields({ password = 'hunter22' }: { password?: string }) {
  return (
    <CredentialFields
      email="athlete@example.com"
      onChangeEmail={jest.fn()}
      password={password}
      onChangePassword={jest.fn()}
      testIDPrefix="sign-in"
    />
  );
}

afterEach(async () => {
  await act(async () => setLanguage('en'));
});

describe('the password field’s eye', () => {
  it('starts with the password hidden', async () => {
    await render(<Fields />);
    expect(screen.getByTestId('sign-in-password').props.secureTextEntry).toBe(true);
    expect(screen.getByRole('button', { name: 'Show password' })).toBeTruthy();
  });

  it('shows the password, then hides it again', async () => {
    await render(<Fields />);

    await fireEvent.press(screen.getByTestId('sign-in-password-toggle'));
    expect(screen.getByTestId('sign-in-password').props.secureTextEntry).toBe(false);
    expect(screen.getByRole('button', { name: 'Hide password' })).toBeTruthy();

    await fireEvent.press(screen.getByTestId('sign-in-password-toggle'));
    expect(screen.getByTestId('sign-in-password').props.secureTextEntry).toBe(true);
    expect(screen.getByRole('button', { name: 'Show password' })).toBeTruthy();
  });

  it('keeps what was typed when it is shown', async () => {
    await render(<Fields password="hunter22" />);
    await fireEvent.press(screen.getByTestId('sign-in-password-toggle'));
    expect(screen.getByTestId('sign-in-password').props.value).toBe('hunter22');
  });

  it('never touches the email field', async () => {
    await render(<Fields />);
    await fireEvent.press(screen.getByTestId('sign-in-password-toggle'));
    expect(screen.getByTestId('sign-in-email').props.secureTextEntry).toBeFalsy();
  });

  it('speaks Bahasa', async () => {
    await act(async () => setLanguage('id'));
    await render(<Fields />);
    expect(screen.getByRole('button', { name: 'Tampilkan kata sandi' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sign-in-password-toggle'));
    expect(screen.getByRole('button', { name: 'Sembunyikan kata sandi' })).toBeTruthy();
  });
});
