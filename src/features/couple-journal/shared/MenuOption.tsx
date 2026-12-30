import { Check } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, fonts, ui, useLayout, type Icon } from '../../../shared/ui/ui';

export function PopoverCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { height } = useLayout();
  const maxHeight = Math.max(150, height - 88);
  return (
    <View style={[popoverStyles.card, style, { maxHeight }]}>
      <ScrollView
        bounces={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={popoverStyles.cardContent}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function MenuOption({
  title,
  detail,
  icon: IconComp,
  active = false,
  onPress,
}: {
  title: string;
  detail: string;
  icon?: Icon;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, active && styles.menuRowActive, pressed && styles.menuRowPressed]}
    >
      {IconComp && (
        <IconComp
          size={14}
          color={active ? colors.active : '#5B3A47'}
          strokeWidth={1.8}
        />
      )}
      <View style={ui.grow}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.menuTitle, active && styles.menuTitleActive]}>
          {title}
        </Text>
        <Text numberOfLines={1} ellipsizeMode="tail" style={styles.menuDetail}>
          {detail}
        </Text>
      </View>
      {active && <Check size={12} color={colors.active} strokeWidth={2.2} />}
    </Pressable>
  );
}

export const popoverStyles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 15,
  },
  overlay: {
    position: 'absolute',
    top: 2,
    right: 12,
    alignItems: 'flex-end',
    zIndex: 20,
    elevation: 20,
  },
  overlayLeftOfGear: {
    right: 52,
  },
  overlayAnchored: {
    position: 'absolute',
    alignItems: 'flex-start',
    zIndex: 20,
    elevation: 20,
  },
  card: {
    width: 184,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#AE2B6C',
    overflow: 'hidden',
    boxShadow: '0px 4px 12px rgba(92, 48, 66, 0.16)',
    elevation: 20,
  },
  cardContent: {
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 2,
  },
  title: {
    fontFamily: fonts.strong,
    fontSize: 10,
    color: '#BC8498',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E9C4D5',
    marginVertical: 3,
    marginHorizontal: 4,
  },
});

const styles = StyleSheet.create({
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 34,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },
  menuRowActive: {
    backgroundColor: '#FFDBED',
  },
  menuRowPressed: {
    backgroundColor: '#FFF0F6',
  },
  menuTitle: {
    fontFamily: fonts.strong,
    fontSize: 12,
    lineHeight: 15,
    color: '#1F1B1D',
    letterSpacing: -0.2,
  },
  menuTitleActive: {
    color: colors.active,
  },
  menuDetail: {
    fontFamily: fonts.body,
    fontSize: 9,
    lineHeight: 12,
    color: '#815B69',
    letterSpacing: -0.1,
    marginTop: 1,
  },
});
