import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EducationNote } from '@/components/safeguard-notes';
import { useStrings } from '@/i18n';
import { useContent } from '@/i18n/content';
import { localised } from '@/lib/errors';
import { useMealTemplates, type MealStep, type MealTemplate } from '@/lib/meal-templates';
import { useLanguage } from '@/lib/preferences';
import { useTheme } from '@/theme';

/**
 * The programme's meal templates.
 *
 * General, not personalised (Sofia, 28 November): the same four templates for
 * every athlete, in the programme's own words -- game day, around training,
 * an example day of protein, before bed -- under the one rule the first two
 * weeks taught, a carb and a protein at every meal. Each says where it comes
 * from. See `lib/meal-templates.ts`.
 */
export default function Meals() {
  const router = useRouter();
  const { colors, radius, spacing, typography } = useTheme();
  const t = useStrings();
  const content = useContent();
  const language = useLanguage();
  const state = useMealTemplates();
  const m = t.meals;
  const pick = (en: string | null, id: string | null) => (language === 'id' && id ? id : en);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (code: string) =>
    setOpen((now) => (now.includes(code) ? now.filter((c) => c !== code) : [...now, code]));

  const step = (s: MealStep, timed: boolean, last: boolean) => {
    const label = pick(s.timeLabel, s.timeLabelId);
    const heading = pick(s.heading, s.headingId);
    return (
      <View key={s.position} style={styles.step} testID={`meal-step-${s.position}`}>
        {timed && (
          <View style={styles.rail}>
            <View style={[styles.dot, { backgroundColor: colors.pisang, borderColor: colors['pisang-deep'] }]} />
            {!last && <View style={[styles.line, { backgroundColor: colors.hairline }]} />}
          </View>
        )}
        <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : spacing['space-4'] }}>
          {label !== null && (
            <Text style={[typography.label, { color: colors['pisang-deep'] }]}>{label}</Text>
          )}
          {heading !== null && (
            <Text style={[typography['heading-m'], { color: colors.ink }]}>{heading}</Text>
          )}
          <Text style={[typography['body-m'], { color: colors['ink-muted'] }]}>
            {pick(s.detail, s.detailId)}
          </Text>
        </View>
      </View>
    );
  };

  const template = (tpl: MealTemplate) => {
    const timed = tpl.steps.some((s) => s.timeLabel !== null);
    const intro = pick(tpl.intro, tpl.introId);
    const isOpen = open.includes(tpl.code);
    return (
      <View
        key={tpl.code}
        testID={`meal-template-${tpl.code}`}
        style={{
          backgroundColor: colors['surface-raised'],
          borderRadius: radius['radius-lg'],
          padding: spacing['space-4'],
          gap: spacing['space-3'],
        }}
      >
        {/* Folded to its title until tapped: four whole templates at once
            is a wall. The steps are the programme's, word for word. */}
        <Pressable
          onPress={() => toggle(tpl.code)}
          accessibilityRole="button"
          accessibilityState={{ expanded: isOpen }}
          testID={`meal-template-${tpl.code}-toggle`}
          style={styles.head}
        >
          <View style={{ gap: 2, flex: 1 }}>
            <Text style={[typography['heading-l'], { color: colors.ink }]}>{pick(tpl.title, tpl.titleId)}</Text>
            {intro !== null && (
              <Text style={[typography['body-s'], { color: colors['ink-muted'] }]}>{intro}</Text>
            )}
          </View>
          <Text style={[typography['heading-l'], { color: colors['air-deep'] }]}>{isOpen ? '−' : '+'}</Text>
        </Pressable>
        {isOpen && (
          <>
            <View>{tpl.steps.map((s, i) => step(s, timed, i === tpl.steps.length - 1))}</View>
            <Text style={[typography['body-s'], { color: colors['ink-faint'] }]}>
              {m.from(m.sources[tpl.source] ?? tpl.source)}
            </Text>
          </>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={[{ paddingHorizontal: spacing['space-4'], paddingTop: spacing['space-4'] }, styles.content]}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" testID="meals-back">
          <Text style={[typography.label, { color: colors['ink-muted'] }]}>{t.common.back}</Text>
        </Pressable>
        <Text style={[typography['display-l'], { color: colors.ink, marginTop: spacing['space-2'] }]}>
          {m.title}
        </Text>
        <Text style={[typography['body-m'], { color: colors['ink-muted'], marginTop: spacing['space-2'] }]}>
          {m.lead}
        </Text>

        {/* The rule the first two weeks taught, which every template keeps. */}
        <View
          testID="meals-rule"
          style={{
            marginTop: spacing['space-4'],
            backgroundColor: colors['pisang-tint'],
            borderRadius: radius['radius-lg'],
            padding: spacing['space-4'],
            gap: 4,
          }}
        >
          <Text style={[typography.label, { color: colors['pisang-deep'] }]}>{m.rule}</Text>
          <Text style={[typography['body-m'], { color: colors.ink }]}>
            {content('Add One Carb to Every Meal')}
          </Text>
          <Text style={[typography['body-m'], { color: colors.ink }]}>
            {content('Add One Protein Source to Every Meal')}
          </Text>
        </View>

        <View style={{ marginTop: spacing['space-6'], gap: spacing['space-4'] }}>
          {state.status === 'loading' && <ActivityIndicator color={colors.pisang} />}
          {state.status === 'error' && (
            <Text testID="meals-error" style={[typography['body-m'], { color: colors['cabai-deep'] }]}>
              {localised(state.message, t)}
            </Text>
          )}
          {state.status === 'ready' && state.templates.map(template)}
        </View>

        <EducationNote testID="meals-education" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingBottom: 64 },
  step: { flexDirection: 'row', gap: 12 },
  rail: { width: 14, alignItems: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 2, marginTop: 2 },
  line: { width: 2, flex: 1, marginTop: 2 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
});
