import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useStrings } from '@/i18n';
import { useTheme } from '@/theme';

/**
 * An email and a password, drawn once.
 *
 * Both sign-ins use it -- the athlete's and the coach's -- so the two screens
 * cannot drift into looking like different apps, and the keyboard, capitalise
 * and autofill hints are got right in one place rather than twice. They are
 * worth getting right: `textContentType` is what offers the saved password,
 * and `autoCapitalize="none"` is what stops a phone from capitalising the
 * first letter of an email address and failing the sign-in for it.
 *
 * The eye in the password field shows what was typed, so a mistyped password
 * can be seen rather than retyped blind (Sneha, 7 December, from the APK). It
 * starts hidden every time the form opens, and only this phone's screen ever
 * shows it: nothing about it is saved.
 */

/** A line-drawn eye, open or struck through, sized for the 44px button. */
function EyeIcon({ open, color }: { open: boolean; color: string }) {
  const line = { stroke: color, strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" {...line} />
      <Path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" {...line} />
      {open ? null : <Path d="M3.5 3.5l17 17" {...line} />}
    </Svg>
  );
}

export type CredentialFieldsProps = {
  email: string;
  onChangeEmail: (next: string) => void;
  password: string;
  onChangePassword: (next: string) => void;
  /** A new account gets the "suggest a strong password" hint, not the saved one. */
  newAccount?: boolean;
  emailPlaceholder?: string;
  /** Prefixes the test IDs, so two forms can never collide. */
  testIDPrefix: string;
};

export function CredentialFields({
  email,
  onChangeEmail,
  password,
  onChangePassword,
  newAccount = false,
  emailPlaceholder = 'you@example.com',
  testIDPrefix,
}: CredentialFieldsProps) {
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const [showPassword, setShowPassword] = useState(false);

  const input = {
    backgroundColor: colors['surface-sunken'],
    borderRadius: radius['radius-lg'],
    color: colors.ink,
    padding: spacing['space-4'],
  };

  return (
    <View style={{ gap: spacing['space-4'] }}>
      <View style={{ gap: spacing['space-2'] }}>
        <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.credentials.email}</Text>
        <TextInput
          value={email}
          onChangeText={onChangeEmail}
          accessibilityLabel={t.credentials.emailLabel}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          placeholder={emailPlaceholder}
          placeholderTextColor={colors['ink-faint']}
          textContentType="emailAddress"
          testID={`${testIDPrefix}-email`}
          style={[typography['body-l'], input]}
        />
      </View>

      <View style={{ gap: spacing['space-2'] }}>
        <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.credentials.password}</Text>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: input.backgroundColor,
            borderRadius: input.borderRadius,
          }}>
          <TextInput
            value={password}
            onChangeText={onChangePassword}
            accessibilityLabel={t.credentials.passwordLabel}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={!showPassword}
            placeholder={newAccount ? t.credentials.newPasswordHint : ''}
            placeholderTextColor={colors['ink-faint']}
            textContentType={newAccount ? 'newPassword' : 'password'}
            testID={`${testIDPrefix}-password`}
            style={[
              typography['body-l'],
              { flex: 1, color: input.color, padding: input.padding, paddingRight: 0 },
            ]}
          />
          <Pressable
            onPress={() => setShowPassword((shown) => !shown)}
            accessibilityRole="button"
            accessibilityLabel={showPassword ? t.credentials.hidePassword : t.credentials.showPassword}
            hitSlop={4}
            testID={`${testIDPrefix}-password-toggle`}
            style={({ pressed }) => ({
              width: 44,
              height: 44,
              marginRight: spacing['space-2'],
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}>
            <EyeIcon open={!showPassword} color={colors['ink-muted']} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}
