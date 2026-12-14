// Rain Check: a 16-day weather forecast for eight cities in India, from Open-Meteo, that still has something
// useful to show when the phone is offline.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import Banner from './src/components/Banner';
import CityPicker from './src/components/CityPicker';
import DayRow from './src/components/DayRow';
import { CITIES } from './src/logic/cities';
import { timeText } from './src/logic/forecast';
import { loadForecast } from './src/logic/network';

// Today on the phone, as 'YYYY-MM-DD'.
function todayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

// What to say about a forecast that is not live. Done for you.
function bannerText(result, city) {
  const why = result.problem === 'offline' ? 'You are offline.' : 'The weather service is not answering properly.';
  return `${why} This is the forecast saved at ${timeText(result.savedAt)}. Pull down to try again.`;
}

function noneText(result, city) {
  if (result.problem === 'offline') {
    return `No internet connection, and no saved forecast for ${city.name} yet. Connect to the internet, then `
      + 'try again.';
  }
  return `The weather service is not answering properly, and there is no saved forecast for ${city.name} yet. `
    + 'Try again in a few minutes.';
}

export default function App() {
  const [cityId, setCityId] = useState('mumbai');
  const city = CITIES.find((c) => c.id === cityId);
  const today = todayKey();
  // TODO 6: keep three things in state: result (null until the first answer), loading (true) and
  // refreshing (false). Then, in a useEffect that runs again when city changes: setLoading(true), call
  // loadForecast(city, { fetchFn: fetch, storage: AsyncStorage }), and with its answer setResult and
  // setLoading(false). Ignore an answer that arrives after the city has changed again: keep a flag, live,
  // that the effect's clean-up function sets to false.
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);
  useEffect(() => {
    let live = true; const token = ++request.current;
    setLoading(true); setResult(null); setRefreshing(false);
    loadForecast(city, { fetchFn: fetch, storage: AsyncStorage }).then(answer => {
      if (!live) return;
      if (token !== request.current) return;
      setResult(answer); setLoading(false);
    });
    return () => { live = false; request.current++; };
  }, [city]);

  // TODO 7: refresh() runs when the person pulls the list down, or presses Try again: setRefreshing(true),
  // await loadForecast as above, setResult with the answer, then setRefreshing(false). Give the FlatList
  // refreshing={refreshing} and onRefresh={refresh}.
  async function refresh() {
    const token = ++request.current; setRefreshing(true);
    const answer = await loadForecast(city, {fetchFn:fetch,storage:AsyncStorage});
    if (token !== request.current) return;
    setResult(answer); setLoading(false); setRefreshing(false);
  }

  // TODO 8: say what is going on, instead of an empty list. While loading, show an ActivityIndicator with
  // the words `Getting the forecast for ${city.name}`. When result.source is 'saved', put a Banner with
  // bannerText(result, city) above the list (ListHeaderComponent). When it is 'none', the empty list shows
  // noneText(result, city) and a Try again button that calls refresh.
  const header = result?.source === 'saved' ? <Banner text={bannerText(result, city)} /> : null;
  const empty = loading ? <View style={styles.loading}><ActivityIndicator size="large" /><Text>Getting the forecast for {city.name}</Text></View> : result?.source === 'none' ? <View style={styles.none}><Text style={styles.noneText}>{noneText(result, city)}</Text><Pressable onPress={refresh} accessibilityRole="button" style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View> : null;

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe}>
        <Text style={styles.title} accessibilityRole="header">Rain Check</Text>
        <CityPicker value={cityId} onChange={setCityId} />
        <FlatList
          refreshing={refreshing}
          onRefresh={refresh}
          data={result ? result.days : []}
          keyExtractor={(item) => item.day}
          renderItem={({ item }) => <DayRow item={item} today={today} />}
          ListHeaderComponent={header}
          ListEmptyComponent={empty}
          ListFooterComponent={<Credit />}
          contentContainerStyle={styles.list}
        />
        <StatusBar style="dark" />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

// Open-Meteo's data is free to use when the app says where it comes from, with a link. Done for you.
function Credit() {
  return (
    <Pressable onPress={() => Linking.openURL('https://open-meteo.com/')} accessibilityRole="link"
      style={styles.credit}>
      <Text style={styles.creditText}>Weather data by Open-Meteo.com</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#eef3f8' },
  title: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, fontSize: 28, fontWeight: '800', color: '#0f2f4f' },
  list: { flexGrow: 1, padding: 16, gap: 8 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  loadingText: { fontSize: 16, color: '#516173' },
  note: { padding: 10, fontSize: 14, color: '#5c4400', backgroundColor: '#fff3c4', borderRadius: 10, overflow: 'hidden' },
  none: { padding: 18, gap: 14, borderRadius: 16, backgroundColor: '#ffffff' },
  noneText: { fontSize: 16, lineHeight: 23, color: '#1f2d3d' },
  retry: {
    alignSelf: 'flex-start', minHeight: 46, paddingHorizontal: 20, borderRadius: 12, justifyContent: 'center',
    backgroundColor: '#0f4c81',
  },
  pressed: { opacity: 0.7 },
  retryText: { fontSize: 16, fontWeight: '700', color: '#ffffff' },
  credit: { paddingVertical: 14, alignItems: 'center' },
  creditText: { fontSize: 13, color: '#516173', textDecorationLine: 'underline' },
});
