// A strip above the list that says why the forecast may be old. Done for you. Screen readers read it out as
// soon as it appears.
import { StyleSheet, Text, View } from 'react-native';

export default function Banner({ text }) {
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { padding: 12, borderRadius: 12, backgroundColor: '#fff1c7', borderWidth: 1, borderColor: '#e8cd7a' },
  text: { fontSize: 14, lineHeight: 20, color: '#4d3b00' },
});
