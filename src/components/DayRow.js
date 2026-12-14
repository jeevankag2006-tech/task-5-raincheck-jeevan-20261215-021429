// One day of the forecast: when, what the weather is, how warm, and the chance of rain. Done for you.
import { StyleSheet, Text, View } from 'react-native';

import { dayLabel } from '../logic/forecast';
import { describeWeather } from '../logic/weather';
import { orTodo } from '../todo';

const DEGREE = '\u00B0';
const COLOURS = { sun: '#e89a0c', cloud: '#8592a6', fog: '#a5afbe', rain: '#2f6fd6', snow: '#79b4e6', storm: '#5b3fb5' };

export default function DayRow({ item, today }) {
  const weather = describeWeather(item.code);
  const label = orTodo(dayLabel, item.day, today);
  const when = typeof label === 'string' ? label : label.todo;
  const rain = item.rain === null ? 'Rain: not known' : `Rain ${item.rain}%`;
  return (
    <View style={[styles.row, when === 'Today' && styles.today]} accessible
      accessibilityLabel={`${when}: ${weather.text}, ${item.max} to ${item.min} degrees, ${rain}`}>
      <View style={[styles.mark, { backgroundColor: COLOURS[weather.kind] }]} />
      <View style={styles.middle}>
        <Text style={styles.when}>{when}</Text>
        <Text style={styles.what}>{weather.text}</Text>
      </View>
      <View style={styles.right}>
        <Text style={styles.temp}>{item.max}{DEGREE} / {item.min}{DEGREE}</Text>
        <Text style={styles.rain}>{rain}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14,
    backgroundColor: '#ffffff', borderRadius: 14,
  },
  today: { borderWidth: 2, borderColor: '#0f4c81' },
  mark: { width: 14, height: 14, borderRadius: 7 },
  middle: { flex: 1, gap: 2 },
  when: { fontSize: 16, fontWeight: '700', color: '#1f2d3d' },
  what: { fontSize: 14, color: '#516173' },
  right: { alignItems: 'flex-end', gap: 2 },
  temp: { fontSize: 16, fontWeight: '600', color: '#1f2d3d' },
  rain: { fontSize: 13, color: '#2f6fd6' },
});
