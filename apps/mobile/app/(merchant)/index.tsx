import { StyleSheet, Text, View } from 'react-native';

export default function MerchantHomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Merchant Experience</Text>
      <Text style={styles.subtitle}>
        Scaffolded route for live pre-order queue, status updates, and stock toggles.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    padding: 24,
    justifyContent: 'center',
    gap: 8,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 15,
    color: '#475569',
  },
});
