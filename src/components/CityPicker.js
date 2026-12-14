// A row of city buttons that scrolls sideways. Done for you. Screen readers hear it as a set of choices,
// with the chosen city marked.
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { CITIES } from '../logic/cities';

export default function CityPicker({ value, onChange }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup"
      style={styles.scroller} contentContainerStyle={styles.row}>
      {CITIES.map((city) => {
        const chosen = city.id === value;
        return (
          <Pressable
            key={city.id}
            onPress={() => onChange(city.id)}
            accessibilityRole="radio"
            accessibilityState={{ checked: chosen }}
            style={({ pressed }) => [styles.chip, chosen && styles.chosen, pressed && styles.pressed]}
          >
            <Text style={[styles.text, chosen && styles.chosenText]}>{city.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // A ScrollView grows to fill the space it is in, even a sideways one. flexGrow: 0 keeps it as tall as
  // its buttons, and leaves the rest of the screen to the list.
  scroller: { flexGrow: 0, flexShrink: 0 },
  row: { gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  chip: {
    minHeight: 40, paddingHorizontal: 14, borderRadius: 20, justifyContent: 'center',
    backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#c9d3e0',
  },
  chosen: { backgroundColor: '#0f4c81', borderColor: '#0f4c81' },
  pressed: { opacity: 0.7 },
  text: { fontSize: 15, color: '#1f2d3d' },
  chosenText: { color: '#ffffff', fontWeight: '700' },
});
