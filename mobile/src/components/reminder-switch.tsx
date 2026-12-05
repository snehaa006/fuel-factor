import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useStrings } from '@/i18n';
import { setRemindersPreference, useRemindersPreference } from '@/lib/preferences';
import { askForReminders, clearReminders, reminderSupport, remindersAllowed } from '@/lib/reminders';
import { useTheme } from '@/theme';

/**
 * Meal reminders, on or off, for this phone.
 *
 * Off until the athlete turns it on; the phone's own permission is asked then,
 * not before. Where the phone cannot schedule them -- a browser, or the APK
 * built before the notification module -- it says so and that the plan is
 * still on screen, rather than offering a switch that does nothing.
 */
export function ReminderSwitch({ testID = 'reminders' }: { testID?: string }) {
  const { colors, radius, spacing, typography } = useTheme();
  const s = useStrings().schedule;
  const preference = useRemindersPreference();
  const [support] = useState(reminderSupport);
  const [denied, setDenied] = useState(false);
  const on = preference === 'on';

  // Turned on earlier, then switched off in the phone's settings since.
  useEffect(() => {
    if (support !== 'ready' || !on) return;
    let active = true;
    remindersAllowed().then((allowed) => active && setDenied(!allowed));
    return () => {
      active = false;
    };
  }, [support, on]);

  async function toggle() {
    if (on) {
      setRemindersPreference('off');
      setDenied(false);
      await clearReminders();
      return;
    }
    const allowed = await askForReminders();
    setDenied(!allowed);
    if (allowed) setRemindersPreference('on');
  }

  return (
    <View
      testID={testID}
      style={{
        backgroundColor: colors['surface-raised'],
        borderRadius: radius['radius-lg'],
        padding: spacing['space-4'],
        gap: spacing['space-2'],
      }}
    >
      <View style={styles.row}>
        <Text style={[typography['heading-m'], { color: colors.ink, flex: 1 }]}>{s.reminders}</Text>
        {support === 'ready' && (
          <Pressable
            onPress={toggle}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            accessibilityLabel={s.remindersLabel(on)}
            testID={`${testID}-toggle`}
            style={[
              styles.pill,
              {
                backgroundColor: on ? colors.pisang : colors['surface-sunken'],
                borderRadius: radius['radius-pill'],
                paddingHorizontal: spacing['space-4'],
                paddingVertical: spacing['space-2'],
              },
            ]}
          >
            <Text style={[typography.label, { color: on ? colors['on-bright'] : colors['ink-muted'] }]}>
              {(on ? s.remindersOn : s.remindersOff).toUpperCase()}
            </Text>
          </Pressable>
        )}
      </View>
      <Text testID={`${testID}-detail`} style={[typography['body-s'], { color: colors['ink-muted'] }]}>
        {support === 'web' ? s.remindersWeb : support === 'needs-update' ? s.remindersNeedUpdate : s.remindersDetail}
      </Text>
      {support === 'ready' && denied && (
        <Text testID={`${testID}-denied`} style={[typography['body-s'], { color: colors['cabai-deep'] }]}>
          {s.remindersDenied}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pill: { minWidth: 72, alignItems: 'center' },
});
